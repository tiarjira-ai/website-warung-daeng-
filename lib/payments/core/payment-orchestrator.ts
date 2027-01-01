import { getPaymentAdapter } from '@/lib/payments/engine';
import {
  generateId,
  recordOrderStatusHistory,
  recordServerAudit,
  runtimeLedger,
} from '@/lib/server-store';
import type { OrderRecord, PaymentAttemptRecord } from '@/lib/types';
import {
  assertValidPaymentTransition,
  isTerminalPaymentState,
} from './payment-state-machine';
import {
  assertValidRupiahAmount,
  computePaymentFingerprint,
  validateProviderAndMethod,
  validateTenantActive,
} from './payment-validator';

export interface OrchestratePaymentInput {
  tenant_id: string;
  order_id: string;
  provider_id: string;
  payment_method: string;
  idempotency_key: string;
  actorEmail: string;
  ownerUid?: string;
}

export interface OrchestratePaymentOutput {
  order: OrderRecord;
  paymentAttempt: PaymentAttemptRecord;
  idempotentReplay: boolean;
}

const globalRef = globalThis as unknown as {
  __wdsPaymentFingerprints?: Map<string, { attemptId: string; fingerprint: string }>;
};
if (!globalRef.__wdsPaymentFingerprints) {
  globalRef.__wdsPaymentFingerprints = new Map();
}
const fingerprintStore = globalRef.__wdsPaymentFingerprints;

/**
 * Durable two-phase payment orchestration per WDS_08_PAYMENT_ENGINE.md Sections 7, 15, 16:
 * 1. Validate tenant, order, ownership, eligibility, provider, and method.
 * 2. Check scoped idempotency (tenant_id + order_id + idempotency_key) with fingerprint check.
 * 3. Persist attempt in `pending` (internal pre-commit), call adapter, update attempt with ref.
 * Never accepts a client-supplied payment amount.
 */
