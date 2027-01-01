import type { PaymentStatus } from '@/lib/types';

export type PaymentEngineState = 'created' | PaymentStatus;

/**
 * Explicit allowed state transitions per WDS_08_PAYMENT_ENGINE.md Section 8.
 * Terminal states (`failed`, `expired`, `cancelled`, `refunded`) cannot be overwritten by stale webhooks.
 */
export const ALLOWED_PAYMENT_TRANSITIONS: Record<PaymentEngineState, PaymentEngineState[]> = {
  created: ['pending', 'processing', 'failed', 'cancelled'],
  pending: ['processing', 'paid', 'failed', 'expired', 'cancelled'],
  processing: ['paid', 'failed', 'expired', 'cancelled'],
  paid: ['partially_refunded', 'refunded'],
  partially_refunded: ['partially_refunded', 'refunded'],
  failed: [],
  expired: [],
  cancelled: [],
  refunded: [],
};

export const TERMINAL_PAYMENT_STATES: ReadonlySet<PaymentEngineState> = new Set([
  'failed',
  'expired',
  'cancelled',
  'refunded',
]);

export function isTerminalPaymentState(state: PaymentEngineState): boolean {
  return TERMINAL_PAYMENT_STATES.has(state);
}

export function canTransitionPaymentState(
  from: PaymentEngineState,
  to: PaymentEngineState
): boolean {
  if (from === to) return false;
  return ALLOWED_PAYMENT_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidPaymentTransition(
  from: PaymentEngineState,
  to: PaymentEngineState
): void {
  if (from === to) return; // Idempotent replay guard handled by caller
  if (!canTransitionPaymentState(from, to)) {
    throw new Error(`Invalid payment state transition: ${from} -> ${to}`);
  }
}

export function canTriggerFulfillment(state: PaymentEngineState): boolean {
  return state === 'paid';
}
