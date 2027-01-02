import crypto from 'node:crypto';
import { INITIAL_PAYMENT_METHODS } from '@/lib/catalog-data';
import type { PaymentMethodOption, PaymentProviderId, TenantConfig } from '@/lib/types';

export function computePaymentFingerprint(input: {
  tenant_id: string;
  order_id: string;
  provider_id: string;
  payment_method: string;
  amount_idr: number;
}): string {
  const canonical = [
    input.tenant_id.trim(),
    input.order_id.trim(),
    input.provider_id.trim(),
    input.payment_method.trim(),
    String(Math.round(input.amount_idr)),
  ].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function validateTenantActive(tenant: TenantConfig | undefined): TenantConfig {
  if (!tenant) {
    throw new Error('Tenant not found.');
  }
  if (tenant.status !== 'active') {
    throw new Error(`Tenant "${tenant.name}" is not active.`);
  }
  return tenant;
}

export function validateProviderAndMethod(
  providerId: string,
  methodCode: string
): { providerId: PaymentProviderId; method: PaymentMethodOption } {
  const allowedProviders: PaymentProviderId[] = [
    'midtrans',
    'xendit',
    'paylabs',
    'doku',
    'duitku',
    'manual',
  ];
  if (!allowedProviders.includes(providerId as PaymentProviderId)) {
    throw new Error(`Unsupported payment provider "${providerId}".`);
  }

  const method = INITIAL_PAYMENT_METHODS.find(
    (m) => m.code === methodCode && m.providerId === providerId && m.active
  );
  if (!method) {
    throw new Error(
      `Payment method "${methodCode}" is not enabled for provider "${providerId}".`
    );
  }

  return { providerId: providerId as PaymentProviderId, method };
}

export function assertValidRupiahAmount(amount: number): number {
  const rounded = Math.round(Number(amount));
  if (!Number.isFinite(rounded) || !Number.isInteger(rounded) || rounded <= 0) {
    throw new Error('Payment amount must be a positive integer Rupiah value.');
  }
  return rounded;
}
