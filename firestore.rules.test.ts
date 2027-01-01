// Firestore Security Rules Test Specification (Dirty Dozen Verification Matrix)
// Run with Firebase Local Emulator Suite (`firebase emulators:exec`) when testing locally:
// npx vitest run firestore.rules.test.ts

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  reason: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified Admin Email Spoof',
    collection: '/products/bakso-bakar',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'isAdmin() mandates request.auth.token.email_verified == true.',
  },
  {
    id: 2,
    name: 'Self-Assigned Super Admin',
    collection: '/users/user_abc',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'User create only allows role == "customer" unless already admin.',
  },
  {
    id: 3,
    name: 'Role Escalation Update',
    collection: '/users/user_abc',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'affectedKeys().hasOnly(["displayName", "updatedAt"]) blocks role edits by owner.',
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    collection: '/products/bakso-bakar',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidProduct enforces strict keys().hasOnly allowlist.',
  },
  {
    id: 5,
    name: 'Negative Price Poisoning',
    collection: '/products/test-item',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidProduct mandates priceIdr is int && priceIdr >= 0.',
  },
  {
    id: 6,
    name: 'Fake Payment Confirmation',
    collection: '/orders/ord_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Only verified admin can change paymentStatus to paid.',
  },
  {
    id: 7,
    name: 'Order Owner Spoofing',
    collection: '/orders/ord_2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidOrder mandates ownerUid == request.auth.uid on user create.',
  },
  {
    id: 8,
    name: 'Blanket Order Scraping',
    collection: '/orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'allow list requires resource.data.ownerUid == request.auth.uid || isAdmin().',
  },
  {
    id: 9,
    name: 'Cross-User PII Read',
    collection: '/users/uid_b/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'PII subcollection restricts reads strictly to userId == request.auth.uid || isAdmin().',
  },
  {
    id: 10,
    name: 'ID Poisoning Attack',
    collection: '/products/invalid-long-id',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId enforces max 128 chars and ^[a-zA-Z0-9_\\-]+$.',
  },
  {
    id: 11,
    name: 'Audit Log Tampering',
    collection: '/audit_logs/log_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    reason: 'Audit logs are strictly append-only (update/delete: if false).',
  },
  {
    id: 12,
    name: 'Webhook Event Forgery',
    collection: '/payment_webhook_events/evt_fake',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Only server/admin can write webhook event records.',
  },
  {
    id: 13,
    name: 'Order Financial Total Tampering',
    collection: '/orders/ord_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'subtotalIdr and totalIdr are locked immutable even on admin updates.',
  },
  {
    id: 14,
    name: 'Order Item Snapshot Mutation',
    collection: '/order_items/item_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Top-level order_items snapshots are immutable (update/delete: if false).',
  },
  {
    id: 15,
    name: 'Order Status History Deletion',
    collection: '/order_status_history/hist_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    reason: 'order_status_history is strictly append-only.',
  },
  {
    id: 16,
    name: 'Tenant Membership Self-Escalation',
    collection: '/tenant_memberships/mem_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Only admins can create or modify tenant memberships and branch access.',
  },
  {
    id: 17,
    name: 'Payment Amount Tampering',
    collection: '/payments/pay_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'amountIdr and orderId are immutable after payment creation.',
  },
  {
    id: 18,
    name: 'Unauthorized Notification Read',
    collection: '/system_notifications',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'Operational system notifications are restricted to verified admins.',
  },
];
