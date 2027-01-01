import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAdminRequest } from '@/lib/server-auth';
import { generateId, recordServerAudit, runtimeLedger } from '@/lib/server-store';
import { DEFAULT_TENANT_ID } from '@/lib/tenant-data';

const CreateBranchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(32),
  address: z.string().trim().min(5).max(300),
  phone: z.string().trim().min(6).max(25),
  openHours: z.string().trim().min(2).max(120),
  status: z.enum(['active', 'planned', 'inactive']).default('planned'),
  acceptsOnlineOrders: z.boolean().default(false),
});

const PatchBranchSchema = z.object({
  branch_id: z.string().min(2).max(64),
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().min(5).max(300).optional(),
  phone: z.string().trim().min(6).max(25).optional(),
  openHours: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['active', 'planned', 'inactive']).optional(),
  acceptsOnlineOrders: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const includeAll = searchParams.get('all') === '1';

  const branches = Array.from(runtimeLedger.branches.values()).filter(
    (b) => b.tenant_id === DEFAULT_TENANT_ID
  );

  if (includeAll) {
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
    }
    return NextResponse.json({ branches });
  }

  return NextResponse.json({
    branches: branches.filter((b) => b.status === 'active'),
  });
}

export async function POST(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  try {
    const raw = await req.json();
    const parsed = CreateBranchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid branch details.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const branchId = generateId('branch');
    const now = new Date().toISOString();
    const branch = {
      id: branchId,
      tenant_id: auth.tenant_id || DEFAULT_TENANT_ID,
      branch_id: branchId,
      ...parsed.data,
      isPrimary: false,
      updatedAt: now,
    };

    runtimeLedger.branches.set(branchId, branch);

    // Ensure the new branch immediately has tracked inventory rows for shared catalog products
    const { INITIAL_PRODUCTS } = await import('@/lib/catalog-data');
    for (const p of INITIAL_PRODUCTS) {
      const invKey = `${branchId}__${p.id}`;
      runtimeLedger.branchInventory.set(invKey, {
        id: invKey,
        tenant_id: branch.tenant_id,
        branch_id: branchId,
        product_id: p.id,
        productName: p.name,
        stock_on_hand: 0,
        reserved: 0,
        low_stock_threshold: p.isFrozen ? 6 : 10,
        updatedAt: now,
      });
    }

    recordServerAudit(
      auth.email || 'admin',
      'branch.created',
      'branch',
      branchId,
      `Created branch "${branch.name}" (${branch.code}).`,
      branchId
    );
    return NextResponse.json({ branch }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to create branch.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  try {
    const raw = await req.json();
    const parsed = PatchBranchSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid branch update payload.' }, { status: 400 });
    }

    const existing = runtimeLedger.branches.get(parsed.data.branch_id);
    if (!existing || existing.tenant_id !== (auth.tenant_id || DEFAULT_TENANT_ID)) {
      return NextResponse.json({ error: 'Branch not found for tenant.' }, { status: 404 });
    }

    const updated = {
      ...existing,
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    runtimeLedger.branches.set(updated.branch_id, updated);
    recordServerAudit(
      auth.email || 'admin',
      'branch.updated',
      'branch',
      updated.branch_id,
      `Updated branch "${updated.name}" status=${updated.status}.`,
      updated.branch_id
    );
    return NextResponse.json({ branch: updated });
  } catch {
    return NextResponse.json({ error: 'Unable to update branch.' }, { status: 400 });
  }
}
