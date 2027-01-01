import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAdminRequest } from '@/lib/server-auth';
import {
  performBranchInventoryOperation,
  recordServerAudit,
  runtimeLedger,
} from '@/lib/server-store';
import { DEFAULT_BRANCH_ID, DEFAULT_TENANT_ID } from '@/lib/tenant-data';

const InventoryOpSchema = z.object({
  branch_id: z.string().min(2).max(64),
  product_id: z.string().min(2).max(96),
  operation: z.enum([
    'stock_in',
    'stock_out',
    'adjustment',
    'reservation',
    'release',
    'sale_deduction',
    'return',
  ]),
  quantity: z.number().int().min(0).max(100000),
  note: z.string().max(300).default('Manual branch stock update'),
});

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const branchId = (searchParams.get('branch_id') || DEFAULT_BRANCH_ID).trim();

  const branch = runtimeLedger.branches.get(branchId);
  if (!branch || branch.tenant_id !== (auth.tenant_id || DEFAULT_TENANT_ID)) {
    return NextResponse.json({ error: 'Branch not found for tenant.' }, { status: 404 });
  }

  const inventory = Array.from(runtimeLedger.branchInventory.values()).filter(
    (inv) => inv.branch_id === branchId && inv.tenant_id === branch.tenant_id
  );
  const movements = runtimeLedger.inventoryMovements
    .filter((m) => m.branch_id === branchId && m.tenant_id === branch.tenant_id)
    .slice(0, 60);

  return NextResponse.json({ branch, inventory, movements });
}

export async function POST(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  try {
    const raw = await req.json();
    const parsed = InventoryOpSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid inventory operation payload.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { record, movement } = performBranchInventoryOperation({
      tenant_id: auth.tenant_id || DEFAULT_TENANT_ID,
      branch_id: parsed.data.branch_id,
      product_id: parsed.data.product_id,
      operation: parsed.data.operation,
      quantity: parsed.data.quantity,
      note: parsed.data.note,
      actorEmail: auth.email || 'admin',
    });

    recordServerAudit(
      auth.email || 'admin',
      `inventory.${parsed.data.operation}`,
      'branch_inventory',
      record.id,
      `${record.productName} (${parsed.data.operation} ${parsed.data.quantity}) -> on_hand=${record.stock_on_hand}, reserved=${record.reserved}`,
      parsed.data.branch_id
    );

    return NextResponse.json({ record, movement });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Inventory operation failed.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
