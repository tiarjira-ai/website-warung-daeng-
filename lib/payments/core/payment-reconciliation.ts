import { runtimeLedger } from '@/lib/server-store';

export interface ReconciliationDiscrepancy {
  orderId: string;
  orderCode: string;
  type: 'amount_mismatch' | 'expired_pending' | 'refund_exceeds_paid' | 'missing_attempt';
  detail: string;
}

export interface TenantReconciliationReport {
  tenant_id: string;
  generatedAt: string;
  totals: {
    totalPaymentAmountIdr: number;
    paidCount: number;
    pendingCount: number;
    failedCount: number;
    expiredCount: number;
    refundedCount: number;
    refundedAmountIdr: number;
    netVerifiedAmountIdr: number;
  };
  byProvider: {
    provider: string;
    attemptCount: number;
    paidCount: number;
    volumeIdr: number;
  }[];
  byMethodGroup: {
    method: string;
    count: number;
  }[];
  discrepancies: ReconciliationDiscrepancy[];
  dailyStatus: 'balanced' | 'review_required';
}

export function reconcileTenantPayments(tenantId: string): TenantReconciliationReport {
  const orders = Array.from(runtimeLedger.orders.values()).filter(
    (o) => o.tenant_id === tenantId
  );
  const attempts = Array.from(runtimeLedger.attempts.values()).filter(
    (a) => (a.tenant_id || tenantId) === tenantId
  );
  const refunds = Array.from(runtimeLedger.refunds.values()).filter(
    (r) => (r.tenant_id || tenantId) === tenantId
  );

  const discrepancies: ReconciliationDiscrepancy[] = [];
  const nowMs = Date.now();

  let paidCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let expiredCount = 0;
  let refundedCount = 0;
  let totalPaidIdr = 0;

  const methodMap = new Map<string, number>();

  for (const ord of orders) {
    methodMap.set(ord.paymentMethodLabel || ord.paymentMethod, (methodMap.get(ord.paymentMethodLabel || ord.paymentMethod) || 0) + 1);

    if (ord.paymentStatus === 'paid') {
      paidCount += 1;
      totalPaidIdr += ord.totalIdr;
    } else if (ord.paymentStatus === 'pending' || ord.paymentStatus === 'processing') {
      pendingCount += 1;
    } else if (ord.paymentStatus === 'failed' || ord.paymentStatus === 'cancelled') {
      failedCount += 1;
    } else if (ord.paymentStatus === 'expired') {
      expiredCount += 1;
    } else if (ord.paymentStatus === 'refunded' || ord.paymentStatus === 'partially_refunded') {
      refundedCount += 1;
      totalPaidIdr += ord.totalIdr;
    }

    if (!ord.activeAttemptId) {
      discrepancies.push({
        orderId: ord.id,
        orderCode: ord.orderCode,
        type: 'missing_attempt',
        detail: 'Order has no linked payment attempt reference.',
      });
      continue;
    }

    const attempt = runtimeLedger.attempts.get(ord.activeAttemptId);
    if (attempt) {
      if (attempt.amountIdr !== ord.totalIdr) {
        discrepancies.push({
          orderId: ord.id,
          orderCode: ord.orderCode,
          type: 'amount_mismatch',
          detail: `Order total Rp ${ord.totalIdr} differs from attempt amount Rp ${attempt.amountIdr}.`,
        });
      }
      if (
        (attempt.status === 'pending' || attempt.status === 'processing') &&
        new Date(attempt.expiresAt).getTime() < nowMs
      ) {
        discrepancies.push({
          orderId: ord.id,
          orderCode: ord.orderCode,
          type: 'expired_pending',
          detail: `Attempt ${attempt.attemptId} passed expiry (${attempt.expiresAt}) without terminal status.`,
        });
      }
    }

    const ordRefunds = refunds
      .filter((r) => r.orderId === ord.id && r.status === 'refunded')
      .reduce((s, r) => s + r.amountIdr, 0);
    if (ordRefunds > ord.totalIdr) {
      discrepancies.push({
        orderId: ord.id,
        orderCode: ord.orderCode,
        type: 'refund_exceeds_paid',
        detail: `Refunded Rp ${ordRefunds} exceeds order total Rp ${ord.totalIdr}.`,
      });
    }
  }

  const refundedAmountIdr = refunds
    .filter((r) => r.status === 'refunded')
    .reduce((s, r) => s + r.amountIdr, 0);

  const provMap = new Map<string, { provider: string; attemptCount: number; paidCount: number; volumeIdr: number }>();
  for (const att of attempts) {
    const entry = provMap.get(att.provider) || {
      provider: att.provider,
      attemptCount: 0,
      paidCount: 0,
      volumeIdr: 0,
    };
    entry.attemptCount += 1;
    if (att.status === 'paid') {
      entry.paidCount += 1;
      entry.volumeIdr += att.amountIdr;
    }
    provMap.set(att.provider, entry);
  }

  return {
    tenant_id: tenantId,
    generatedAt: new Date().toISOString(),
    totals: {
      totalPaymentAmountIdr: orders.reduce((s, o) => s + o.totalIdr, 0),
      paidCount,
      pendingCount,
      failedCount,
      expiredCount,
      refundedCount,
      refundedAmountIdr,
      netVerifiedAmountIdr: Math.max(0, totalPaidIdr - refundedAmountIdr),
    },
    byProvider: Array.from(provMap.values()),
    byMethodGroup: Array.from(methodMap.entries()).map(([method, count]) => ({ method, count })),
    discrepancies,
    dailyStatus: discrepancies.length === 0 ? 'balanced' : 'review_required',
  };
}
