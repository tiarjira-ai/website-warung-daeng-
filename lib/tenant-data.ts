import { INITIAL_PRODUCTS } from './catalog-data';
import type {
  BranchInventoryRecord,
  BranchRecord,
  TenantConfig,
} from './types';

export const DEFAULT_TENANT_ID = 'wds-tenant';
export const DEFAULT_BRANCH_ID = 'branch-soppeng';

export const INITIAL_TENANT: TenantConfig = {
  id: DEFAULT_TENANT_ID,
  tenant_id: DEFAULT_TENANT_ID,
  name: 'Warung Daeng',
  slug: 'warung-daeng',
  status: 'active',
  subscriptionPlan: 'enterprise',
  ownerEmail: 'tiarjira@gmail.com',
  primaryCurrency: 'IDR',
  features: {
    multiBranch: true,
    smartPosReady: true,
    qrSelfOrderReady: true,
    whiteLabelReady: true,
  },
  createdAt: '2026-12-31T00:00:00.000Z',
  updatedAt: '2026-12-31T00:00:00.000Z',
};

export const INITIAL_BRANCHES: BranchRecord[] = [
  {
    id: DEFAULT_BRANCH_ID,
    tenant_id: DEFAULT_TENANT_ID,
    branch_id: DEFAULT_BRANCH_ID,
    code: 'WDS-SPG-01',
    name: 'Branch Soppeng (Main Outlet)',
    address: "Cikke'e, Jl. Salotungo, Soppeng, Sulawesi Selatan",
    phone: '085342016403',
    openHours: 'Setiap Hari · 10:00 – 22:00 WITA',
    status: 'active',
    isPrimary: true,
    acceptsOnlineOrders: true,
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    id: 'branch-watansoppeng-2',
    tenant_id: DEFAULT_TENANT_ID,
    branch_id: 'branch-watansoppeng-2',
    code: 'WDS-SPG-02',
    name: 'Branch 2 (Watansoppeng Expansion)',
    address: 'Watansoppeng, Soppeng, Sulawesi Selatan (Planned)',
    phone: '085342016403',
    openHours: 'Planned Opening',
    status: 'planned',
    isPrimary: false,
    acceptsOnlineOrders: false,
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
  {
    id: 'branch-lalabata-3',
    tenant_id: DEFAULT_TENANT_ID,
    branch_id: 'branch-lalabata-3',
    code: 'WDS-SPG-03',
    name: 'Branch 3 (Lalabata Expansion)',
    address: 'Lalabata, Soppeng, Sulawesi Selatan (Planned)',
    phone: '085342016403',
    openHours: 'Planned Opening',
    status: 'planned',
    isPrimary: false,
    acceptsOnlineOrders: false,
    updatedAt: '2026-12-31T00:00:00.000Z',
  },
];

export function buildInitialBranchInventory(): BranchInventoryRecord[] {
  const rows: BranchInventoryRecord[] = [];
  for (const branch of INITIAL_BRANCHES) {
    const multiplier = branch.isPrimary ? 1 : 0;
    for (const p of INITIAL_PRODUCTS) {
      rows.push({
        id: `${branch.branch_id}__${p.id}`,
        tenant_id: DEFAULT_TENANT_ID,
        branch_id: branch.branch_id,
        product_id: p.id,
        productName: p.name,
        stock_on_hand: p.stock * multiplier,
        reserved: 0,
        low_stock_threshold: p.isFrozen ? 6 : 10,
        updatedAt: '2026-12-31T00:00:00.000Z',
      });
    }
  }
  return rows;
}

export const V3_ROLE_MATRIX = [
  { scope: 'Platform', role: 'platform_super_admin', label: 'Platform Super Admin', access: 'Manage all tenants, subscriptions, platform security & audit logs' },
  { scope: 'Platform', role: 'platform_support', label: 'Platform Support', access: 'Read-only tenant diagnostics & support escalations (no secrets)' },
  { scope: 'Tenant', role: 'business_owner', label: 'Business Owner', access: 'Full tenant control, branches, payment configs, reports & RBAC' },
  { scope: 'Tenant', role: 'tenant_admin', label: 'Tenant Admin', access: 'Catalog, branches, staff, promotions, orders & settings' },
  { scope: 'Branch', role: 'branch_manager', label: 'Branch Manager', access: 'Assigned branch inventory, orders, fulfillment & local reports' },
  { scope: 'Branch', role: 'cashier', label: 'Cashier', access: 'Order checkout, payment verification & future Smart POS sales' },
  { scope: 'Branch', role: 'inventory_staff', label: 'Inventory Staff', access: 'Stock in, stock out, adjustments & return reconciliation' },
  { scope: 'Branch', role: 'order_staff', label: 'Order Staff', access: 'Order preparation, pickup readiness & local delivery handoff' },
  { scope: 'Tenant', role: 'finance_staff', label: 'Finance Staff', access: 'Verified payment ledger, refunds & revenue reconciliation reports' },
  { scope: 'Customer', role: 'customer', label: 'Customer', access: 'Browse catalog, checkout, track own orders & private profile' },
] as const;
