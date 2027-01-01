import { NextRequest, NextResponse } from 'next/server';
import { reconcileTenantPayments } from '@/lib/payments/core/payment-reconciliation';
import { verifyAdminRequest } from '@/lib/server-auth';
import { DEFAULT_TENANT_ID } from '@/lib/tenant-data';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  const tenantId = auth.tenant_id || DEFAULT_TENANT_ID;
  const report = reconcileTenantPayments(tenantId);
  return NextResponse.json(report);
}
