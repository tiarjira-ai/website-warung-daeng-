# WDS_03_DATABASE_SCHEMA — Warung Daeng Soppeng (V3.0 FINAL)

## Database & Architecture
- **Engine**: Firebase Cloud Firestore (Multi-Tenant / Multi-Branch)
- **Canonical Types**: `lib/schema-v3.ts`
- **Indexes**: `firestore.indexes.json`
- **Security Rules**: `firestore.rules` (enforced via ESLint security rules plugin + deployed)
- **Entity Blueprint**: `firebase-blueprint.json`

## Design Principles
1. Every tenant-owned record carries `tenant_id`.
2. Branch-dependent records carry `branch_id` (`branch_inventory`, `inventory_movements`, `orders`, branch-scoped `audit_logs` & `system_notifications`).
3. Financial totals, discounts, shipping fees, and prices are stored as **integer Rupiah (IDR)**.
4. Server timestamps (`serverTimestamp()` / `request.time`) are enforced in Security Rules.
5. Historical line items (`order_items`) snapshot product name and unit price at checkout time.
6. Immutable append-only trails: `inventory_movements`, `order_items`, `order_status_history`, `payment_webhook_events`, and `audit_logs`.
7. Plaintext payment gateway secrets are **never** stored in Firestore — only `credential_secret_reference` / server env variable names.
8. Browser clients can never directly update payment status, order payment status, refund status, provider transaction references, or order financial totals.

## Backup, Retention & Recovery Policy
- **Scheduled Exports**: Configure daily Cloud Firestore managed exports (`gcloud firestore export gs://<backup-bucket>/wds-firestore/$(date +%F)`) once billing/production project promotion is active.
- **Storage Isolation**: Store backups in a dedicated versioned bucket with uniform bucket-level access restricted to backup service accounts and platform owners.
- **Retention**:
  - Daily exports: 30 days
  - Weekly snapshots: 12 weeks
  - Monthly financial snapshots: 7 years (aligned with transaction/tax record retention)
- **Restore Drills**: Run quarterly restore verification into a staging Firestore database (`firebase-staging`), verifying order totals, inventory movement reconciliation, and tenant membership access before signing off.
- **Change Audit**: Every production schema, index, or `firestore.rules` deployment is tracked in git and logged under `audit_logs`.

## Security Rules Alignment Note
The live storefront/admin client preserves compatibility with V2/V3 runtime collections (`orders`, `products`, `branch_inventory`, etc.) while enforcing all Section 20 financial immutability rules and securing all 32 collections listed in `lib/schema-v3.ts`.
