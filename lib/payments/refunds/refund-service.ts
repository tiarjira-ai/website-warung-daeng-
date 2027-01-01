import { getPaymentAdapter } from '@/lib/payments/engine';
import {
  generateId,
  recordOrderStatusHistory,
  recordServerAudit,
  runtimeLedger,
} from '@/lib/server-store';
import type { RefundRecord } from '@/lib/types';
import { assertValidPaymentTransition } from '../core/payment-state-machine';
import { assertValidRupiahAmount } from '../core/payment-validator';

export interface ProcessRefundInput {
  tenant_id: string;
  payment_id: string; // orderId or attemptId
  amount: number;
  reason: string;
  actorEmail: string;
}

export async function processPaymentRefund(input: ProcessRefundInput): Promise<RefundRecord> {
  const attempt = runtimeLedger.attempts.get(input.payment_id);
  const order = attempt
    ? runtimeLedger.orders.get(attempt.orderId)
    : runtimeLedger.orders.get(input.payment_id);

  if (!order || order.tenant_id !== input.tenant_id) {
    throw new Error('Payment or order not found for tenant.');
  }

  if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'partially_refunded') {
    throw new Error(`Refunds are only allowed for paid orders (current: ${order.paymentStatus}).`);
  }

  const refundAmount = assertValidRupiahAmount(input.amount);
  const alreadyRefunded = Array.from(runtimeLedger.refunds.values())
    .filter((r) => r.orderId === order.id && r.status === 'refunded')
    .reduce((sum, r) => sum + r.amountIdr, 0);

  const refundableBalance = order.totalIdr - alreadyRefunded;
  if (refundAmount > refundableBalance) {
    throw new Error(
      `Refund amount Rp ${refundAmount.toLocaleString('id-ID')} exceeds refundable balance Rp ${refundableBalance.toLocaleString('id-ID')}.`
    );
  }

  const targetAttempt = attempt || runtimeLedger.attempts.get(order.activeAttemptId);
  const adapter = getPaymentAdapter(order.paymentProvider);
  const isManual = order.paymentProvider === 'manual' || !adapter.isConfigured();

  if (!isManual && targetAttempt) {
    await adapter.refundPayment({
      providerTxnId: targetAttempt.providerTxnId,
      orderCode: order.orderCode,
      amountIdr: refundAmount,
      reason: input.reason,
      environment: process.env.PAYMENT_ENV === 'production' ? 'production' : 'sandbox',
    });
  }

  const now = new Date().toISOString();
  const refundId = generateId('rf');
  const nextStatus =
    alreadyRefunded + refundAmount < order.totalIdr ? 'partially_refunded' : 'refunded';

  assertValidPaymentTransition(order.paymentStatus, nextStatus);
  order.paymentStatus = nextStatus;
  order.updatedAt = now;

  const refund: RefundRecord = {
    refundId,
    tenant_id: order.tenant_id,
    branch_id: order.branch_id,
    orderId: order.id,
    orderCode: order.orderCode,
    provider: order.paymentProvider,
    amountIdr: refundAmount,
    reason: input.reason.trim().slice(0, 300),
    status: 'refunded',
    isManual,
    createdBy: input.actorEmail,
    createdAt: now,
    updatedAt: now,
  };

  runtimeLedger.refunds.set(refundId, refund);

  recordOrderStatusHistory({
    tenant_id: order.tenant_id,
    order_id: order.id,
    order_code: order.orderCode,
    order_status: order.fulfillmentStatus,
    payment_status: order.paymentStatus,
    actor_id: input.actorEmail,
    reason: `${isManual ? 'Manual' : 'Provider'} refund Rp ${refundAmount.toLocaleString('id-ID')}: ${refund.reason}`,
  });

  recordServerAudit(
    input.actorEmail,
    'refund.processed',
    'refund',
    refundId,
    `${isManual ? 'Manual' : 'Provider'} refund Rp ${refundAmount.toLocaleString('id-ID')} for ${order.orderCode} -> ${nextStatus}.`,
    order.branch_id
  );

  return refund;
}
