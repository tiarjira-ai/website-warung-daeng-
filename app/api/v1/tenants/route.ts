import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/server-auth';
import { runtimeLedger } from '@/lib/server-store';
import { DEFAULT_TENANT_ID } from '@/lib/tenant-data';

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  const tenant = runtimeLedger.tenants.get(DEFAULT_TENANT_ID);

  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found.' }, { status: 404 });
  }

  // Non-admin callers only receive safe public tenant summary
  if (!auth.ok) {
    return NextResponse.json({
      tenant: {
        tenant_id: tenant.tenant_id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status,
        primaryCurrency: tenant.primaryCurrency,
      },
    });
  }

  return NextResponse.json({
    tenant,
    tenants: Array.from(runtimeLedger.tenants.values()),
  });
}
