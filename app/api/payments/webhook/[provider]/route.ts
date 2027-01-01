import { NextRequest, NextResponse } from 'next/server';
import { getPaymentAdapter } from '@/lib/payments/engine';
import { generateId, recordServerAudit, runtimeLedger } from '@/lib/server-store';
import type { PaymentProviderId } from '@/lib/types';

const ALLOWED_PROVIDERS = new Set<PaymentProviderId>([
  'midtrans',
  'xendit',
  'paylabs',
  'doku',
  'duitku',
  'manual',
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  if (!ALLOWED_PROVIDERS.has(provider as PaymentProviderId)) {
    return NextResponse.json({ error: 'Unknown payment provider.' }, { status: 404 });
  }

  const providerId = provider as PaymentProviderId;
  const rawBody = await req.text();
  let payload: Record<string, unknown> = {};
  try {
    payload = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
  } catch {
    return NextResponse.json({ error: 'Invalid JSON webhook body.' }, { status: 400 });
  }

  const headers: Record<string, string | undefined> = {};
  req.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const adapter = getPaymentAdapter(providerId);
  const verification = adapter.verifyWebhook({ rawBody, payload, headers });

  // Deduplicate webhook events by externalEventId
  if (runtimeLedger.webhooks.has(verification.externalEventId)) {
    return NextResponse.json({
      received: true,
      duplicate: true,
      eventId: verification.externalEventId,
    });
  }

  const eventRecord = {
    eventId: generateId('wh'),
    provider: providerId,
    orderId: verification.orderCode || 'unknown',
    externalEventId: verification.externalEventId,
    verified: verification.valid,
    statusMapped: verification.normalizedStatus,
    summary: verification.valid
      ? `Verified webhook mapped to status "${verification.normalizedStatus}".`
      : `Rejected webhook: ${verification.reason || 'signature verification failed'}.`,
    createdAt: new Date().toISOString(),
  };

  runtimeLedger.webhooks.set(verification.externalEventId, eventRecord);
  recordServerAudit(
    `webhook:${providerId}`,
    verification.valid ? 'webhook.verified' : 'webhook.rejected',
    'payment_webhook',
    eventRecord.eventId,
    eventRecord.summary
  );

  if (!verification.valid) {
    return NextResponse.json(
      { received: false, error: verification.reason || 'Webhook verification failed.' },
      { status: 401 }
    );
  }

  // Update matching attempt and order independently from fulfillment status
  const ref = verification.orderCode || '';
  for (const attempt of runtimeLedger.attempts.values()) {
    if (attempt.attemptId === ref || attempt.orderCode === ref) {
      attempt.status = verification.normalizedStatus;
      const order = runtimeLedger.orders.get(attempt.orderId);
      if (order) {
        order.paymentStatus = verification.normalizedStatus;
        if (verification.normalizedStatus === 'paid' && order.fulfillmentStatus === 'awaiting_payment') {
          order.fulfillmentStatus = 'confirmed';
        }
        order.updatedAt = new Date().toISOString();
      }
      break;
    }
  }

  return NextResponse.json({
    received: true,
    verified: true,
    statusMapped: verification.normalizedStatus,
  });
}
