import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { processPaymentRefund } from '@/lib/payments/refunds/refund-service';
import { verifyAdminRequest } from '@/lib/server-auth';
import { DEFAULT_TENANT_ID } from '@/lib/tenant-data';

const RefundRequestSchema = z.object({
  tenant_id: z.string().min(2).max(64).default(DEFAULT_TENANT_ID),
  payment_id: z.string().min(2).max(128),
  amount: z.number().int().positive(),
  reason: z.string().trim().min(3).max(300),
});

export async function POST(req: NextRequest) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  try {
    const raw = await req.json();
    const parsed = RefundRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid refund request.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Enforce server-verified tenant scope
    const tenantId = auth.tenant_id || DEFAULT_TENANT_ID;
    if (parsed.data.tenant_id !== tenantId) {
      return NextResponse.json({ error: 'Cross-tenant refund denied.' }, { status: 403 });
    }

    const refund = await processPaymentRefund({
      tenant_id: tenantId,
      payment_id: parsed.data.payment_id,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      actorEmail: auth.email || 'admin',
    });

    return NextResponse.json({ refund }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to process refund.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
