import { NextResponse } from 'next/server';
import { getLiveProviderStatuses } from '@/lib/payments/engine';
import { INITIAL_PAYMENT_METHODS } from '@/lib/catalog-data';

export async function GET() {
  const providers = getLiveProviderStatuses();
  const activeProviderIds = new Set(providers.filter((p) => p.enabled).map((p) => p.providerId));
  const methods = INITIAL_PAYMENT_METHODS.filter(
    (m) => m.active && activeProviderIds.has(m.providerId)
  );
  return NextResponse.json({
    providers,
    methods,
    checkedAt: new Date().toISOString(),
  });
}
