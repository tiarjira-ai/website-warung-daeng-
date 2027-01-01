import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAdminRequest } from '@/lib/server-auth';
import {
  calculateAuthoritativeOrder,
  generateId,
  generateOrderCode,
  performBranchInventoryOperation,
  recordOrderStatusHistory,
  recordServerAudit,
  runtimeLedger,
} from '@/lib/server-store';
import { DEFAULT_TENANT_ID } from '@/lib/tenant-data';
import type { OrderRecord } from '@/lib/types';

const CreateV1OrderSchema = z.object({
  branchId: z.string().min(2).max(64).optional(),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(8).max(25),
  customerEmail: z.string().trim().email().max(150).optional().or(z.literal('')),
  customerAddress: z.string().trim().max(350).default("Pickup at Cikke'e, Jl. Salotungo"),
  orderMethod: z.enum(['pickup', 'delivery']),
  shippingZoneId: z.string().max(64).optional(),
  discountCode: z.string().max(32).optional(),
  paymentMethodCode: z.string().max(64).default('manual_bank_transfer'),
  source: z.enum(['website', 'pos', 'qr_self_order']).default('website'),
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

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  const tenantId = auth.tenant_id || DEFAULT_TENANT_ID;
  const { searchParams } = new URL(req.url);
  const branchFilter = searchParams.get('branch_id')?.trim();

  const orders = Array.from(runtimeLedger.orders.values())
    .filter((o) => o.tenant_id === tenantId)
    .filter((o) => !branchFilter || o.branch_id === branchFilter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json({ tenant_id: tenantId, orders });
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = CreateV1OrderSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid order payload.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const summary = calculateAuthoritativeOrder({
      items: data.items,
      orderMethod: data.orderMethod,
      branchId: data.branchId,
      shippingZoneId: data.shippingZoneId,
      discountCode: data.discountCode,
      paymentMethodCode: data.paymentMethodCode,
    });

    const now = new Date().toISOString();
    const orderId = generateId('ord');
    const orderCode = generateOrderCode();

    for (const line of summary.items) {
      performBranchInventoryOperation({
        tenant_id: summary.tenant_id,
        branch_id: summary.branch_id,
        product_id: line.productId,
        operation: 'reservation',
        quantity: line.quantity,
        referenceId: orderId,
        note: `Reserved via /api/v1/orders (${orderCode})`,
        actorEmail: data.customerEmail || 'guest',
      });
    }

    const order: OrderRecord = {
      id: orderId,
      tenant_id: summary.tenant_id,
      branch_id: summary.branch_id,
      branchName: summary.branchName,
      orderCode,
      source: data.source,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      customerEmail: data.customerEmail || '',
      customerAddress: data.customerAddress,
      orderMethod: data.orderMethod,
      shippingZoneId: data.shippingZoneId,
      shippingZoneName: summary.shippingZoneName,
      items: summary.items,
      subtotalIdr: summary.subtotalIdr,
      shippingIdr: summary.shippingIdr,
      discountIdr: summary.discountIdr,
      discountCode: summary.appliedDiscountCode,
      feeIdr: summary.feeIdr,
      totalIdr: summary.totalIdr,
      paymentStatus: 'pending',
      fulfillmentStatus: 'awaiting_payment',
      paymentProvider: summary.paymentProvider,
      paymentMethod: summary.paymentMethodCode,
      paymentMethodLabel: summary.paymentMethodLabel,
      activeAttemptId: '',
      createdAt: now,
      updatedAt: now,
    };

    runtimeLedger.orders.set(orderId, order);
    recordOrderStatusHistory({
      tenant_id: summary.tenant_id,
      order_id: orderId,
      order_code: orderCode,
      order_status: order.fulfillmentStatus,
      payment_status: order.paymentStatus,
      actor_id: data.customerEmail || 'guest',
      reason: `Order created via /api/v1/orders (${data.source})`,
    });
    recordServerAudit(
      data.customerEmail || 'guest',
      'order.created_v1',
      'order',
      orderId,
      `Order ${orderCode} created at ${summary.branchName} (${data.source})`,
      summary.branch_id
    );

    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to create order.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
