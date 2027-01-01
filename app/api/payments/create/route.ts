import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getPaymentAdapter } from '@/lib/payments/engine';
import {
  calculateAuthoritativeOrder,
  generateId,
  generateOrderCode,
  performBranchInventoryOperation,
  recordOrderStatusHistory,
  recordServerAudit,
  runtimeLedger,
} from '@/lib/server-store';
import type { OrderRecord, PaymentAttemptRecord } from '@/lib/types';

const CreateOrderPaymentSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(8).max(25),
  customerEmail: z.string().trim().email().or(z.literal('')).optional(),
  customerAddress: z.string().trim().max(350).optional(),
  orderMethod: z.enum(['pickup', 'delivery']),
  branchId: z.string().max(64).optional(),
  shippingZoneId: z.string().max(64).optional(),
  discountCode: z.string().max(32).optional(),
  paymentMethodCode: z.string().min(2).max(64),
  ownerUid: z.string().max(128).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(96),
        variantLabel: z.string().max(64).optional(),
        quantity: z.number().int().min(1).max(500),
      })
    )
    .min(1)
    .max(50),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = CreateOrderPaymentSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete all required checkout fields.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;

    if (input.orderMethod === 'delivery' && (!input.customerAddress || input.customerAddress.length < 5)) {
      return NextResponse.json(
        { error: 'Delivery address is required for local delivery orders.' },
        { status: 400 }
      );
    }

    // Idempotency check: prevent duplicate provider transactions on retries
    const existingAttemptId = runtimeLedger.idempotency.get(input.idempotencyKey);
    if (existingAttemptId) {
      const existingAttempt = runtimeLedger.attempts.get(existingAttemptId);
      const existingOrder = existingAttempt
        ? runtimeLedger.orders.get(existingAttempt.orderId)
        : undefined;
      if (existingAttempt && existingOrder) {
        return NextResponse.json({
          order: existingOrder,
          paymentAttempt: existingAttempt,
          idempotentReplay: true,
        });
      }
    }

    // Independently validate products, stock, shipping, discount, fees, and integer IDR total
    const summary = calculateAuthoritativeOrder({
      items: input.items,
      orderMethod: input.orderMethod,
      branchId: input.branchId,
      shippingZoneId: input.shippingZoneId,
      discountCode: input.discountCode,
      paymentMethodCode: input.paymentMethodCode,
    });

    const now = new Date().toISOString();
    const orderId = generateId('ord');
    const orderCode = generateOrderCode();
    const attemptId = generateId('att');

    const adapter = getPaymentAdapter(summary.paymentProvider);
    const environment: 'sandbox' | 'production' =
      summary.paymentProvider === 'manual'
        ? 'production'
        : adapter.isConfigured() && process.env.PAYMENT_ENV === 'production'
          ? 'production'
          : 'sandbox';

    const paymentResult = await adapter.createPayment({
      attemptId,
      orderId,
      orderCode,
      amountIdr: summary.totalIdr,
      methodCode: summary.paymentMethodCode,
      methodLabel: summary.paymentMethodLabel,
      methodGroup:
        summary.paymentProvider === 'manual'
          ? 'Manual Transfer'
          : summary.paymentMethodCode.includes('qris')
            ? 'QRIS'
            : summary.paymentMethodCode.includes('va')
              ? 'Virtual Account'
              : summary.paymentMethodCode.includes('card')
                ? 'Card Payment'
                : summary.paymentMethodCode.includes('retail')
                  ? 'Retail Payment'
                  : summary.paymentMethodCode.includes('bank')
                    ? 'Bank Transfer'
                    : 'E-Wallet',
      customerName: input.customerName,
      customerEmail: input.customerEmail || '',
      customerPhone: input.customerPhone,
      environment,
      idempotencyKey: input.idempotencyKey,
    });

    const order: OrderRecord = {
      id: orderId,
      tenant_id: summary.tenant_id,
      branch_id: summary.branch_id,
      branchName: summary.branchName,
      orderCode,
      ownerUid: input.ownerUid,
      source: 'website',
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail || '',
      customerAddress: input.customerAddress || "Pickup at Cikke'e, Jl. Salotungo, Soppeng",
      orderMethod: input.orderMethod,
      shippingZoneId: input.shippingZoneId,
      shippingZoneName: summary.shippingZoneName,
      subtotalIdr: summary.subtotalIdr,
      shippingIdr: summary.shippingIdr,
      discountIdr: summary.discountIdr,
      feeIdr: summary.feeIdr,
      totalIdr: summary.totalIdr,
      discountCode: summary.appliedDiscountCode,
      paymentStatus: 'pending',
      fulfillmentStatus: 'awaiting_payment',
      paymentProvider: summary.paymentProvider,
      paymentMethod: summary.paymentMethodCode,
      paymentMethodLabel: summary.paymentMethodLabel,
      activeAttemptId: attemptId,
      items: summary.items,
      createdAt: now,
      updatedAt: now,
    };

    const paymentAttempt: PaymentAttemptRecord = {
      attemptId,
      tenant_id: summary.tenant_id,
      branch_id: summary.branch_id,
      orderId,
      orderCode,
      provider: summary.paymentProvider,
      providerTxnId: paymentResult.providerTxnId,
      paymentMethod: summary.paymentMethodCode,
      paymentMethodLabel: summary.paymentMethodLabel,
      amountIdr: summary.totalIdr,
      status: paymentResult.status,
      mode: paymentResult.mode,
      paymentInstructions: {
        title: paymentResult.title,
        referenceCode: paymentResult.referenceCode,
        steps: paymentResult.steps,
        redirectUrl: paymentResult.redirectUrl,
        qrContent: paymentResult.qrContent,
        accountHint: paymentResult.accountHint,
        caveat: paymentResult.caveat,
      },
      expiresAt: paymentResult.expiresAt,
      createdAt: now,
      idempotencyKey: input.idempotencyKey,
    };

    // Reserve stock atomically at the fulfillment branch
    for (const item of summary.items) {
      performBranchInventoryOperation({
        tenant_id: summary.tenant_id,
        branch_id: summary.branch_id,
        product_id: item.productId,
        operation: 'reservation',
        quantity: item.quantity,
        referenceId: orderId,
        note: `Reserved for order ${orderCode}`,
        actorEmail: input.customerEmail || 'guest-checkout',
      });
    }

    runtimeLedger.orders.set(orderId, order);
    runtimeLedger.attempts.set(attemptId, paymentAttempt);
    runtimeLedger.idempotency.set(input.idempotencyKey, attemptId);

    recordOrderStatusHistory({
      tenant_id: summary.tenant_id,
      order_id: orderId,
      order_code: orderCode,
      order_status: order.fulfillmentStatus,
      payment_status: order.paymentStatus,
      actor_id: input.customerEmail || 'guest-checkout',
      reason: `Order created via ${summary.paymentProvider} (${paymentResult.mode})`,
    });

    recordServerAudit(
      input.customerEmail || 'guest-checkout',
      'order.created',
      'order',
      orderId,
      `Order ${orderCode} created at ${summary.branchName} via ${summary.paymentProvider} (${paymentResult.mode}) for Rp ${summary.totalIdr.toLocaleString('id-ID')}.`,
      summary.branch_id
    );

    return NextResponse.json({
      order,
      paymentAttempt,
      idempotentReplay: false,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to create order payment.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
