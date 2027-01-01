import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { orchestratePaymentCreation } from '@/lib/payments/core/payment-orchestrator';
import { DEFAULT_TENANT_ID } from '@/lib/tenant-data';

const CreatePaymentV1Schema = z.object({
  tenant_id: z.string().min(2).max(64).default(DEFAULT_TENANT_ID),
  order_id: z.string().min(2).max(128),
  provider_id: z.enum(['midtrans', 'xendit', 'paylabs', 'doku', 'duitku', 'manual']),
  payment_method: z.string().min(2).max(64),
  idempotency_key: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = CreatePaymentV1Schema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid payment creation request.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await orchestratePaymentCreation({
      tenant_id: parsed.data.tenant_id,
      order_id: parsed.data.order_id,
      provider_id: parsed.data.provider_id,
      payment_method: parsed.data.payment_method,
      idempotency_key: parsed.data.idempotency_key,
      actorEmail: 'api-v1-checkout',
    });

    return NextResponse.json(result, {
      status: result.idempotentReplay ? 200 : 201,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to create payment attempt.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
