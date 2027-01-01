import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { calculateAuthoritativeOrder } from '@/lib/server-store';

const CalculateSchema = z.object({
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
  orderMethod: z.enum(['pickup', 'delivery']),
  branchId: z.string().max(64).optional(),
  shippingZoneId: z.string().max(64).optional(),
  discountCode: z.string().max(32).optional(),
  paymentMethodCode: z.string().max(64).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = CalculateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid order calculation payload.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const summary = calculateAuthoritativeOrder(parsed.data);
    return NextResponse.json({ summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to calculate order total.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
