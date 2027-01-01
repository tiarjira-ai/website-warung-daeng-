import type { PaymentMethodGroup, PaymentProviderId, PaymentStatus } from '../types';

export interface CreatePaymentRequest {
  attemptId: string;
  orderId: string;
  orderCode: string;
  amountIdr: number;
  methodCode: string;
  methodLabel: string;
  methodGroup: PaymentMethodGroup;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  environment: 'sandbox' | 'production';
  idempotencyKey: string;
}

export interface NormalizedPaymentResult {
  provider: PaymentProviderId;
  providerTxnId: string;
  status: PaymentStatus;
  mode: 'live_api' | 'sandbox_simulation' | 'manual_transfer';
  referenceCode: string;
  title: string;
  steps: string[];
  redirectUrl?: string;
  qrContent?: string;
  accountHint?: string;
  caveat: string;
  expiresAt: string;
}

export interface WebhookVerificationInput {
  rawBody: string;
  payload: Record<string, unknown>;
  headers: Record<string, string | undefined>;
}

export interface WebhookVerificationResult {
  valid: boolean;
  reason?: string;
  externalEventId: string;
  orderCode?: string;
  providerTxnId?: string;
  normalizedStatus: PaymentStatus;
}

export interface RefundPaymentInput {
  providerTxnId: string;
  orderCode: string;
  amountIdr: number;
  reason: string;
  environment: 'sandbox' | 'production';
}

export interface RefundPaymentResult {
  success: boolean;
  providerRefundId: string;
  status: 'processing' | 'refunded' | 'failed';
  message: string;
}

export interface PaymentProviderAdapter {
  readonly providerId: PaymentProviderId;
  readonly displayName: string;
  readonly requiredEnvVars: string[];
  isConfigured(): boolean;
  createPayment(req: CreatePaymentRequest): Promise<NormalizedPaymentResult>;
  getPaymentStatus(providerTxnId: string, environment: 'sandbox' | 'production'): Promise<PaymentStatus>;
  cancelPayment(providerTxnId: string, environment: 'sandbox' | 'production'): Promise<{ cancelled: boolean; message: string }>;
  refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult>;
  verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult;
  normalizeStatus(rawStatus: string): PaymentStatus;
}

export function buildExpiryIso(minutesFromNow = 60): string {
  return new Date(Date.now() + minutesFromNow * 60 * 1000).toISOString();
}
