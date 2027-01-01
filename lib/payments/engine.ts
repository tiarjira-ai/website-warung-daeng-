import { INITIAL_PAYMENT_PROVIDERS } from '../catalog-data';
import type { PaymentProviderConfig, PaymentProviderId } from '../types';
import { manualAdapter } from './adapters/manual';
import { midtransAdapter } from './adapters/midtrans';
import { dokuAdapter, duitkuAdapter, paylabsAdapter } from './adapters/regional';
import { xenditAdapter } from './adapters/xendit';
import type { PaymentProviderAdapter } from './types';

const ADAPTER_REGISTRY: Record<PaymentProviderId, PaymentProviderAdapter> = {
  midtrans: midtransAdapter,
  xendit: xenditAdapter,
  paylabs: paylabsAdapter,
  doku: dokuAdapter,
  duitku: duitkuAdapter,
  manual: manualAdapter,
};

export function getPaymentAdapter(providerId: PaymentProviderId): PaymentProviderAdapter {
  return ADAPTER_REGISTRY[providerId];
}

export function maskSecretValue(value: string | undefined): string {
  if (!value || value.trim().length === 0) return '';
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(10, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

export function getLiveProviderStatuses(): PaymentProviderConfig[] {
  return INITIAL_PAYMENT_PROVIDERS.map((base) => {
    const adapter = ADAPTER_REGISTRY[base.providerId];
    const configured = adapter.isConfigured();
    if (base.providerId === 'manual') {
      return { ...base, integrationState: 'manual_active' };
    }
    return {
      ...base,
      integrationState: configured ? 'env_detected' : 'not_configured',
      merchantCodeMasked: configured
        ? maskSecretValue(process.env[base.envVarNames[0]])
        : '',
    };
  });
}
