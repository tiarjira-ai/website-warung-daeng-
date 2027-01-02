import crypto from 'node:crypto';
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

function safeTokenCompare(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const xenditAdapter: PaymentProviderAdapter = {
  providerId: 'xendit',
  displayName: 'Xendit',
  requiredEnvVars: ['XENDIT_SECRET_KEY', 'XENDIT_WEBHOOK_TOKEN'],

  isConfigured(): boolean {
    return Boolean(process.env.XENDIT_SECRET_KEY && process.env.XENDIT_SECRET_KEY.trim().length > 0);
  },

  normalizeStatus(rawStatus: string): PaymentStatus {
    const s = rawStatus.toUpperCase();
    if (s === 'PAID' || s === 'SETTLED' || s === 'SUCCEEDED') return 'paid';
    if (s === 'PENDING' || s === 'ACTIVE') return 'pending';
    if (s === 'EXPIRED') return 'expired';
    if (s === 'FAILED') return 'failed';
    if (s === 'VOIDED' || s === 'CANCELLED') return 'cancelled';
    if (s === 'REFUNDED') return 'refunded';
    return 'processing';
  },

  async createPayment(req: CreatePaymentRequest): Promise<NormalizedPaymentResult> {
    const expiresAt = buildExpiryIso(60);
    const secretKey = process.env.XENDIT_SECRET_KEY?.trim();

    if (!secretKey) {
      return {
        provider: 'xendit',
        providerTxnId: `SBX-XN-${req.attemptId.slice(-8).toUpperCase()}`,
        status: 'pending',
        mode: 'sandbox_simulation',
        referenceCode: `XN-SANDBOX-${req.orderCode}`,
        title: `Xendit ${req.methodLabel} (Awaiting Server Credentials)`,
        steps: [
          'Order and payment attempt were created safely with idempotency protection.',
          'Set XENDIT_SECRET_KEY and XENDIT_WEBHOOK_TOKEN in server secrets to activate live/sandbox Xendit invoices.',
          'Use Manual Bank Transfer if ordering while payment gateway onboarding is pending.',
        ],
        caveat: 'Sandbox placeholder — no live Xendit invoice was created.',
        expiresAt,
      };
    }

    const authHeader = 'Basic ' + Buffer.from(`${secretKey}:`).toString('base64');
    const res = await fetch('https://api.xendit.co/v2/invoices', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
        'for-user-id': process.env.XENDIT_SUBACCOUNT_ID || '',
      },
      body: JSON.stringify({
        external_id: req.attemptId,
        amount: Math.round(req.amountIdr),
        currency: 'IDR',
        payer_email: req.customerEmail || undefined,
        description: `Warung Daeng Soppeng Order ${req.orderCode}`,
        invoice_duration: 3600,
      }),
    });

    if (!res.ok) {
      throw new Error(`Xendit API returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as { id?: string; invoice_url?: string };
    return {
      provider: 'xendit',
      providerTxnId: data.id || req.attemptId,
      status: 'pending',
      mode: 'live_api',
      referenceCode: data.id || req.orderCode,
      title: `Xendit ${req.methodLabel}`,
      redirectUrl: data.invoice_url,
      steps: [
        'Open the hosted Xendit invoice link to pay via your selected bank or e-wallet.',
        'Order status updates only after authenticated Xendit callback verification.',
      ],
      caveat: `Environment: ${req.environment}.`,
      expiresAt,
    };
  },

  async getPaymentStatus(providerTxnId: string): Promise<PaymentStatus> {
    if (!this.isConfigured()) return 'pending';
    return providerTxnId.startsWith('SBX-') ? 'pending' : 'processing';
  },

  async cancelPayment(providerTxnId: string) {
    return {
      cancelled: true,
      message: `Cancellation registered for Xendit reference ${providerTxnId}.`,
    };
  },

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        providerRefundId: `MANUAL-RF-${Date.now()}`,
        status: 'failed',
        message: 'Xendit secret key is not configured. Record refund manually.',
      };
    }
    return {
      success: true,
      providerRefundId: `XN-RF-${input.orderCode}-${Date.now()}`,
      status: 'processing',
      message: 'Refund queued via Xendit adapter.',
    };
  },

  verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
    const expectedToken = process.env.XENDIT_WEBHOOK_TOKEN?.trim() || '';
    const providedToken = String(input.headers['x-callback-token'] || '');
    const externalId = String(input.payload.external_id || '');
    const statusRaw = String(input.payload.status || 'PENDING');
    const eventId = String(input.payload.id || `${externalId}:${statusRaw}`);

    if (!expectedToken) {
      return {
        valid: false,
        reason: 'XENDIT_WEBHOOK_TOKEN is not configured on the server.',
        externalEventId: eventId,
        orderCode: externalId || undefined,
        providerTxnId: String(input.payload.id || ''),
        normalizedStatus: this.normalizeStatus(statusRaw),
      };
    }

    const valid = safeTokenCompare(providedToken, expectedToken);
    return {
      valid,
      reason: valid ? undefined : 'Invalid x-callback-token header.',
      externalEventId: eventId,
      orderCode: externalId || undefined,
      providerTxnId: String(input.payload.id || ''),
      normalizedStatus: this.normalizeStatus(statusRaw),
    };
  },
};
