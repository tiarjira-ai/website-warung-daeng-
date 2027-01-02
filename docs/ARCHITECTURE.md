# Warung Daeng Soppeng — System Architecture & Deployment Guide

## 1. Dual Hosting Strategy
- **Primary Production (Cloudflare Workers via OpenNext)**: Full Next.js 15 App Router SSR, API routes, DNS, SSL/TLS, CDN caching, and production domain via `@opennextjs/cloudflare` (`bun run cf:build` / `bun run cf:deploy`). Output: `.open-next/worker.js` and `.open-next/assets`.
- **Secondary Preview / Staging (Vercel)**: PR preview deployments, QA, staging verification, and rapid recovery. Do not map both platforms to overwrite the same production DNS records.

## 2. Environment Separation
| Environment | Hosting | Firebase Project | Payment Mode |
| --- | --- | --- | --- |
| Development | Local (`next dev`) | Dev / Sandbox DB | Sandbox / Manual |
| Staging | Vercel Preview | Staging DB | Sandbox |
| Production | Cloudflare Workers (OpenNext) | Production DB | Live Credentials |

## 3. Payment Orchestration Engine
All checkout UI interacts strictly with standardized internal API routes (`/api/orders/calculate`, `/api/payments/create`, `/api/payments/status`, `/api/payments/cancel`). Provider-specific logic lives exclusively inside `lib/payments/adapters/`:
- `midtrans.ts` — SHA512 `signature_key` webhook verification.
- `xendit.ts` — Constant-time `x-callback-token` verification.
- `regional.ts` — Paylabs, DOKU, and Duitku adapters with HMAC-SHA256 verification.
- `manual.ts` — Active manual bank transfer fallback verified by authorized staff.

> **Readiness Notice**: Automated payment gateways remain in `not_configured` / sandbox simulation mode until valid merchant API keys are configured in server environment variables and end-to-end webhook tests pass.

## 4. Backup & Recovery
- Schedule daily automated Firestore exports to a dedicated Cloud Storage bucket in the production GCP project.
- Keep `firestore.rules`, `firestore.indexes.json`, and `storage.rules` version-controlled in GitHub.
- Reconcile financial reports strictly from verified `paid` transactions minus audited `refunded` records.

## 5. Future Warung Daeng Smart POS Integration
Every order includes a `source` field (`website`, `pos`, or `qr_self_order`), integer Rupiah pricing (`priceIdr`, `totalIdr`), and dedicated `/inventory/{productId}` tracking so future Smart POS, Kitchen Display System (KDS), QR Self-Order, and multi-branch sync modules integrate cleanly without schema rewrites.
