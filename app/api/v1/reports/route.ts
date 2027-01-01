import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/server-auth';
import { runtimeLedger } from '@/lib/server-store';
import { DEFAULT_TENANT_ID } from '@/lib/tenant-data';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  const tenantId = auth.tenant_id || DEFAULT_TENANT_ID;
  const orders = Array.from(runtimeLedger.orders.values()).filter(
    (o) => o.tenant_id === tenantId
  );
  const refunds = Array.from(runtimeLedger.refunds.values()).filter(
    (r) => (r.tenant_id || tenantId) === tenantId
  );
  const branches = Array.from(runtimeLedger.branches.values()).filter(
    (b) => b.tenant_id === tenantId
  );

  const byBranch = branches.map((branch) => {
    const bOrders = orders.filter((o) => o.branch_id === branch.branch_id);
    const paid = bOrders.filter((o) => o.paymentStatus === 'paid');
    const bRefunds = refunds.filter((r) => r.branch_id === branch.branch_id && r.status === 'refunded');
    const grossPaidIdr = paid.reduce((s, o) => s + o.totalIdr, 0);
    const refundedIdr = bRefunds.reduce((s, r) => s + r.amountIdr, 0);
    return {
      branch_id: branch.branch_id,
      name: branch.name,
      status: branch.status,
      orderCount: bOrders.length,
      paidCount: paid.length,
      netVerifiedSalesIdr: Math.max(0, grossPaidIdr - refundedIdr),
    };
  });

  return NextResponse.json({
    tenant_id: tenantId,
    generatedAt: new Date().toISOString(),
    byBranch,
  });
}
