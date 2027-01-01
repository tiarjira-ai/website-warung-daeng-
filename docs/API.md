# Warung Daeng Soppeng — API Documentation

## Public Storefront Endpoints
- `GET /api/payments/providers` — Returns non-secret provider readiness states (`not_configured`, `env_detected`, `manual_active`) and active checkout payment methods.
- `POST /api/orders/calculate` — Independently validates product availability, variants, Soppeng delivery zones, promo codes, and payment fees; returns integer IDR totals.
- `POST /api/payments/create` — Idempotent order creation (via `idempotencyKey`), single-active-attempt guard, and adapter dispatch.
- `GET /api/payments/status?orderCode=WDS-...&phoneLast4=6403` — Verified order & payment attempt lookup.
- `POST /api/payments/cancel` — Safely cancels an unpaid payment attempt (verified with `phoneLast4`).

## Webhook Endpoints (Server-to-Server)
- `POST /api/payments/webhook/midtrans` — Verifies SHA512 `signature_key`.
- `POST /api/payments/webhook/xendit` — Verifies constant-time `x-callback-token`.
- `POST /api/payments/webhook/paylabs` — Verifies HMAC-SHA256 `X-SIGNATURE`.
- `POST /api/payments/webhook/doku` — Verifies HMAC-SHA256 `Signature`.
- `POST /api/payments/webhook/duitku` — Verifies HMAC-SHA256 `X-Duitku-Signature`.

All webhooks are deduplicated by `externalEventId`, logged in `payment_webhook_events` / audit trail, and update `paymentStatus` independently from `fulfillmentStatus`.

## Protected Admin Endpoints (Firebase ID Token Required)
- `GET /api/admin/overview` — Returns orders, attempts, webhook events, refunds, audit logs, and provider statuses for verified admin email.
- `PATCH /api/admin/overview` — Updates independent payment/fulfillment statuses or records auditable manual refunds.
