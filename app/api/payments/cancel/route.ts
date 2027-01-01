import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getPaymentAdapter } from '@/lib/payments/engine';
import {
  performBranchInventoryOperation,
  recordServerAudit,
  runtimeLedger,
} from '@/lib/server-store';

const CancelSchema = z.object({
  attemptId: z.string().min(3).max(96),
  orderCode: z.string().min(4).max(40),
  phoneLast4: z.string().min(4).max(4),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = CancelSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid cancellation request.' }, { status: 400 });
    }

    const attempt = runtimeLedger.attempts.get(parsed.data.attemptId);
    if (!attempt || attempt.orderCode !== parsed.data.orderCode) {
      return NextResponse.json({ error: 'Payment attempt not found.' }, { status: 404 });
    }

    const order = runtimeLedger.orders.get(attempt.orderId);
    if (!order) {
      return NextResponse.json({ error: 'Parent order not found.' }, { status: 404 });
    }

    const actualDigits = order.customerPhone.replace(/\D/g, '');
    if (!actualDigits.endsWith(parsed.data.phoneLast4)) {
      return NextResponse.json({ error: 'Phone verification mismatch.' }, { status: 403 });
    }

    if (order.paymentStatus === 'paid') {
      return NextResponse.json(
        { error: 'Paid orders cannot be cancelled directly; please request a refund.' },
        { status: 409 }
      );
    }

    const adapter = getPaymentAdapter(attempt.provider);
    const result = await adapter.cancelPayment(
      attempt.providerTxnId,
      attempt.mode === 'live_api' ? 'production' : 'sandbox'
    );

    attempt.status = 'cancelled';
    order.paymentStatus = 'cancelled';
    order.fulfillmentStatus = 'cancelled';
    order.updatedAt = new Date().toISOString();

    for (const item of order.items) {
      performBranchInventoryOperation({
        tenant_id: order.tenant_id,
        branch_id: order.branch_id,
        product_id: item.productId,
        operation: 'release',
        quantity: item.quantity,
        referenceId: order.id,
        note: `Released reservation on cancel for ${order.orderCode}`,
        actorEmail: order.customerEmail || 'customer',
      });
    }

    recordServerAudit(
      order.customerEmail || 'customer',
      'payment.cancelled',
      'payment_attempt',
      attempt.attemptId,
      result.message
    );

    return NextResponse.json({ cancelled: true, message: result.message, order, paymentAttempt: attempt });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to cancel payment attempt.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
