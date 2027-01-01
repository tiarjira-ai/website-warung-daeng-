import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_EMAIL } from '@/lib/catalog-data';
import { getLiveProviderStatuses } from '@/lib/payments/engine';
import { verifyAdminRequest } from '@/lib/server-auth';
import {
  performBranchInventoryOperation,
  recordOrderStatusHistory,
  recordServerAudit,
  runtimeLedger,
} from '@/lib/server-store';
import { DEFAULT_TENANT_ID } from '@/lib/tenant-data';
import type { FulfillmentStatus, PaymentStatus } from '@/lib/types';

export async function GET(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  return NextResponse.json({
    orders: Array.from(runtimeLedger.orders.values()).sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    ),
    attempts: Array.from(runtimeLedger.attempts.values()).sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    ),
    webhooks: Array.from(runtimeLedger.webhooks.values()).sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    ),
    refunds: Array.from(runtimeLedger.refunds.values()).sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    ),
    auditLogs: runtimeLedger.auditLogs,
    providers: getLiveProviderStatuses(),
    tenant: runtimeLedger.tenants.get(DEFAULT_TENANT_ID),
    branches: Array.from(runtimeLedger.branches.values()),
    inventoryMovements: runtimeLedger.inventoryMovements.slice(0, 60),
    orderStatusHistory: runtimeLedger.orderStatusHistory.slice(0, 60),
    memberships: runtimeLedger.memberships,
    notifications: runtimeLedger.notifications.slice(0, 30),
  });
}

export async function PATCH(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      orderId?: string;
      paymentStatus?: PaymentStatus;
      fulfillmentStatus?: FulfillmentStatus;
      action?: 'update_order' | 'record_refund';
      amountIdr?: number;
      reason?: string;
    };

    if (body.action === 'record_refund' && body.orderId) {
      const order = runtimeLedger.orders.get(body.orderId);
      if (!order) {
        return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      }
      const refundAmount = Math.round(Number(body.amountIdr || 0));
      if (!refundAmount || refundAmount <= 0 || refundAmount > order.totalIdr) {
        return NextResponse.json({ error: 'Invalid refund amount.' }, { status: 400 });
      }
      const now = new Date().toISOString();
      const refundId = `rf-${Date.now()}`;
      runtimeLedger.refunds.set(refundId, {
        refundId,
        tenant_id: order.tenant_id,
        branch_id: order.branch_id,
        orderId: order.id,
        orderCode: order.orderCode,
        provider: order.paymentProvider,
        amountIdr: refundAmount,
        reason: String(body.reason || 'Manual staff refund').slice(0, 300),
        status: 'refunded',
        isManual: true,
        createdBy: authCheck.email || ADMIN_EMAIL,
        createdAt: now,
        updatedAt: now,
      });
      order.paymentStatus = refundAmount < order.totalIdr ? 'partially_refunded' : 'refunded';
      order.updatedAt = now;
      recordServerAudit(
        authCheck.email || ADMIN_EMAIL,
        'refund.recorded',
        'refund',
        refundId,
        `Manual refund Rp${refundAmount.toLocaleString('id-ID')} linked to ${order.orderCode}.`,
        order.branch_id
      );
      return NextResponse.json({ ok: true, order });
    }

    if (body.orderId) {
      const order = runtimeLedger.orders.get(body.orderId);
      if (!order) {
        return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      }
      const prevStatus = order.paymentStatus;
      if (body.paymentStatus) order.paymentStatus = body.paymentStatus;
      if (body.fulfillmentStatus) order.fulfillmentStatus = body.fulfillmentStatus;
      order.updatedAt = new Date().toISOString();

      // Convert reserved branch stock into final sale deduction when verified paid
      if (prevStatus !== 'paid' && order.paymentStatus === 'paid') {
        for (const item of order.items) {
          performBranchInventoryOperation({
            tenant_id: order.tenant_id,
            branch_id: order.branch_id,
            product_id: item.productId,
            operation: 'sale_deduction',
            quantity: item.quantity,
            referenceId: order.id,
            note: `Sale verified paid for ${order.orderCode}`,
            actorEmail: authCheck.email || ADMIN_EMAIL,
          });
        }
      }

      recordOrderStatusHistory({
        tenant_id: order.tenant_id,
        order_id: order.id,
        order_code: order.orderCode,
        order_status: order.fulfillmentStatus,
        payment_status: order.paymentStatus,
        actor_id: authCheck.email || ADMIN_EMAIL,
        reason: `Admin status update (prev payment=${prevStatus})`,
      });

      recordServerAudit(
        authCheck.email || ADMIN_EMAIL,
        'order.updated',
        'order',
        order.id,
        `Updated ${order.orderCode}: payment=${order.paymentStatus}, fulfillment=${order.fulfillmentStatus}.`,
        order.branch_id
      );
      return NextResponse.json({ ok: true, order });
    }

    return NextResponse.json({ error: 'Invalid admin update request.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Unable to process admin update.' }, { status: 400 });
  }
}
