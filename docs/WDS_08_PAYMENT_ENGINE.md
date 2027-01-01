# WDS_08_PAYMENT_ENGINE — Multi-Payment Orchestration (V3.0 FINAL)

## Architecture Modules
- `lib/payments/core/payment-state-machine.ts` — Explicit transition graph (`created` → `pending` → `processing` → `paid` / `failed` / `expired` / `cancelled`, `paid` → `partially_refunded` / `refunded`) preventing stale webhooks from overwriting terminal states.
- `lib/payments/core/payment-validator.ts` — Tenant active check, provider/method matrix validation, integer Rupiah validation, and SHA-256 idempotency fingerprinting.
- `lib/payments/core/payment-orchestrator.ts` — Durable two-phase orchestration (`pending` attempt commit before external provider call), scoped idempotency (`tenant_id + order_id + idempotency_key`), conflict rejection, and active-provider switch guard.
- `lib/payments/core/payment-reconciliation.ts` — Detects amount mismatches, missing attempts, expired pending attempts, and refund-exceeds-paid anomalies.
- `lib/payments/refunds/refund-service.ts` — Refundable balance validation, manual vs provider capability check, partial/full refunds, and audit history.
- `lib/payments/adapters/` — Midtrans (SHA-512), Xendit (constant-time callback token), Paylabs/DOKU/Duitku (HMAC-SHA256), and Manual Bank Transfer (active).

## Versioned Endpoints (`/api/v1/*`)
- `POST /api/v1/payments/create` — Orchestrated payment creation (never trusts client amounts).
- `POST /api/v1/payments/refunds` — Admin-verified partial/full refunds.
- `GET /api/v1/payments/reconcile` — Tenant-scoped payment reconciliation report.
- `POST /api/v1/webhooks/{midtrans|xendit|paylabs|doku|duitku}` — Verified, idempotent webhook processing with state machine enforcement and fulfillment gating strictly on verified `paid`.

## Honest Status Note
All automated gateways (`midtrans`, `xendit`, `paylabs`, `doku`, `duitku`) are scaffolded with signature verification and adapter contracts, and remain in honest **Sandbox / Awaiting Credentials** mode until merchant keys are configured in server environment variables. Manual bank transfer requires staff verification before marking orders paid.
