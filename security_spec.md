# Warung Daeng Soppeng — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: No collection or subcollection is accessible unless explicitly matched.
2. **Identity & Email Verification**: All admin/staff writes require `request.auth != null && request.auth.token.email_verified == true`. Role lookups read `/admins/{uid}` or `/users/{uid}` (never trusting client claims). The bootstrap owner `tiarjira@gmail.com` is only accepted when `request.auth.token.email_verified == true`.
3. **No Self-Assigned Roles**: Customers registering in `/users/{userId}` can only create documents with `role == 'customer'` and cannot escalate `role` on update.
4. **PII Isolation**: Emails, WhatsApp numbers, and delivery addresses in `/users/{userId}/private/info`, `/customers/{id}`, and `/orders/{id}` are strictly restricted to the owning UID or verified admins. Blanket `isSignedIn()` reads are forbidden.
5. **Payment & Fulfillment Separation**: Clients cannot mark an order `paymentStatus: 'paid'` or mutate payment ledger records (`/payments`, `/payment_webhook_events`). Only verified admins/server workflows can transition payment states.
6. **Immutable Identifiers & Timestamps**: `createdAt`, `ownerUid`, `orderCode`, and `actorUid` cannot change after creation. Server timestamp checks (`request.time`) enforce temporal integrity on client writes.
7. **ID Poisoning & Volumetric Guards**: All path IDs pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). Every string and integer field has bounded length/range checks.
8. **Audit Log Immutability**: `/audit_logs` records are append-only by admins; update and delete are permanently denied.

## 2. The "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Token `{ email: "tiarjira@gmail.com", email_verified: false }` writing to `/products/bakso-bakar`.
2. **Self-Assigned Super Admin**: New customer creating `/users/user_abc` with `{ role: "super_admin" }`.
3. **Role Escalation Update**: Existing customer updating `/users/user_abc` changing `role` from `"customer"` to `"admin"`.
4. **Shadow Field Injection**: Updating `/products/bakso-bakar` with extra field `{ isFeaturedOverride: true }`.
5. **Negative Price Poisoning**: Admin creating `/products/test-item` with `{ priceIdr: -5000 }`.
6. **Fake Payment Confirmation**: Customer updating their own `/orders/ord_1` to `{ paymentStatus: "paid" }`.
7. **Order Owner Spoofing**: User `uid_a` creating `/orders/ord_2` with `{ ownerUid: "uid_b" }`.
8. **Blanket Order Scraping**: Non-admin user calling `list` on `/orders` without `where('ownerUid', '==', uid)`.
9. **Cross-User PII Read**: User `uid_a` reading `/users/uid_b/private/info`.
10. **ID Poisoning Attack**: Writing document ID of 500 chars or containing spaces/slashes to `/products/{longId}`.
11. **Audit Log Tampering**: Admin attempting `delete` or `update` on `/audit_logs/log_1`.
12. **Webhook Event Forgery**: Customer attempting `create` on `/payment_webhook_events/evt_fake`.

## 3. Master Source of Truth Relationships
- `/orders/{orderId}` is the parent source of truth for `/orders/{orderId}/items/{itemId}`. Access uses `get(/databases/$(database)/documents/orders/$(orderId))`.
- `/products/{productId}` is the parent for `/images` and `/variants`.
- `/admins/{uid}` and verified email `tiarjira@gmail.com` are the RBAC root of trust for administrative operations.
