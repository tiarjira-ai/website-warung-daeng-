import { NextRequest, NextResponse } from 'next/server';
import { runtimeLedger } from '@/lib/server-store';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const orderCode = (searchParams.get('orderCode') || '').trim().toUpperCase();
  const phoneLast4 = (searchParams.get('phoneLast4') || '').trim().replace(/\D/g, '');

  if (!orderCode) {
    return NextResponse.json({ error: 'Order code is required.' }, { status: 400 });
  }

  let matchedOrder = null;
  for (const order of runtimeLedger.orders.values()) {
    if (order.orderCode === orderCode) {
      matchedOrder = order;
      break;
    }
  }

  if (!matchedOrder) {
    return NextResponse.json(
      { error: `No recent server session order found with code ${orderCode}.` },
      { status: 404 }
    );
  }

  // Require last 4 digits of WhatsApp number to prevent unauthenticated PII lookup
  const actualDigits = matchedOrder.customerPhone.replace(/\D/g, '');
  if (!phoneLast4 || !actualDigits.endsWith(phoneLast4)) {
    return NextResponse.json(
      { error: 'Please provide the matching last 4 digits of your WhatsApp number.' },
      { status: 403 }
    );
  }

  const attempt = runtimeLedger.attempts.get(matchedOrder.activeAttemptId) || null;

  return NextResponse.json({
    order: {
      id: matchedOrder.id,
      orderCode: matchedOrder.orderCode,
      source: matchedOrder.source,
      orderMethod: matchedOrder.orderMethod,
      shippingZoneName: matchedOrder.shippingZoneName,
      subtotalIdr: matchedOrder.subtotalIdr,
      shippingIdr: matchedOrder.shippingIdr,
      discountIdr: matchedOrder.discountIdr,
      feeIdr: matchedOrder.feeIdr,
      totalIdr: matchedOrder.totalIdr,
      paymentStatus: matchedOrder.paymentStatus,
      fulfillmentStatus: matchedOrder.fulfillmentStatus,
      paymentProvider: matchedOrder.paymentProvider,
      paymentMethodLabel: matchedOrder.paymentMethodLabel,
      items: matchedOrder.items,
      createdAt: matchedOrder.createdAt,
      updatedAt: matchedOrder.updatedAt,
    },
    paymentAttempt: attempt,
  });
}
