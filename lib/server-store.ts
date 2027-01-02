import crypto from 'node:crypto';
import {
  INITIAL_DISCOUNTS,
  INITIAL_PAYMENT_METHODS,
  INITIAL_PRODUCTS,
  INITIAL_SHIPPING_ZONES,
} from './catalog-data';
import {
  buildInitialBranchInventory,
  DEFAULT_BRANCH_ID,
  DEFAULT_TENANT_ID,
  INITIAL_BRANCHES,
  INITIAL_TENANT,
} from './tenant-data';
import type {
  AuditLogRecord,
  BranchInventoryRecord,
  BranchRecord,
  FulfillmentStatus,
  InventoryMovementRecord,
  InventoryOperationType,
  OrderItem,
  OrderMethod,
  OrderRecord,
  OrderStatusHistoryRecord,
  PaymentAttemptRecord,
  PaymentProviderId,
  PaymentStatus,
  RefundRecord,
  SystemNotificationRecord,
  TenantConfig,
  TenantMembershipRecord,
  WebhookEventRecord,
} from './types';

export interface CalculateOrderInput {
  items: { productId: string; variantLabel?: string; quantity: number }[];
  orderMethod: OrderMethod;
  branchId?: string;
  shippingZoneId?: string;
  discountCode?: string;
  paymentMethodCode?: string;
}

export interface CalculatedOrderSummary {
  tenant_id: string;
  branch_id: string;
  branchName: string;
  items: OrderItem[];
  itemCount: number;
  subtotalIdr: number;
  shippingIdr: number;
  shippingZoneName?: string;
  discountIdr: number;
  appliedDiscountCode?: string;
  feeIdr: number;
  totalIdr: number;
  paymentProvider: PaymentProviderId;
  paymentMethodCode: string;
  paymentMethodLabel: string;
}

interface RuntimeLedger {
  tenants: Map<string, TenantConfig>;
  branches: Map<string, BranchRecord>;
  branchInventory: Map<string, BranchInventoryRecord>;
  inventoryMovements: InventoryMovementRecord[];
  orders: Map<string, OrderRecord>;
  orderStatusHistory: OrderStatusHistoryRecord[];
  memberships: TenantMembershipRecord[];
  notifications: SystemNotificationRecord[];
  attempts: Map<string, PaymentAttemptRecord>;
  idempotency: Map<string, string>;
  webhooks: Map<string, WebhookEventRecord>;
  refunds: Map<string, RefundRecord>;
  auditLogs: AuditLogRecord[];
}

