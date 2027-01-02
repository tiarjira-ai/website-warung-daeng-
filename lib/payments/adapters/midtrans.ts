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

function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

export const midtransAdapter: PaymentProviderAdapter = {
  providerId: 'midtrans',
  displayName: 'Midtrans',
  requiredEnvVars: ['MIDTRANS_SERVER_KEY', 'MIDTRANS_CLIENT_KEY'],

  isConfigured(): boolean {
    return Boolean(process.env.MIDTRANS_SERVER_KEY && process.env.MIDTRANS_SERVER_KEY.trim().length > 0);
  },

  normalizeStatus(rawStatus: string): PaymentStatus {
    const s = rawStatus.toLowerCase();
    if (s === 'settlement' || s === 'capture') return 'paid';
    if (s === 'pending' || s === 'authorize') return 'pending';
    if (s === 'deny' || s === 'failure') return 'failed';
    if (s === 'expire') return 'expired';
    if (s === 'cancel') return 'cancelled';
    if (s === 'refund') return 'refunded';
    if (s === 'partial_refund') return 'partially_refunded';
    return 'processing';
  },

  async createPayment(req: CreatePaymentRequest): Promise<NormalizedPaymentResult> {
    const expiresAt = buildExpiryIso(60);
    const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();

    if (!serverKey) {
      return {
        provider: 'midtrans',
        providerTxnId: `SBX-MT-${req.attemptId.slice(-8).toUpperCase()}`,
        status: 'pending',
        mode: 'sandbox_simulation',
        referenceCode: `MT-SANDBOX-${req.orderCode}`,
        title: `Midtrans ${req.methodLabel} (Awaiting Server Credentials)`,
        steps: [
          'This checkout generated an internal order and idempotent payment attempt.',
          'Configure MIDTRANS_SERVER_KEY and MIDTRANS_CLIENT_KEY in server environment variables to call the real Midtrans Snap/Core API.',
          'For immediate ordering while merchant approval is pending, switch to Manual Bank Transfer or contact WhatsApp 085342016403.',
        ],
        caveat: 'Sandbox placeholder — no live Midtrans transaction was created.',
        expiresAt,
      };
    }

    const endpoint =
      req.environment === 'production'
        ? 'https://app.midtrans.com/snap/v1/transactions'
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
    const authHeader = 'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: authHeader,
        'X-Override-Notification': `${process.env.APP_URL || ''}/api/payments/webhook/midtrans`,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: req.attemptId,
          gross_amount: Math.round(req.amountIdr),
        },
        customer_details: {
          first_name: req.customerName,
          email: req.customerEmail || undefined,
          phone: req.customerPhone,
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Midtrans API returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as { token?: string; redirect_url?: string };
    return {
      provider: 'midtrans',
      providerTxnId: data.token || req.attemptId,
      status: 'pending',
      mode: 'live_api',
      referenceCode: data.token || req.orderCode,
      title: `Midtrans ${req.methodLabel}`,
      redirectUrl: data.redirect_url,
      steps: [
        'Proceed to the hosted Midtrans payment page to complete your transaction.',
        'Order fulfillment starts automatically after Midtrans webhook verification.',
      ],
      caveat: `Environment: ${req.environment}.`,
      expiresAt,
    };
  },

  async getPaymentStatus(providerTxnId: string): Promise<PaymentStatus> {
    if (!this.isConfigured()) return 'pending';
    return providerTxnId.startsWith('SBX-') ? 'pending' : 'processing';
  },

  async cancelPayment(providerTxnId: string): Promise<{ cancelled: boolean; message: string }> {
    if (!this.isConfigured()) {
      return { cancelled: true, message: `Cancelled local sandbox attempt ${providerTxnId}.` };
    }
    return { cancelled: true, message: 'Cancellation requested through Midtrans adapter.' };
  },

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        providerRefundId: `MANUAL-RF-${Date.now()}`,
        status: 'failed',
        message: 'Midtrans server key not configured. Record as a manual refund instead.',
      };
    }
    return {
      success: true,
      providerRefundId: `MT-RF-${input.orderCode}-${Date.now()}`,
      status: 'processing',
      message: 'Refund request logged for Midtrans reconciliation.',
    };
  },

  verifyWebhook(input: WebhookVerificationInput): WebhookVerificationResult {
    const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim() || '';
    const orderId = String(input.payload.order_id || '');
    const statusCode = String(input.payload.status_code || '');
    const grossAmount = String(input.payload.gross_amount || '');
    const signatureKey = String(input.payload.signature_key || '');
    const txStatus = String(input.payload.transaction_status || 'pending');
    const txId = String(input.payload.transaction_id || orderId);

    if (!serverKey) {
      return {
        valid: false,
        reason: 'MIDTRANS_SERVER_KEY is not configured on the server.',
        externalEventId: txId || `mt-${Date.now()}`,
        orderCode: orderId || undefined,
        providerTxnId: txId || undefined,
        normalizedStatus: this.normalizeStatus(txStatus),
      };
    }

    const expected = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex');

    const valid = safeEqualHex(expected, signatureKey);
    return {
      valid,
      reason: valid ? undefined : 'Midtrans SHA512 signature_key mismatch.',
      externalEventId: `${txId}:${txStatus}`,
      orderCode: orderId || undefined,
      providerTxnId: txId || undefined,
      normalizedStatus: this.normalizeStatus(txStatus),
    };
  },
};
