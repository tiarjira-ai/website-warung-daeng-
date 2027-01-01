import { NextRequest, NextResponse } from 'next/server';
import {
  canTransitionPaymentState,
  canTriggerFulfillment,
  isTerminalPaymentState,
} from '@/lib/payments/core/payment-state-machine';
import { getPaymentAdapter } from '@/lib/payments/engine';
import {
  generateId,
  performBranchInventoryOperation,
  recordOrderStatusHistory,
  recordServerAudit,
  runtimeLedger,
} from '@/lib/server-store';
import type { PaymentProviderId } from '@/lib/types';

const ALLOWED_PROVIDERS: PaymentProviderId[] = [
  'midtrans',
  'xendit',
  'paylabs',
  'doku',
  'duitku',
];

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  if (!ALLOWED_PROVIDERS.includes(provider as PaymentProviderId)) {
    return NextResponse.json({ error: 'Unknown webhook provider.' }, { status: 404 });
  }

  const providerId = provider as PaymentProviderId;
  const adapter = getPaymentAdapter(providerId);

  // 1. Read raw body before parsing
  const rawBody = await req.text();
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON webhook payload.' }, { status: 400 });
  }

  const headers: Record<string, string | undefined> = {};
  req.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  // 2-3. Verify provider authentication & signature
  const verification = adapter.verifyWebhook({ rawBody, payload, headers });
  if (!verification.valid) {
    recordServerAudit(
      `webhook:${providerId}`,
      'webhook.rejected',
      'payment_webhook_events',
      verification.externalEventId || 'unknown',
      `Rejected ${providerId} webhook: ${verification.reason || 'invalid signature'}`
    );
    return NextResponse.json(
      { error: verification.reason || 'Invalid webhook signature.' },
      { status: 401 }
    );
  }

  // 8. Idempotency / duplicate check
  const dedupKey = `${providerId}::${verification.externalEventId}`;
  if (runtimeLedger.webhooks.has(dedupKey)) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  // 5-6. Resolve internal order & payment attempt
  const order = Array.from(runtimeLedger.orders.values()).find(
    (o) =>
      (verification.orderCode && o.orderCode === verification.orderCode) ||
      (verification.providerTxnId &&
        runtimeLedger.attempts.get(o.activeAttemptId)?.providerTxnId === verification.providerTxnId)
  );

  if (!order) {
    runtimeLedger.webhooks.set(dedupKey, {
      eventId: generateId('wh'),
      provider: providerId,
      orderId: 'unresolved',
      externalEventId: verification.externalEventId,
      verified: true,
      statusMapped: verification.normalizedStatus,
      summary: `Verified ${providerId} event for unknown order ${verification.orderCode || ''}`,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, matched: false });
  }

  // 7. Verify amount when present in payload
  const rawAmount = Number(payload.gross_amount ?? payload.amount ?? payload.paid_amount ?? NaN);
  if (Number.isFinite(rawAmount) && rawAmount > 0 && Math.round(rawAmount) !== order.totalIdr) {
    recordServerAudit(
      `webhook:${providerId}`,
      'webhook.amount_mismatch',
      'order',
      order.id,
      `Blocked ${providerId} webhook for ${order.orderCode}: payload=${rawAmount} vs expected=${order.totalIdr}`,
      order.branch_id
    );
    return NextResponse.json({ error: 'Webhook amount mismatch.' }, { status: 400 });
  }

  // 9. Persist webhook event record
  const eventId = generateId('wh');
  const now = new Date().toISOString();
  runtimeLedger.webhooks.set(dedupKey, {
    eventId,
    tenant_id: order.tenant_id,
    provider: providerId,
    orderId: order.id,
    externalEventId: verification.externalEventId,
    verified: true,
    statusMapped: verification.normalizedStatus,
    summary: `${providerId} ${verification.normalizedStatus} for ${order.orderCode}`,
    createdAt: now,
  });

  // 10-13. Apply state machine guard (never overwrite terminal states with stale events)
  const prevStatus = order.paymentStatus;
  const nextStatus = verification.normalizedStatus;
  let transitioned = false;

  if (!isTerminalPaymentState(prevStatus) && canTransitionPaymentState(prevStatus, nextStatus)) {
    order.paymentStatus = nextStatus;
    order.updatedAt = now;
    transitioned = true;

    const attempt = runtimeLedger.attempts.get(order.activeAttemptId);
    if (attempt) {
      attempt.status = nextStatus;
      runtimeLedger.attempts.set(attempt.attemptId, attempt);
    }

    if (canTriggerFulfillment(nextStatus)) {
      order.fulfillmentStatus = 'confirmed';
      for (const item of order.items) {
        performBranchInventoryOperation({
          tenant_id: order.tenant_id,
          branch_id: order.branch_id,
          product_id: item.productId,
          operation: 'sale_deduction',
          quantity: item.quantity,
          referenceId: order.id,
          note: `Sale deducted via verified ${providerId} webhook (${order.orderCode})`,
          actorEmail: `webhook:${providerId}`,
        });
      }
    } else if (nextStatus === 'expired' || nextStatus === 'cancelled' || nextStatus === 'failed') {
      for (const item of order.items) {
        performBranchInventoryOperation({
          tenant_id: order.tenant_id,
          branch_id: order.branch_id,
          product_id: item.productId,
          operation: 'release',
          quantity: item.quantity,
          referenceId: order.id,
          note: `Released reserved stock after ${nextStatus} webhook (${order.orderCode})`,
          actorEmail: `webhook:${providerId}`,
        });
      }
    }

    recordOrderStatusHistory({
      tenant_id: order.tenant_id,
      order_id: order.id,
      order_code: order.orderCode,
      order_status: order.fulfillmentStatus,
      payment_status: order.paymentStatus,
      actor_id: `webhook:${providerId}`,
      reason: `Verified webhook event ${verification.externalEventId}`,
    });

    recordServerAudit(
      `webhook:${providerId}`,
      `payment.${nextStatus}`,
      'order',
      order.id,
      `Verified ${providerId} webhook transitioned ${order.orderCode}: ${prevStatus} -> ${nextStatus}`,
      order.branch_id
    );
  }

  return NextResponse.json({
    ok: true,
    matched: true,
    transitioned,
    paymentStatus: order.paymentStatus,
  });
}
