# WDS_02_SYSTEM_ARCHITECTURE — V3.0 Implementation Summary

## Implemented Architecture Layers
- **Multi-Tenant Core**: `lib/tenant-data.ts` defines tenant `wds-tenant` (`Warung Daeng`), subscription tier, and feature flags (`multiBranch`, `smartPosReady`, `qrSelfOrderReady`, `whiteLabelReady`).
- **Multi-Branch Outlets**: `Branch Soppeng (Main Outlet)` active at `Cikke'e, Jl. Salotungo, Soppeng`, plus planned expansion outlets (`Branch 2 Watansoppeng`, `Branch 3 Lalabata`) editable in `/admin`.
- **Shared Catalog + Branch-Specific Inventory**: Products live once under `/products`; stock counts live per branch in `/branch_inventory/{branch_id}__{product_id}` with immutable `/inventory_movements` ledger entries.
- **Versioned Domain API (`/api/v1/*`)**:
  - `GET /api/v1/tenants` — Active tenant metadata & feature flags (admin-verified for privileged details).
  - `GET/POST/PATCH /api/v1/branches` — Public active branch directory + admin branch CRUD.
  - `GET/POST /api/v1/inventory` — Branch-scoped stock query + atomic `stock_in`, `stock_out`, `adjustment`, `reservation`, `release`, `sale_deduction`, `return` operations.
  - `GET/POST /api/v1/orders` — Tenant/branch scoped order listing (admin) and creation with automatic stock reservation.
  - `GET /api/v1/reports` — Verified paid sales and branch-level revenue breakdown (admin).
- **Zero-Trust Security**: Browser-supplied `tenant_id` and `branch_id` are never trusted blindly — server endpoints enforce `verifyTenantAccess` and validate branch membership & active status before mutation.
- **Role Hierarchy**: Platform roles (`platform_super_admin`, `platform_support`) + Tenant/Branch roles (`business_owner`, `tenant_admin`, `branch_manager`, `cashier`, `inventory_staff`, `order_staff`, `finance_staff`, `customer`).