const DEFAULT_MEMBERSHIPS: TenantMembershipRecord[] = [
  {
    membership_id: 'mem-owner-wds',
    tenant_id: DEFAULT_TENANT_ID,
    user_id: 'owner-tiarjira',
    email: 'tiarjira@gmail.com',
    role_id: 'business_owner',
    branch_access: ['*'],
    status: 'active',
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
];

const globalRef = globalThis as unknown as { __wdsRuntimeLedgerV3?: RuntimeLedger };
if (!globalRef.__wdsRuntimeLedgerV3) {
  const branches = new Map<string, BranchRecord>();
  INITIAL_BRANCHES.forEach((b) => branches.set(b.branch_id, { ...b }));

  const branchInventory = new Map<string, BranchInventoryRecord>();
  buildInitialBranchInventory().forEach((inv) => branchInventory.set(inv.id, { ...inv }));

  const tenants = new Map<string, TenantConfig>();
  tenants.set(INITIAL_TENANT.tenant_id, { ...INITIAL_TENANT });

  globalRef.__wdsRuntimeLedgerV3 = {
    tenants,
    branches,
    branchInventory,
    inventoryMovements: [],
    orders: new Map(),
    orderStatusHistory: [],
    memberships: [...DEFAULT_MEMBERSHIPS],
    notifications: [],
    attempts: new Map(),
    idempotency: new Map(),
    webhooks: new Map(),
    refunds: new Map(),
    auditLogs: [],
  };
} else {
  // Guard warm global instances upgraded from earlier builds
  if (!globalRef.__wdsRuntimeLedgerV3.orderStatusHistory) {
    globalRef.__wdsRuntimeLedgerV3.orderStatusHistory = [];
  }
  if (!globalRef.__wdsRuntimeLedgerV3.memberships) {
    globalRef.__wdsRuntimeLedgerV3.memberships = [...DEFAULT_MEMBERSHIPS];
  }
  if (!globalRef.__wdsRuntimeLedgerV3.notifications) {
    globalRef.__wdsRuntimeLedgerV3.notifications = [];
  }
}

export const runtimeLedger: RuntimeLedger = globalRef.__wdsRuntimeLedgerV3;

export function resolveAuthorizedBranch(branchId?: string): BranchRecord {
  const targetId = (branchId || DEFAULT_BRANCH_ID).trim();
  const branch = runtimeLedger.branches.get(targetId);
  if (!branch || branch.tenant_id !== DEFAULT_TENANT_ID) {
    throw new Error('Selected fulfillment branch was not found.');
  }
  if (branch.status !== 'active' || !branch.acceptsOnlineOrders) {
    throw new Error(`Branch "${branch.name}" is not currently accepting online orders.`);
  }
  return branch;
}

export function performBranchInventoryOperation(input: {
  tenant_id: string;
  branch_id: string;
  product_id: string;
  operation: InventoryOperationType;
  quantity: number;
  note: string;
  actorEmail: string;
  referenceId?: string;
}): { record: BranchInventoryRecord; movement: InventoryMovementRecord } {
  const qty = Math.round(Number(input.quantity));
  if (!Number.isFinite(qty) || qty < 0 || qty > 100000) {
    throw new Error('Inventory quantity must be between 0 and 100000.');
  }

  const branch = runtimeLedger.branches.get(input.branch_id);
  if (!branch || branch.tenant_id !== input.tenant_id) {
    throw new Error('Unauthorized or unknown branch for tenant.');
  }

  const invKey = `${input.branch_id}__${input.product_id}`;
  let record = runtimeLedger.branchInventory.get(invKey);
  if (!record) {
    const product = INITIAL_PRODUCTS.find((p) => p.id === input.product_id);
    if (!product) throw new Error(`Product ${input.product_id} not found.`);
    record = {
      id: invKey,
      tenant_id: input.tenant_id,
      branch_id: input.branch_id,
      product_id: product.id,
      productName: product.name,
      stock_on_hand: 0,
      reserved: 0,
      low_stock_threshold: product.isFrozen ? 6 : 10,
      updatedAt: new Date().toISOString(),
    };
  }

  const stockBefore = record.stock_on_hand;
  const reservedBefore = record.reserved;
  let stockAfter = stockBefore;
  let reservedAfter = reservedBefore;
  let delta = qty;

  switch (input.operation) {
    case 'stock_in':
    case 'return':
      stockAfter = stockBefore + qty;
      delta = qty;
      break;
    case 'stock_out':
      if (stockBefore - reservedBefore < qty) {
        throw new Error(`Insufficient available stock for ${record.productName}.`);
      }
      stockAfter = stockBefore - qty;
      delta = -qty;
      break;
    case 'adjustment':
      stockAfter = qty;
      delta = qty - stockBefore;
      break;
    case 'reservation':
      if (stockBefore - reservedBefore < qty) {
        throw new Error(`Insufficient stock for ${record.productName} at ${branch.name}.`);
      }
      reservedAfter = reservedBefore + qty;
      delta = -qty;
      break;
    case 'release':
      reservedAfter = Math.max(0, reservedBefore - qty);
      delta = qty;
      break;
    case 'sale_deduction':
      reservedAfter = Math.max(0, reservedBefore - qty);
      stockAfter = Math.max(0, stockBefore - qty);
      delta = -qty;
      break;
  }

  const now = new Date().toISOString();
  record = {
    ...record,
    stock_on_hand: stockAfter,
    reserved: reservedAfter,
    updatedAt: now,
  };
  runtimeLedger.branchInventory.set(invKey, record);

  const movement: InventoryMovementRecord = {
    id: generateId('mov'),
    tenant_id: input.tenant_id,
    branch_id: input.branch_id,
    product_id: input.product_id,
    productName: record.productName,
    operation: input.operation,
    quantityDelta: delta,
    stockBefore,
    stockAfter,
    reservedBefore,
    reservedAfter,
    referenceId: input.referenceId,
    note: input.note.slice(0, 300),
    actorEmail: input.actorEmail,
    createdAt: now,
  };
  runtimeLedger.inventoryMovements.unshift(movement);
  if (runtimeLedger.inventoryMovements.length > 300) {
    runtimeLedger.inventoryMovements.length = 300;
  }

  return { record, movement };
}

export function calculateAuthoritativeOrder(
  input: CalculateOrderInput
): CalculatedOrderSummary {
  if (!input.items || input.items.length === 0) {
    throw new Error('Cart is empty.');
  }

  const branch = resolveAuthorizedBranch(input.branchId);
  const normalizedItems: OrderItem[] = [];
  let subtotalIdr = 0;
  let itemCount = 0;

  for (const line of input.items) {
    const qty = Math.floor(Number(line.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > 500) {
      throw new Error(`Invalid quantity for product ${line.productId}.`);
    }

    const product = INITIAL_PRODUCTS.find((p) => p.id === line.productId && p.active);
    if (!product) {
      throw new Error(`Product ${line.productId} is unavailable.`);
    }

    // Validate against branch-specific inventory when tracked
    const inv = runtimeLedger.branchInventory.get(`${branch.branch_id}__${product.id}`);
    const available = inv ? Math.max(0, inv.stock_on_hand - inv.reserved) : product.stock;
    if (available < qty) {
      throw new Error(`Insufficient stock for ${product.name} at ${branch.name} (${available} available).`);
    }

    let unitPriceIdr = product.priceIdr;
    let resolvedVariant = line.variantLabel || 'Original';
    if (product.variants && product.variants.length > 0 && line.variantLabel) {
      const matched = product.variants.find((v) => v.label === line.variantLabel);
      if (matched) {
        unitPriceIdr = product.priceIdr + matched.priceDeltaIdr;
        resolvedVariant = matched.label;
      }
    }

    const lineTotalIdr = Math.round(unitPriceIdr * qty);
    subtotalIdr += lineTotalIdr;
    itemCount += qty;

    normalizedItems.push({
      productId: product.id,
      productName: product.name,
      variantLabel: resolvedVariant,
      unitPriceIdr,
      quantity: qty,
      lineTotalIdr,
    });
  }

  let shippingIdr = 0;
  let shippingZoneName: string | undefined;
  if (input.orderMethod === 'delivery') {
    const zone = INITIAL_SHIPPING_ZONES.find(
      (z) => z.id === input.shippingZoneId && z.active
    );
    if (!zone) {
      throw new Error('Please select a valid Soppeng delivery zone.');
    }
    shippingIdr = zone.feeIdr;
    shippingZoneName = zone.name;
  }

  let discountIdr = 0;
  let appliedDiscountCode: string | undefined;
  if (input.discountCode && input.discountCode.trim()) {
    const code = input.discountCode.trim().toUpperCase();
    const rule = INITIAL_DISCOUNTS.find((d) => d.code === code && d.active);
    if (!rule) {
      throw new Error(`Promo code "${code}" is invalid or inactive.`);
    }
    if (subtotalIdr < rule.minOrderIdr) {
      throw new Error(
        `Promo "${code}" requires a minimum subtotal of Rp ${rule.minOrderIdr.toLocaleString('id-ID')}.`
      );
    }
    discountIdr =
      rule.discountType === 'percent'
        ? Math.round((subtotalIdr * rule.value) / 100)
        : Math.round(rule.value);
    discountIdr = Math.min(discountIdr, subtotalIdr);
    appliedDiscountCode = rule.code;
  }

  const pmCode = input.paymentMethodCode || 'manual_bank_transfer';
  const pm = INITIAL_PAYMENT_METHODS.find((m) => m.code === pmCode && m.active);
  if (!pm) {
    throw new Error('Selected payment method is unavailable.');
  }

  const feeIdr = pm.feeIdr;
  const totalIdr = Math.max(0, subtotalIdr + shippingIdr - discountIdr + feeIdr);

  return {
    tenant_id: branch.tenant_id,
    branch_id: branch.branch_id,
    branchName: branch.name,
    items: normalizedItems,
    itemCount,
    subtotalIdr,
    shippingIdr,
    shippingZoneName,
    discountIdr,
    appliedDiscountCode,
    feeIdr,
    totalIdr,
    paymentProvider: pm.providerId,
    paymentMethodCode: pm.code,
    paymentMethodLabel: pm.label,
  };
}

export function generateOrderCode(): string {
  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `WDS-${stamp}-${rand}`;
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function recordServerAudit(
  actorEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  branchId?: string
): void {
  runtimeLedger.auditLogs.unshift({
    id: generateId('aud'),
    tenant_id: DEFAULT_TENANT_ID,
    branch_id: branchId || DEFAULT_BRANCH_ID,
    actorUid: 'server',
    actorEmail,
    action,
    entityType,
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  });
  if (runtimeLedger.auditLogs.length > 250) {
    runtimeLedger.auditLogs.length = 250;
  }
}

export function recordOrderStatusHistory(input: {
  tenant_id: string;
  order_id: string;
  order_code: string;
  order_status: FulfillmentStatus;
  payment_status: PaymentStatus;
  actor_id: string;
  reason?: string;
}): void {
  runtimeLedger.orderStatusHistory.unshift({
    history_id: generateId('osh'),
    tenant_id: input.tenant_id,
    order_id: input.order_id,
    order_code: input.order_code,
    order_status: input.order_status,
    payment_status: input.payment_status,
    actor_id: input.actor_id,
    reason: input.reason?.slice(0, 300),
    created_at: new Date().toISOString(),
  });
  if (runtimeLedger.orderStatusHistory.length > 300) {
    runtimeLedger.orderStatusHistory.length = 300;
  }
}
