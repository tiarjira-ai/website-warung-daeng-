/**
 * WDS_03_DATABASE_SCHEMA.md — Canonical Version 3.0 FINAL TypeScript contracts
 * Database: Firebase Cloud Firestore (Multi-Tenant / Multi-Branch)
 *
 * Financial invariant: All monetary fields are integer Rupiah (IDR).
 */

export interface FirestoreTimestampLike {
  seconds: number;
  nanoseconds: number;
}

export interface PlatformUser {
  user_id: string;
  email: string;
  display_name: string;
  role: 'platform_super_admin' | 'platform_support';
  status: 'active' | 'suspended';
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface Tenant {
  tenant_id: string;
  business_name: string;
  slug: string;
  business_category: string;
  email: string;
  phone: string;
  address: {
    street: string;
    village?: string;
    district?: string;
    city: string;
    province: string;
    country: string;
  };
  logo_url?: string;
  status: 'active' | 'suspended' | 'inactive';
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface TenantMembership {
  membership_id: string;
  tenant_id: string;
  user_id: string;
  role_id: string;
  branch_access: string[];
  status: 'active' | 'invited' | 'suspended';
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface TenantSubscription {
  subscription_id: string;
  tenant_id: string;
  plan_code: 'starter' | 'growth' | 'enterprise';
  status: 'active' | 'past_due' | 'cancelled';
  billing_cycle: 'monthly' | 'annual';
  amount_idr: number;
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface Branch {
  branch_id: string;
  tenant_id: string;
  branch_code: string;
  branch_name: string;
  address: {
    street: string;
    city: string;
    province: string;
    country: string;
  };
  phone?: string;
  operating_hours?: Record<string, unknown>;
  status: 'active' | 'inactive';
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface Product {
  product_id: string;
  tenant_id: string;
  name: string;
  slug: string;
  description: string;
  category_id: string;
  images: string[];
  price: number; // integer Rupiah
  unit: string;
  is_active: boolean;
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface BranchInventory {
  inventory_id: string;
  tenant_id: string;
  branch_id: string;
  product_id: string;
  stock_quantity: number;
  reserved_quantity: number;
  low_stock_threshold: number;
  updated_at: FirestoreTimestampLike | string;
}

export interface InventoryMovement {
  movement_id: string;
  tenant_id: string;
  branch_id: string;
  product_id: string;
  movement_type:
    | 'stock_in'
    | 'stock_out'
    | 'sale'
    | 'reservation'
    | 'release'
    | 'adjustment'
    | 'return';
  quantity: number;
  reference_id?: string;
  notes?: string;
  created_at: FirestoreTimestampLike | string;
  created_by: string;
}

export interface Customer {
  customer_id: string;
  tenant_id: string;
  full_name: string;
  phone: string;
  email?: string;
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface CustomerAddress {
  address_id: string;
  tenant_id: string;
  customer_id: string;
  label: string;
  street: string;
  district?: string;
  city: string;
  province: string;
  country: string;
  is_default: boolean;
  updated_at: FirestoreTimestampLike | string;
}

export interface Order {
  order_id: string;
  tenant_id: string;
  branch_id: string;
  customer_id?: string;
  order_number: string;
  order_source: 'website' | 'pos' | 'qr_self_order';
  fulfillment_type: 'pickup' | 'delivery';
  subtotal: number;
  discount_amount: number;
  shipping_fee: number;
  total_amount: number;
  order_status:
    | 'pending'
    | 'confirmed'
    | 'processing'
    | 'ready'
    | 'shipped'
    | 'completed'
    | 'cancelled';
  payment_status: 'unpaid' | 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface OrderItem {
  order_item_id: string;
  tenant_id: string;
  order_id: string;
  product_id: string;
  product_name_snapshot: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
  created_at: FirestoreTimestampLike | string;
}

export interface OrderStatusHistory {
  history_id: string;
  tenant_id: string;
  order_id: string;
  order_status: Order['order_status'];
  payment_status: Order['payment_status'];
  actor_id: string;
  reason?: string;
  created_at: FirestoreTimestampLike | string;
}

export interface PaymentProviderConfig {
  provider_id: string;
  tenant_id: string;
  provider: 'midtrans' | 'xendit' | 'paylabs' | 'doku' | 'duitku';
  display_name: string;
  environment: 'sandbox' | 'production';
  enabled: boolean;
  priority: number;
  credential_secret_reference: string;
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface PaymentMethod {
  method_id: string;
  tenant_id: string;
  provider_id: string;
  method_code: string;
  display_name: string;
  category:
    | 'qris'
    | 'virtual_account'
    | 'ewallet'
    | 'bank_transfer'
    | 'card'
    | 'retail'
    | 'manual';
  enabled: boolean;
  sort_order: number;
}

export interface PaymentAttempt {
  attempt_id: string;
  tenant_id: string;
  order_id: string;
  provider_id: string;
  provider_transaction_id?: string;
  payment_method: string;
  amount: number;
  currency: 'IDR';
  status:
    | 'created'
    | 'pending'
    | 'processing'
    | 'paid'
    | 'failed'
    | 'expired'
    | 'cancelled';
  checkout_url?: string;
  expires_at?: FirestoreTimestampLike | string;
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface Payment {
  payment_id: string;
  tenant_id: string;
  order_id: string;
  attempt_id: string;
  provider_id: string;
  amount: number;
  currency: 'IDR';
  status: string;
  paid_at?: FirestoreTimestampLike | string;
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface PaymentWebhookEvent {
  event_id: string;
  tenant_id: string;
  provider_id: string;
  provider_event_id?: string;
  provider_transaction_id?: string;
  event_type: string;
  processing_status:
    | 'received'
    | 'verified'
    | 'processed'
    | 'duplicate'
    | 'rejected'
    | 'failed';
  received_at: FirestoreTimestampLike | string;
  processed_at?: FirestoreTimestampLike | string;
}

export interface Refund {
  refund_id: string;
  tenant_id: string;
  order_id: string;
  payment_id: string;
  amount: number;
  reason: string;
  status: 'requested' | 'processing' | 'succeeded' | 'failed';
  provider_refund_id?: string;
  created_at: FirestoreTimestampLike | string;
  updated_at: FirestoreTimestampLike | string;
}

export interface AuditLog {
  log_id: string;
  tenant_id: string;
  actor_id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  branch_id?: string;
  timestamp: FirestoreTimestampLike | string;
  result: 'success' | 'denied' | 'failed';
  metadata?: Record<string, string | number | boolean>;
}

export interface SystemNotification {
  notification_id: string;
  tenant_id: string;
  branch_id?: string;
  channel: 'admin' | 'operations' | 'finance';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  read: boolean;
  created_at: FirestoreTimestampLike | string;
}

export function computeAvailableStock(inv: Pick<BranchInventory, 'stock_quantity' | 'reserved_quantity'>): number {
  return Math.max(0, Math.round(inv.stock_quantity) - Math.round(inv.reserved_quantity));
}

export function assertIntegerRupiah(value: number, fieldName: string): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative integer Rupiah amount.`);
  }
  return value;
}

export const WDS_V3_COLLECTIONS = [
  { group: 'Platform & Tenancy', name: 'platform_users', scope: 'Platform', writePolicy: 'Admin only' },
  { group: 'Platform & Tenancy', name: 'tenants', scope: 'Tenant', writePolicy: 'Admin only (no delete)' },
  { group: 'Platform & Tenancy', name: 'tenant_memberships', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'Platform & Tenancy', name: 'tenant_subscriptions', scope: 'Tenant', writePolicy: 'Admin only (no delete)' },
  { group: 'Platform & Tenancy', name: 'branches', scope: 'Branch', writePolicy: 'Admin only' },
  { group: 'Platform & Tenancy', name: 'roles', scope: 'Platform/Tenant', writePolicy: 'Admin only' },
  { group: 'Platform & Tenancy', name: 'permissions', scope: 'Platform/Tenant', writePolicy: 'Admin only' },
  { group: 'Catalog & Inventory', name: 'products', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'Catalog & Inventory', name: 'categories', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'Catalog & Inventory', name: 'product_variants', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'Catalog & Inventory', name: 'branch_inventory', scope: 'Branch', writePolicy: 'Admin / Transaction' },
  { group: 'Catalog & Inventory', name: 'inventory_movements', scope: 'Branch', writePolicy: 'Append-only' },
  { group: 'Customers & Orders', name: 'customers', scope: 'Tenant', writePolicy: 'Admin / Server' },
  { group: 'Customers & Orders', name: 'customer_addresses', scope: 'Tenant', writePolicy: 'Owner / Admin' },
  { group: 'Customers & Orders', name: 'orders', scope: 'Branch', writePolicy: 'Totals immutable' },
  { group: 'Customers & Orders', name: 'order_items', scope: 'Tenant', writePolicy: 'Immutable snapshot' },
  { group: 'Customers & Orders', name: 'order_status_history', scope: 'Tenant', writePolicy: 'Append-only' },
  { group: 'Payments & Refunds', name: 'payment_providers', scope: 'Tenant', writePolicy: 'Admin (no secrets)' },
  { group: 'Payments & Refunds', name: 'payment_methods', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'Payments & Refunds', name: 'payment_attempts', scope: 'Tenant', writePolicy: 'Server/Admin (no delete)' },
  { group: 'Payments & Refunds', name: 'payments', scope: 'Tenant', writePolicy: 'Server/Admin (no delete)' },
  { group: 'Payments & Refunds', name: 'payment_webhook_events', scope: 'Tenant', writePolicy: 'Append-only' },
  { group: 'Payments & Refunds', name: 'refunds', scope: 'Tenant', writePolicy: 'Server/Admin (no delete)' },
  { group: 'Shipping & Growth', name: 'shipping_methods', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'Shipping & Growth', name: 'shipping_zones', scope: 'Branch/Tenant', writePolicy: 'Admin only' },
  { group: 'Shipping & Growth', name: 'promotions', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'Shipping & Growth', name: 'discounts', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'CMS & Governance', name: 'website_contents', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'CMS & Governance', name: 'legal_pages', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'CMS & Governance', name: 'business_settings', scope: 'Tenant', writePolicy: 'Admin only' },
  { group: 'CMS & Governance', name: 'audit_logs', scope: 'Tenant', writePolicy: 'Append-only' },
  { group: 'CMS & Governance', name: 'system_notifications', scope: 'Tenant', writePolicy: 'Admin only (no delete)' },
] as const;
