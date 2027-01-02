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

function verifyHmacSha256(secret: string, body: string, signature: string): boolean {
  if (!secret || !signature) return false;
  const computed = crypto.createHmac('sha256', secret).update(body).digest('hex');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createStubbableIndonesiaAdapter(config: {
  providerId: 'paylabs' | 'doku' | 'duitku';
  displayName: string;
  requiredEnvVars: string[];
  secretEnvVar: string;
  signatureHeader: string;
}): PaymentProviderAdapter {
  const { providerId, displayName, requiredEnvVars, secretEnvVar, signatureHeader } = config;

  return {
    providerId,
    displayName,
    requiredEnvVars,

    isConfigured(): boolean {
      return requiredEnvVars.every((key) => Boolean(process.env[key] && process.env[key]!.trim().length > 0));
    },

    normalizeStatus(rawStatus: string): PaymentStatus {
      const s = rawStatus.toLowerCase();
      if (['paid', 'success', 'settled', '00', '02'].includes(s)) return 'paid';
      if (['pending', 'unpaid', '01'].includes(s)) return 'pending';
      if (['expired', 'timeout'].includes(s)) return 'expired';
      if (['failed', 'deny', 'error'].includes(s)) return 'failed';
      if (['cancelled', 'canceled', 'void'].includes(s)) return 'cancelled';
      if (['refunded'].includes(s)) return 'refunded';
      return 'processing';
    },

    async createPayment(req: CreatePaymentRequest): Promise<NormalizedPaymentResult> {
      const prefix = providerId.slice(0, 2).toUpperCase();
      return {
        provider: providerId,
        providerTxnId: `SBX-${prefix}-${req.attemptId.slice(-8).toUpperCase()}`,
        status: 'pending',
        mode: 'sandbox_simulation',
        referenceCode: `${prefix}-SANDBOX-${req.orderCode}`,
        title: `${displayName} ${req.methodLabel} (Awaiting Merchant API Setup)`,
        steps: [
          `Adapter for ${displayName} is registered in the Payment Orchestration Engine.`,
          `Set ${requiredEnvVars.join(', ')} in server environment variables and complete merchant sandbox testing before enabling production traffic.`,
        ],
        caveat: `${displayName} credentials not yet configured on server — no live charge created.`,
        expiresAt: buildExpiryIso(60),
      };
    },

    async getPaymentStatus(): Promise<PaymentStatus> {
      return 'pending';
    },

    async cancelPayment(providerTxnId: string) {
      return {
        cancelled: true,
        message: `${displayName} attempt ${providerTxnId} cancelled locally.`,
      };
    },

    async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
      return {
        success: false,
        providerRefundId: `MANUAL-RF-${Date.now()}`,
        status: 'failed',
        message: `${displayName} live refund requires active merchant credentials. Record a manual refund for order ${input.orderCode}.`,
      };
    },

    verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
      const secret = process.env[secretEnvVar]?.trim() || '';
      const providedSig = String(input.headers[signatureHeader.toLowerCase()] || '');
      const statusRaw = String(input.payload.status || input.payload.resultCode || 'pending');
      const orderCode = String(
        input.payload.merchantTradeNo ||
          input.payload.merchantOrderId ||
          input.payload.order_id ||
          ''
      );
      const eventId = `${providerId}:${orderCode}:${statusRaw}`;

      if (!secret) {
        return {
          valid: false,
          reason: `${secretEnvVar} is not configured on the server.`,
          externalEventId: eventId,
          orderCode: orderCode || undefined,
          normalizedStatus: this.normalizeStatus(statusRaw),
        };
      }

      const valid = verifyHmacSha256(secret, input.rawBody, providedSig);
      return {
        valid,
        reason: valid ? undefined : `Invalid ${signatureHeader} HMAC-SHA256 signature.`,
        externalEventId: eventId,
        orderCode: orderCode || undefined,
        normalizedStatus: this.normalizeStatus(statusRaw),
      };
    },
  };
}

export const paylabsAdapter = createStubbableIndonesiaAdapter({
  providerId: 'paylabs',
  displayName: 'Paylabs',
  requiredEnvVars: ['PAYLABS_MERCHANT_ID', 'PAYLABS_PRIVATE_KEY', 'PAYLABS_PUBLIC_KEY'],
  secretEnvVar: 'PAYLABS_PRIVATE_KEY',
  signatureHeader: 'X-SIGNATURE',
});

export const dokuAdapter = createStubbableIndonesiaAdapter({
  providerId: 'doku',
  displayName: 'DOKU',
  requiredEnvVars: ['DOKU_CLIENT_ID', 'DOKU_SECRET_KEY'],
  secretEnvVar: 'DOKU_SECRET_KEY',
  signatureHeader: 'Signature',
});

export const duitkuAdapter = createStubbableIndonesiaAdapter({
  providerId: 'duitku',
  displayName: 'Duitku',
  requiredEnvVars: ['DUITKU_MERCHANT_CODE', 'DUITKU_API_KEY'],
  secretEnvVar: 'DUITKU_API_KEY',
  signatureHeader: 'X-Duitku-Signature',
});
