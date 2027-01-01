export type PaymentProviderId =
  | 'midtrans'
  | 'xendit'
  | 'paylabs'
  | 'doku'
  | 'duitku'
  | 'manual';

export type PaymentMethodGroup =
  | 'QRIS'
  | 'Virtual Account'
  | 'E-Wallet'
  | 'Bank Transfer'
  | 'Card Payment'
  | 'Retail Payment'
  | 'Manual Transfer';

export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'cancelled'
  | 'partially_refunded'
  | 'refunded';

export type FulfillmentStatus =
  | 'awaiting_payment'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled';

export type OrderSource = 'website' | 'pos' | 'qr_self_order';

export type OrderMethod = 'pickup' | 'delivery';

export type PlatformRole = 'platform_super_admin' | 'platform_support';

export type TenantRole =
  | 'business_owner'
  | 'tenant_admin'
  | 'branch_manager'
  | 'cashier'
  | 'inventory_staff'
  | 'order_staff'
  | 'finance_staff'
  | 'customer';

// Keep backwards-compatible union including V2 aliases
export type UserRole =
  | PlatformRole
  | TenantRole
  | 'super_admin'
  | 'admin'
  | 'staff';

export type RefundStatus =
  | 'requested'
  | 'approved'
  | 'processing'
  | 'refunded'
  | 'rejected';

export type InventoryOperationType =
  | 'stock_in'
  | 'stock_out'
  | 'adjustment'
  | 'reservation'
  | 'release'
  | 'sale_deduction'
  | 'return';

export interface TenantConfig {
  id: string;
  tenant_id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  subscriptionPlan: 'starter' | 'growth' | 'enterprise';
  ownerEmail: string;
  primaryCurrency: 'IDR';
  features: {
    multiBranch: boolean;
    smartPosReady: boolean;
    qrSelfOrderReady: boolean;
    whiteLabelReady: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface BranchRecord {
  id: string;
  tenant_id: string;
  branch_id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  openHours: string;
  status: 'active' | 'planned' | 'inactive';
  isPrimary: boolean;
  acceptsOnlineOrders: boolean;
  updatedAt: string;
}

export interface BranchInventoryRecord {
  id: string; // `${branch_id}__${product_id}`
  tenant_id: string;
  branch_id: string;
  product_id: string;
  productName: string;
  stock_on_hand: number;
  reserved: number;
  low_stock_threshold: number;
  updatedAt: string;
}

export interface InventoryMovementRecord {
  id: string;
  tenant_id: string;
  branch_id: string;
  product_id: string;
  productName: string;
  operation: InventoryOperationType;
  quantityDelta: number;
  stockBefore: number;
  stockAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  referenceId?: string;
  note: string;
  actorEmail: string;
  createdAt: string;
}

export interface BusinessProfile {
  tenant_id?: string;
  name: string;
  tagline: string;
  category: string;
  address: string;
  whatsapp: string;
  email: string;
  openHours: string;
  bankAccountSummary: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  tenant_id?: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  active: boolean;
}

export interface ProductVariant {
  id: string;
  label: string;
  priceDeltaIdr: number;
  stock: number;
}

export interface Product {
  id: string;
  tenant_id?: string;
  slug: string;
  name: string;
  categoryId: string;
  description: string;
  priceIdr: number;
  stock: number;
  unit: string;
  imageUrl: string;
  featured: boolean;
  active: boolean;
  isFrozen: boolean;
  variants?: ProductVariant[];
}

export interface ShippingZone {
  id: string;
  tenant_id?: string;
  branch_id?: string;
  code: string;
  name: string;
  feeIdr: number;
  estimatedTime: string;
  active: boolean;
}

export interface DiscountRule {
  id: string;
  tenant_id?: string;
  code: string;
  title: string;
  discountType: 'fixed' | 'percent';
  value: number;
  minOrderIdr: number;
  active: boolean;
}

export interface LegalPage {
  slug: string;
  title: string;
  body: string;
  updatedAt: string;
}

export interface PaymentProviderConfig {
  providerId: PaymentProviderId;
  displayName: string;
  priorityTier: 1 | 2 | 3;
  enabled: boolean;
  isDefault: boolean;
  priority: number;
  environment: 'sandbox' | 'production';
  merchantCodeMasked: string;
  webhookPath: string;
  supportedGroups: PaymentMethodGroup[];
  integrationState: 'not_configured' | 'env_detected' | 'sandbox_ready' | 'manual_active';
  envVarNames: string[];
  notes: string;
}

export interface PaymentMethodOption {
  id: string;
  code: string;
  label: string;
  group: PaymentMethodGroup;
  providerId: PaymentProviderId;
  feeIdr: number;
  active: boolean;
  instructions: string;
}

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  variantLabel: string;
  unitPriceIdr: number;
  quantity: number;
  imageUrl: string;
  isFrozen: boolean;
}

export interface OrderItem {
  productId: string;
  productName: string;
  variantLabel: string;
  unitPriceIdr: number;
  quantity: number;
  lineTotalIdr: number;
}

export interface OrderRecord {
  id: string;
  tenant_id: string;
  branch_id: string;
  branchName?: string;
  orderCode: string;
  ownerUid?: string;
  source: OrderSource;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerAddress: string;
  orderMethod: OrderMethod;
  shippingZoneId?: string;
  shippingZoneName?: string;
  subtotalIdr: number;
  shippingIdr: number;
  discountIdr: number;
  feeIdr: number;
  totalIdr: number;
  discountCode?: string;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  paymentProvider: PaymentProviderId;
  paymentMethod: string;
  paymentMethodLabel: string;
  activeAttemptId: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAttemptRecord {
  attemptId: string;
  tenant_id?: string;
  branch_id?: string;
  orderId: string;
  orderCode: string;
  provider: PaymentProviderId;
  providerTxnId: string;
  paymentMethod: string;
  paymentMethodLabel: string;
  amountIdr: number;
  status: PaymentStatus;
  mode: 'live_api' | 'sandbox_simulation' | 'manual_transfer';
  paymentInstructions: {
    title: string;
    referenceCode: string;
    steps: string[];
    redirectUrl?: string;
    qrContent?: string;
    accountHint?: string;
    caveat: string;
  };
  expiresAt: string;
  createdAt: string;
  idempotencyKey: string;
}

export interface WebhookEventRecord {
  eventId: string;
  tenant_id?: string;
  provider: PaymentProviderId;
  orderId: string;
  externalEventId: string;
  verified: boolean;
  statusMapped: PaymentStatus;
  summary: string;
  createdAt: string;
}

export interface RefundRecord {
  refundId: string;
  tenant_id?: string;
  branch_id?: string;
  orderId: string;
  orderCode: string;
  provider: PaymentProviderId;
  amountIdr: number;
  reason: string;
  status: RefundStatus;
  isManual: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  tenant_id?: string;
  branch_id?: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface OrderStatusHistoryRecord {
  history_id: string;
  tenant_id: string;
  order_id: string;
  order_code: string;
  order_status: FulfillmentStatus;
  payment_status: PaymentStatus;
  actor_id: string;
  reason?: string;
  created_at: string;
}

export interface TenantMembershipRecord {
  membership_id: string;
  tenant_id: string;
  user_id: string;
  email: string;
  role_id: UserRole;
  branch_access: string[];
  status: 'active' | 'invited' | 'suspended';
  updatedAt: string;
}

export interface SystemNotificationRecord {
  notification_id: string;
  tenant_id: string;
  branch_id?: string;
  channel: 'admin' | 'operations' | 'finance';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  read: boolean;
  created_at: string;
}
