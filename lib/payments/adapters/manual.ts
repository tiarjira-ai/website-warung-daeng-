import {
  buildExpiryIso,
  type CreatePaymentRequest,
  type NormalizedPaymentResult,
  type PaymentProviderAdapter,
  type RefundPaymentInput,
  type RefundPaymentResult,
  type WebhookVerificationInput,
  type WebhookVerificationResult,
} from '../types';
import type { PaymentStatus } from '../../types';

export const manualAdapter: PaymentProviderAdapter = {
  providerId: 'manual',
  displayName: 'Manual Bank Transfer',
  requiredEnvVars: [],

  isConfigured(): boolean {
    return true;
  },

  normalizeStatus(rawStatus: string): PaymentStatus {
    const s = rawStatus.toLowerCase();
    if (s === 'paid' || s === 'verified') return 'paid';
    if (s === 'cancelled') return 'cancelled';
    if (s === 'expired') return 'expired';
    if (s === 'refunded') return 'refunded';
    return 'pending';
  },

  async createPayment(req: CreatePaymentRequest): Promise<NormalizedPaymentResult> {
    return {
      provider: 'manual',
      providerTxnId: `MAN-${req.orderCode}`,
      status: 'pending',
      mode: 'manual_transfer',
      referenceCode: req.orderCode,
      title: 'Manual Bank Transfer (Staff Verification)',
      accountHint: 'Request active bank account details via official WhatsApp 085342016403.',
      steps: [
        `Save your Order Code: ${req.orderCode}.`,
        'Send a WhatsApp message to 085342016403 mentioning your Order Code to receive transfer details.',
        'Transfer the exact Indonesian Rupiah total and share your payment receipt screenshot.',
        'Authorized Warung Daeng Soppeng staff verify payment in the Admin Dashboard before preparing your order.',
      ],
      caveat: 'Orders are never marked paid automatically; staff must verify receipt.',
      expiresAt: buildExpiryIso(180),
    };
  },

  async getPaymentStatus(): Promise<PaymentStatus> {
    return 'pending';
  },

  async cancelPayment(providerTxnId: string) {
    return {
      cancelled: true,
      message: `Manual transfer reference ${providerTxnId} cancelled.`,
    };
  },

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    return {
      success: true,
      providerRefundId: `MAN-RF-${input.orderCode}-${Date.now()}`,
      status: 'refunded',
      message: 'Manual refund logged for bank transfer reconciliation.',
    };
  },

  verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
    return {
      valid: false,
      reason: 'Manual Bank Transfer does not accept automated public webhooks. Verify in Admin Dashboard.',
      externalEventId: `manual:${Date.now()}`,
      orderCode: String(input.payload.orderCode || ''),
      normalizedStatus: 'pending',
    };
  },
};