export async function orchestratePaymentCreation(
  input: OrchestratePaymentInput
): Promise<OrchestratePaymentOutput> {
  const tenant = validateTenantActive(runtimeLedger.tenants.get(input.tenant_id));
  const order = runtimeLedger.orders.get(input.order_id);
  if (!order || order.tenant_id !== tenant.tenant_id) {
    throw new Error('Order not found for tenant.');
  }

  if (input.ownerUid && order.ownerUid && order.ownerUid !== input.ownerUid) {
    throw new Error('Order ownership validation failed.');
  }

  if (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded') {
    throw new Error(`Order ${order.orderCode} is already ${order.paymentStatus}.`);
  }

  const { providerId, method } = validateProviderAndMethod(
    input.provider_id,
    input.payment_method
  );

  // Authoritative server-calculated amount (never from client payload)
  const authoritativeAmount = assertValidRupiahAmount(order.totalIdr);

  // Scoped idempotency check
  const scopedKey = `${tenant.tenant_id}::${order.id}::${input.idempotency_key.trim()}`;
  const fingerprint = computePaymentFingerprint({
    tenant_id: tenant.tenant_id,
    order_id: order.id,
    provider_id: providerId,
    payment_method: method.code,
    amount_idr: authoritativeAmount,
  });

  const existingIdem = fingerprintStore.get(scopedKey);
  if (existingIdem) {
    if (existingIdem.fingerprint !== fingerprint) {
      throw new Error('Idempotency key reused with conflicting payment parameters.');
    }
    const existingAttempt = runtimeLedger.attempts.get(existingIdem.attemptId);
    if (existingAttempt) {
      return { order, paymentAttempt: existingAttempt, idempotentReplay: true };
    }
  }

  // Prevent switching providers while an active payable attempt still exists
  if (order.activeAttemptId) {
    const activeAttempt = runtimeLedger.attempts.get(order.activeAttemptId);
    if (
      activeAttempt &&
      !isTerminalPaymentState(activeAttempt.status) &&
      activeAttempt.provider !== providerId &&
      new Date(activeAttempt.expiresAt).getTime() > Date.now()
    ) {
      throw new Error(
        `An active ${activeAttempt.provider.toUpperCase()} payment attempt is still pending for ${order.orderCode}. Cancel it before switching providers.`
      );
    }
  }

  const adapter = getPaymentAdapter(providerId);
  const environment: 'sandbox' | 'production' =
    providerId === 'manual'
      ? 'production'
      : adapter.isConfigured() && process.env.PAYMENT_ENV === 'production'
        ? 'production'
        : 'sandbox';

  const attemptId = generateId('att');
  const now = new Date().toISOString();

  // Phase 1: commit internal attempt before external provider call
  const pendingAttempt: PaymentAttemptRecord = {
    attemptId,
    tenant_id: tenant.tenant_id,
    branch_id: order.branch_id,
    orderId: order.id,
    orderCode: order.orderCode,
    provider: providerId,
    providerTxnId: '',
    paymentMethod: method.code,
    paymentMethodLabel: method.label,
    amountIdr: authoritativeAmount,
    status: 'pending',
    mode: providerId === 'manual' ? 'manual_transfer' : 'sandbox_simulation',
    paymentInstructions: {
      title: `Initializing ${adapter.displayName}`,
      referenceCode: attemptId,
      steps: ['Preparing payment instructions...'],
      caveat: 'Pending provider response.',
    },
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    createdAt: now,
    idempotencyKey: input.idempotency_key.trim(),
  };

  runtimeLedger.attempts.set(attemptId, pendingAttempt);
  fingerprintStore.set(scopedKey, { attemptId, fingerprint });

  // Phase 2: invoke provider adapter
  try {
    const result = await adapter.createPayment({
      attemptId,
      orderId: order.id,
      orderCode: order.orderCode,
      amountIdr: authoritativeAmount,
      methodCode: method.code,
      methodLabel: method.label,
      methodGroup: method.group,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      environment,
      idempotencyKey: input.idempotency_key.trim(),
    });

    const finalizedAttempt: PaymentAttemptRecord = {
      ...pendingAttempt,
      providerTxnId: result.providerTxnId,
      status: result.status,
      mode: result.mode,
      expiresAt: result.expiresAt,
      paymentInstructions: {
        title: result.title,
        referenceCode: result.referenceCode,
        steps: result.steps,
        redirectUrl: result.redirectUrl,
        qrContent: result.qrContent,
        accountHint: result.accountHint,
        caveat: result.caveat,
      },
    };

    runtimeLedger.attempts.set(attemptId, finalizedAttempt);
    order.activeAttemptId = attemptId;
    order.paymentProvider = providerId;
    order.paymentMethod = method.code;
    order.paymentMethodLabel = method.label;
    if (order.paymentStatus !== result.status) {
      assertValidPaymentTransition(order.paymentStatus, result.status);
      order.paymentStatus = result.status;
    }
    order.updatedAt = new Date().toISOString();

    recordOrderStatusHistory({
      tenant_id: tenant.tenant_id,
      order_id: order.id,
      order_code: order.orderCode,
      order_status: order.fulfillmentStatus,
      payment_status: order.paymentStatus,
      actor_id: input.actorEmail,
      reason: `Payment attempt ${attemptId} via ${providerId} (${result.mode})`,
    });

    recordServerAudit(
      input.actorEmail,
      'payment.attempt_created',
      'payment_attempt',
      attemptId,
      `Created ${providerId} attempt for ${order.orderCode} (${method.label}, Rp ${authoritativeAmount.toLocaleString('id-ID')}).`,
      order.branch_id
    );

    return { order, paymentAttempt: finalizedAttempt, idempotentReplay: false };
  } catch (err) {
    pendingAttempt.status = 'failed';
    runtimeLedger.attempts.set(attemptId, pendingAttempt);
    throw err;
  }
}
