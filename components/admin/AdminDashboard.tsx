'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Building2,
  CreditCard,
  Database,
  Download,
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '@/components/FirebaseProvider';
import { useStore } from '@/components/StoreProvider';
import {
  formatIdr,
  INITIAL_CATEGORIES,
  INITIAL_DISCOUNTS,
  INITIAL_LEGAL_PAGES,
  INITIAL_PAYMENT_METHODS,
  INITIAL_PAYMENT_PROVIDERS,
  INITIAL_PRODUCTS,
  INITIAL_SHIPPING_ZONES,
} from '@/lib/catalog-data';
import { db } from '@/lib/firebase';
import { handleFirestoreError, OperationType } from '@/lib/firestore-errors';
import {
  buildInitialBranchInventory,
  DEFAULT_BRANCH_ID,
  DEFAULT_TENANT_ID,
  INITIAL_BRANCHES,
  INITIAL_TENANT,
  V3_ROLE_MATRIX,
} from '@/lib/tenant-data';
import { WDS_V3_COLLECTIONS } from '@/lib/schema-v3';
import type { TenantReconciliationReport } from '@/lib/payments/core/payment-reconciliation';
import type {
  AuditLogRecord,
  BranchInventoryRecord,
  BranchRecord,
  BusinessProfile,
  FulfillmentStatus,
  InventoryMovementRecord,
  InventoryOperationType,
  OrderRecord,
  OrderStatusHistoryRecord,
  PaymentAttemptRecord,
  PaymentProviderConfig,
  PaymentStatus,
  Product,
  RefundRecord,
  SystemNotificationRecord,
  TenantConfig,
  TenantMembershipRecord,
  WebhookEventRecord,
} from '@/lib/types';

type AdminTab =
  | 'overview'
  | 'branches'
  | 'catalog'
  | 'orders'
  | 'payments'
  | 'storefront'
  | 'system';

interface BranchReportRow {
  branch_id: string;
  name: string;
  status: string;
  orderCount: number;
  paidCount: number;
  netVerifiedSalesIdr: number;
}

export function AdminDashboard() {
  const { user, logOut } = useAuth();
  const {
    businessProfile,
    categories,
    products,
    shippingZones,
    discounts,
    paymentProviders,
    paymentMethods,
    legalPages,
    setLocalProducts,
    setLocalBranches,
    setLocalBusinessProfile,
    setLocalPaymentProviders,
    setLocalShippingZones,
    setLocalLegalPages,
    refreshCatalog,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [seeding, setSeeding] = useState(false);
  const [seedDone, setSeedDone] = useState(false);
  const [loadingRuntime, setLoadingRuntime] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [attempts, setAttempts] = useState<PaymentAttemptRecord[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEventRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // V3 Multi-Tenant, Branch & Inventory state
  const [tenant, setTenant] = useState<TenantConfig>(INITIAL_TENANT);
  const [branchesList, setBranchesList] = useState<BranchRecord[]>(INITIAL_BRANCHES);
  const [branchReports, setBranchReports] = useState<BranchReportRow[]>([]);
  const [selectedInvBranchId, setSelectedInvBranchId] = useState<string>(DEFAULT_BRANCH_ID);
  const [branchInventory, setBranchInventory] = useState<BranchInventoryRecord[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovementRecord[]>([]);
  const [orderStatusHistory, setOrderStatusHistory] = useState<OrderStatusHistoryRecord[]>([]);
  const [memberships, setMemberships] = useState<TenantMembershipRecord[]>([]);
  const [notifications, setNotifications] = useState<SystemNotificationRecord[]>([]);
  const [reconcileReport, setReconcileReport] = useState<TenantReconciliationReport | null>(null);

  // New Branch form state
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchCode, setNewBranchCode] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchPhone, setNewBranchPhone] = useState('085342016403');
  const [newBranchHours, setNewBranchHours] = useState('Setiap Hari · 10:00 – 22:00 WITA');

  // Branch Inventory operation form state
  const [invProductId, setInvProductId] = useState(INITIAL_PRODUCTS[0]?.id || '');
  const [invOp, setInvOp] = useState<InventoryOperationType>('stock_in');
  const [invQty, setInvQty] = useState('10');
  const [invNote, setInvNote] = useState('');

  // Catalog form state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('cat-grilled');
  const [newProdPrice, setNewProdPrice] = useState('15000');
  const [newProdStock, setNewProdStock] = useState('25');
  const [newProdUnit, setNewProdUnit] = useState('porsi');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdImage, setNewProdImage] = useState('/images/bakso_bakar_skewer.jpg');

  // Business profile draft
  const [profileDraft, setProfileDraft] = useState<BusinessProfile>(businessProfile);
  const [activeLegalSlug, setActiveLegalSlug] = useState('privacy-policy');
  const [legalDraftBody, setLegalDraftBody] = useState('');

  // Refund modal inline
  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const currentLegalPage = legalPages.find((p) => p.slug === activeLegalSlug);
  const effectiveLegalBody = legalDraftBody || currentLegalPage?.body || '';

  const loadBranchInventory = useCallback(
    async (branchId: string, tokenOverride?: string) => {
      if (!user) return;
      try {
        const token = tokenOverride || (await user.getIdToken());
        const res = await fetch(`/api/v1/inventory?branch_id=${encodeURIComponent(branchId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as {
            inventory: BranchInventoryRecord[];
            movements: InventoryMovementRecord[];
          };
          setBranchInventory(data.inventory || []);
          setInventoryMovements(data.movements || []);
        }
      } catch {
        // ignore transient network failure
      }
    },
    [user]
  );

  const loadRuntimeAndFirestore = useCallback(async () => {
    if (!user) return;
    setLoadingRuntime(true);
    try {
      const token = await user.getIdToken();
      const headers = { Authorization: `Bearer ${token}` };
      const [res, branchesRes, reportsRes, reconcileRes] = await Promise.all([
        fetch('/api/admin/overview', { headers }),
        fetch('/api/v1/branches?all=1', { headers }),
        fetch('/api/v1/reports', { headers }),
        fetch('/api/v1/payments/reconcile', { headers }),
      ]);

      if (res.ok) {
        const data = (await res.json()) as {
          orders: OrderRecord[];
          attempts: PaymentAttemptRecord[];
          webhooks: WebhookEventRecord[];
          refunds: RefundRecord[];
          auditLogs: AuditLogRecord[];
          providers: PaymentProviderConfig[];
          tenant?: TenantConfig;
          branches?: BranchRecord[];
          inventoryMovements?: InventoryMovementRecord[];
          orderStatusHistory?: OrderStatusHistoryRecord[];
          memberships?: TenantMembershipRecord[];
          notifications?: SystemNotificationRecord[];
        };
        setOrders(data.orders || []);
        setAttempts(data.attempts || []);
        setWebhooks(data.webhooks || []);
        setRefunds(data.refunds || []);
        setAuditLogs(data.auditLogs || []);
        if (data.providers?.length) setLocalPaymentProviders(data.providers);
        if (data.tenant) setTenant(data.tenant);
        if (data.inventoryMovements) setInventoryMovements(data.inventoryMovements);
        if (data.orderStatusHistory) setOrderStatusHistory(data.orderStatusHistory);
        if (data.memberships) setMemberships(data.memberships);
        if (data.notifications) setNotifications(data.notifications);
      }

      if (branchesRes.ok) {
        const bData = (await branchesRes.json()) as { branches?: BranchRecord[] };
        if (bData.branches?.length) {
          setBranchesList(bData.branches);
          setLocalBranches(bData.branches);
        }
      }

      if (reportsRes.ok) {
        const rData = (await reportsRes.json()) as { byBranch?: BranchReportRow[] };
        if (rData.byBranch) setBranchReports(rData.byBranch);
      }

      if (reconcileRes.ok) {
        const recData = (await reconcileRes.json()) as TenantReconciliationReport;
        setReconcileReport(recData);
      }

      await loadBranchInventory(selectedInvBranchId, token);

      // Check Firestore seed sentinel & audit logs
      const sentinelSnap = await getDoc(doc(db, 'business_settings', 'seed_meta'));
      if (sentinelSnap.exists()) setSeedDone(true);

      const fsOrdersSnap = await getDocs(collection(db, 'orders'));
      if (!fsOrdersSnap.empty) {
        const fsOrders = fsOrdersSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Partial<OrderRecord>),
        })) as OrderRecord[];
        setOrders((prev) => {
          const map = new Map(prev.map((o) => [o.id, o]));
          fsOrders.forEach((fo) => {
            if (!map.has(fo.id)) {
              map.set(fo.id, {
                ...fo,
                items: fo.items || [],
                createdAt:
                  typeof fo.createdAt === 'string'
                    ? fo.createdAt
                    : new Date().toISOString(),
                updatedAt:
                  typeof fo.updatedAt === 'string'
                    ? fo.updatedAt
                    : new Date().toISOString(),
              });
            }
          });
          return Array.from(map.values());
        });
      }

      const logSnap = await getDocs(collection(db, 'audit_logs'));
      if (!logSnap.empty) {
        const fsLogs = logSnap.docs.slice(0, 30).map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            actorUid: String(raw.actorUid || ''),
            actorEmail: String(raw.actorEmail || ''),
            action: String(raw.action || ''),
            entityType: String(raw.entityType || ''),
            entityId: String(raw.entityId || ''),
            summary: String(raw.summary || ''),
            createdAt: new Date().toISOString(),
          };
        });
        setAuditLogs((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          return [...prev, ...fsLogs.filter((x) => !ids.has(x.id))];
        });
      }
    } catch {
      // handled gracefully
    } finally {
      setLoadingRuntime(false);
    }
  }, [user, selectedInvBranchId, loadBranchInventory, setLocalBranches, setLocalPaymentProviders]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRuntimeAndFirestore();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRuntimeAndFirestore]);

  // Explicit user-triggered Firestore seeding (runs once via sentinel doc)
  const handleSeedFirestore = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'business_profiles', 'main'), {
        name: businessProfile.name,
        tagline: businessProfile.tagline,
        category: businessProfile.category,
        address: businessProfile.address,
        whatsapp: businessProfile.whatsapp,
        email: businessProfile.email,
        openHours: businessProfile.openHours,
        bankAccountSummary: businessProfile.bankAccountSummary,
        updatedAt: serverTimestamp(),
      });

      INITIAL_CATEGORIES.forEach((cat) => {
        batch.set(doc(db, 'categories', cat.id), {
          slug: cat.slug,
          name: cat.name,
          description: cat.description,
          sortOrder: cat.sortOrder,
          active: cat.active,
          updatedAt: serverTimestamp(),
        });
      });

      INITIAL_PRODUCTS.forEach((p) => {
        batch.set(doc(db, 'products', p.id), {
          slug: p.slug,
          name: p.name,
          categoryId: p.categoryId,
          description: p.description,
          priceIdr: p.priceIdr,
          stock: p.stock,
          unit: p.unit,
          imageUrl: p.imageUrl,
          featured: p.featured,
          active: p.active,
          isFrozen: p.isFrozen,
          updatedAt: serverTimestamp(),
        });
      });

      INITIAL_SHIPPING_ZONES.forEach((z) => {
        batch.set(doc(db, 'shipping_zones', z.id), {
          code: z.code,
          name: z.name,
          feeIdr: z.feeIdr,
          estimatedTime: z.estimatedTime,
          active: z.active,
          updatedAt: serverTimestamp(),
        });
      });

      INITIAL_DISCOUNTS.forEach((d) => {
        batch.set(doc(db, 'discounts', d.id), {
          code: d.code,
          title: d.title,
          discountType: d.discountType,
          value: d.value,
          minOrderIdr: d.minOrderIdr,
          active: d.active,
          updatedAt: serverTimestamp(),
        });
      });

      INITIAL_PAYMENT_PROVIDERS.forEach((pp) => {
        batch.set(doc(db, 'payment_providers', pp.providerId), {
          providerId: pp.providerId,
          displayName: pp.displayName,
          enabled: pp.enabled,
          isDefault: pp.isDefault,
          priority: pp.priority,
          environment: pp.environment,
          merchantCodeMasked: pp.merchantCodeMasked,
          webhookPath: pp.webhookPath,
          updatedAt: serverTimestamp(),
        });
      });

      INITIAL_PAYMENT_METHODS.forEach((pm) => {
        batch.set(doc(db, 'payment_methods', pm.id), {
          code: pm.code,
          label: pm.label,
          group: pm.group,
          providerId: pm.providerId,
          feeIdr: pm.feeIdr,
          active: pm.active,
          instructions: pm.instructions,
          updatedAt: serverTimestamp(),
        });
      });

      INITIAL_LEGAL_PAGES.forEach((lp) => {
        batch.set(doc(db, 'legal_pages', lp.slug), {
          slug: lp.slug,
          title: lp.title,
          body: lp.body,
          updatedAt: serverTimestamp(),
        });
      });

      batch.set(doc(db, 'tenants', DEFAULT_TENANT_ID), {
        tenant_id: INITIAL_TENANT.tenant_id,
        name: INITIAL_TENANT.name,
        slug: INITIAL_TENANT.slug,
        status: INITIAL_TENANT.status,
        subscriptionPlan: INITIAL_TENANT.subscriptionPlan,
        ownerEmail: INITIAL_TENANT.ownerEmail,
        updatedAt: serverTimestamp(),
      });

      INITIAL_BRANCHES.forEach((b) => {
        batch.set(doc(db, 'branches', b.branch_id), {
          tenant_id: b.tenant_id,
          branch_id: b.branch_id,
          code: b.code,
          name: b.name,
          address: b.address,
          phone: b.phone,
          openHours: b.openHours,
          status: b.status,
          isPrimary: b.isPrimary,
          acceptsOnlineOrders: b.acceptsOnlineOrders,
          updatedAt: serverTimestamp(),
        });
      });

      buildInitialBranchInventory().forEach((inv) => {
        batch.set(doc(db, 'branch_inventory', inv.id), {
          tenant_id: inv.tenant_id,
          branch_id: inv.branch_id,
          product_id: inv.product_id,
          productName: inv.productName,
          stock_on_hand: inv.stock_on_hand,
          reserved: inv.reserved,
          low_stock_threshold: inv.low_stock_threshold,
          updatedAt: serverTimestamp(),
        });
      });

      batch.set(doc(db, 'platform_users', user.uid), {
        user_id: user.uid,
        email: user.email || INITIAL_TENANT.ownerEmail,
        display_name: user.displayName || 'Business Owner',
        role: 'platform_super_admin',
        status: 'active',
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'tenant_memberships', `mem-${DEFAULT_TENANT_ID}-${user.uid}`.slice(0, 120)), {
        membership_id: `mem-${DEFAULT_TENANT_ID}-${user.uid}`.slice(0, 120),
        tenant_id: DEFAULT_TENANT_ID,
        user_id: user.uid,
        role_id: 'business_owner',
        branch_access: ['*'],
        status: 'active',
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'tenant_subscriptions', `sub-${DEFAULT_TENANT_ID}`), {
        subscription_id: `sub-${DEFAULT_TENANT_ID}`,
        tenant_id: DEFAULT_TENANT_ID,
        plan_code: INITIAL_TENANT.subscriptionPlan,
        status: 'active',
        billing_cycle: 'monthly',
        amount_idr: 0,
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'system_notifications', `notif-schema-v3`), {
        notification_id: 'notif-schema-v3',
        tenant_id: DEFAULT_TENANT_ID,
        branch_id: DEFAULT_BRANCH_ID,
        channel: 'admin',
        title: 'Database Schema V3.0 Initialized',
        message: 'Tenant, branches, memberships, subscription, and branch inventory collections synced.',
        severity: 'info',
        read: false,
        created_at: serverTimestamp(),
      });

      batch.set(doc(db, 'business_settings', 'seed_meta'), {
        sectionKey: 'seed_meta',
        headline: 'Initial Warung Daeng Soppeng V3 Multi-Branch Catalog Seeded',
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'audit_logs', `seed-${Date.now()}`), {
        actorUid: user.uid,
        actorEmail: user.email || '',
        action: 'catalog.seeded',
        entityType: 'system',
        entityId: 'seed_meta',
        summary: 'Initialized V3.0 schema: tenant, memberships, subscription, 3 branches, 48 inventory rows, 16 products, payment definitions, and legal pages.',
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setSeedDone(true);
      await refreshCatalog();
      showToast('V3 tenant, branches, and catalog saved to Cloud Firestore');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'batch/seed');
      } catch {
        showToast('Error seeding Firestore — check permissions');
      }
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const priceInt = Math.max(0, Math.round(Number(newProdPrice)));
    const stockInt = Math.max(0, Math.round(Number(newProdStock)));
    const slug = (editingProduct?.slug || newProdName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64);
    const id = editingProduct?.id || `prod-${slug || Date.now()}`;

    const updated: Product = {
      id,
      slug: slug || id,
      name: newProdName.trim(),
      categoryId: newProdCategory,
      description: newProdDesc.trim() || `${newProdName.trim()} dari Warung Daeng Soppeng.`,
      priceIdr: priceInt,
      stock: stockInt,
      unit: newProdUnit.trim() || 'porsi',
      imageUrl: newProdImage,
      featured: editingProduct?.featured ?? false,
      active: true,
      isFrozen: newProdCategory === 'cat-frozen',
    };

    try {
      await setDoc(doc(db, 'products', id), {
        slug: updated.slug,
        name: updated.name,
        categoryId: updated.categoryId,
        description: updated.description,
        priceIdr: updated.priceIdr,
        stock: updated.stock,
        unit: updated.unit,
        imageUrl: updated.imageUrl,
        featured: updated.featured,
        active: updated.active,
        isFrozen: updated.isFrozen,
        updatedAt: serverTimestamp(),
      });
      setLocalProducts(
        editingProduct
          ? products.map((p) => (p.id === id ? updated : p))
          : [updated, ...products]
      );
      setEditingProduct(null);
      setNewProdName('');
      setNewProdDesc('');
      showToast(`Saved product: ${updated.name}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    try {
      await deleteDoc(doc(db, 'products', product.id));
      setLocalProducts(products.filter((p) => p.id !== product.id));
      showToast(`Deleted ${product.name}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${product.id}`);
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    paymentStatus?: PaymentStatus,
    fulfillmentStatus?: FulfillmentStatus
  ) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/overview', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ orderId, paymentStatus, fulfillmentStatus, action: 'update_order' }),
    });
    if (res.ok) {
      const data = (await res.json()) as { order: OrderRecord };
      setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
      await loadBranchInventory(selectedInvBranchId);
      showToast(`Updated order ${data.order.orderCode}`);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/v1/branches', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: newBranchName.trim(),
        code: newBranchCode.trim().toUpperCase(),
        address: newBranchAddress.trim(),
        phone: newBranchPhone.trim(),
        openHours: newBranchHours.trim(),
        status: 'planned',
        acceptsOnlineOrders: false,
      }),
    });
    const data = (await res.json()) as { branch?: BranchRecord; error?: string };
    if (res.ok && data.branch) {
      const next = [...branchesList, data.branch];
      setBranchesList(next);
      setLocalBranches(next);
      setNewBranchName('');
      setNewBranchCode('');
      setNewBranchAddress('');
      showToast(`Created branch ${data.branch.name}`);
      await loadRuntimeAndFirestore();
    } else {
      showToast(data.error || 'Could not create branch');
    }
  };

  const handlePatchBranch = async (
    branchId: string,
    patch: Partial<Pick<BranchRecord, 'status' | 'acceptsOnlineOrders'>>
  ) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/v1/branches', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ branch_id: branchId, ...patch }),
    });
    const data = (await res.json()) as { branch?: BranchRecord; error?: string };
    if (res.ok && data.branch) {
      const next = branchesList.map((b) => (b.branch_id === branchId ? data.branch! : b));
      setBranchesList(next);
      setLocalBranches(next);
      showToast(`Updated ${data.branch.name}`);
      await loadRuntimeAndFirestore();
    } else {
      showToast(data.error || 'Branch update failed');
    }
  };

  const handleSubmitInventoryOp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !invProductId) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/v1/inventory', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        branch_id: selectedInvBranchId,
        product_id: invProductId,
        operation: invOp,
        quantity: Math.max(0, Math.round(Number(invQty))),
        note: invNote.trim() || `Admin ${invOp.replace('_', ' ')}`,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (res.ok) {
      setInvNote('');
      await loadBranchInventory(selectedInvBranchId, token);
      showToast(`Applied ${invOp.replace('_', ' ')} to branch inventory`);
    } else {
      showToast(data.error || 'Inventory operation failed');
    }
  };

  const handleRecordRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !refundOrderId) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/v1/payments/refunds', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        payment_id: refundOrderId,
        amount: Math.round(Number(refundAmount)),
        reason: refundReason.trim(),
      }),
    });
    if (res.ok) {
      setRefundOrderId(null);
      setRefundAmount('');
      setRefundReason('');
      await loadRuntimeAndFirestore();
      showToast('Refund processed and audited via /api/v1/payments/refunds');
    } else {
      const d = (await res.json()) as { error?: string };
      showToast(d.error || 'Refund failed');
    }
  };

  const handleToggleProvider = async (providerId: string, enabled: boolean) => {
    const next = paymentProviders.map((p) =>
      p.providerId === providerId ? { ...p, enabled } : p
    );
    setLocalPaymentProviders(next);
    const target = next.find((p) => p.providerId === providerId);
    if (target) {
      try {
        await setDoc(doc(db, 'payment_providers', providerId), {
          providerId: target.providerId,
          displayName: target.displayName,
          enabled: target.enabled,
          isDefault: target.isDefault,
          priority: target.priority,
          environment: target.environment,
          merchantCodeMasked: target.merchantCodeMasked,
          webhookPath: target.webhookPath,
          updatedAt: serverTimestamp(),
        });
        showToast(`${target.displayName} ${enabled ? 'enabled' : 'disabled'}`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `payment_providers/${providerId}`);
      }
    }
  };

  const handleSaveBusinessProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'business_profiles', 'main'), {
        ...profileDraft,
        updatedAt: serverTimestamp(),
      });
      setLocalBusinessProfile(profileDraft);
      showToast('Business profile updated');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'business_profiles/main');
    }
  };

  const handleSaveLegalPage = async () => {
    const target = legalPages.find((p) => p.slug === activeLegalSlug);
    if (!target) return;
    try {
      await setDoc(doc(db, 'legal_pages', target.slug), {
        slug: target.slug,
        title: target.title,
        body: effectiveLegalBody,
        updatedAt: serverTimestamp(),
      });
      setLocalLegalPages(
        legalPages.map((p) => (p.slug === target.slug ? { ...p, body: effectiveLegalBody } : p))
      );
      showToast(`Saved ${target.title}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `legal_pages/${target.slug}`);
    }
  };

  const handleExportCsv = () => {
    const header = 'OrderCode,Date,Source,Customer,Method,Provider,PaymentStatus,FulfillmentStatus,TotalIDR';
    const rows = orders.map(
      (o) =>
        `${o.orderCode},${o.createdAt},${o.source},"${o.customerName}",${o.orderMethod},${o.paymentProvider},${o.paymentStatus},${o.fulfillmentStatus},${o.totalIdr}`
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `warung-daeng-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Verified financial KPIs
  const metrics = useMemo(() => {
    const totalOrders = orders.length;
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
    const pendingOrders = orders.filter((o) => o.paymentStatus === 'pending' || o.paymentStatus === 'processing');
    const failedOrders = orders.filter((o) =>
      ['failed', 'expired', 'cancelled'].includes(o.paymentStatus)
    );
    const refundedSum = refunds
      .filter((r) => r.status === 'refunded')
      .reduce((s, r) => s + r.amountIdr, 0);
    const grossPaidSales = paidOrders.reduce((s, o) => s + o.totalIdr, 0);
    const netVerifiedSales = Math.max(0, grossPaidSales - refundedSum);
    return {
      totalOrders,
      paidCount: paidOrders.length,
      pendingCount: pendingOrders.length,
      failedCount: failedOrders.length,
      netVerifiedSales,
      refundedSum,
    };
  }, [orders, refunds]);

  const providerChartData = useMemo(() => {
    const counts: Record<string, { name: string; orders: number; volume: number }> = {};
    paymentProviders.forEach((p) => {
      counts[p.providerId] = { name: p.displayName, orders: 0, volume: 0 };
    });
    orders.forEach((o) => {
      if (!counts[o.paymentProvider]) {
        counts[o.paymentProvider] = { name: o.paymentProvider, orders: 0, volume: 0 };
      }
      counts[o.paymentProvider].orders += 1;
      counts[o.paymentProvider].volume += o.totalIdr;
    });
    return Object.values(counts);
  }, [orders, paymentProviders]);

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'branches', label: 'Tenants & Branches', icon: Building2 },
    { id: 'catalog', label: 'Catalog & Stock', icon: Package },
    { id: 'orders', label: 'Orders & Refunds', icon: ShoppingBag },
    { id: 'payments', label: 'Payment Gateways', icon: CreditCard },
    { id: 'storefront', label: 'Storefront & Legal', icon: FileText },
    { id: 'system', label: 'Roles & Audit', icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen flex bg-stone-50">
      {/* Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 bg-white border-r border-zinc-200 flex-col justify-between">
        <div>
          <div className="h-16 px-5 border-b border-zinc-200 flex items-center justify-between">
            <span className="font-display text-sm font-bold text-zinc-900 truncate">
              WDS Admin
            </span>
          </div>
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600 hover:bg-stone-100 hover:text-zinc-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-zinc-200 space-y-3">
          <div className="text-xs text-zinc-500 truncate">
            <p className="font-medium text-zinc-800 truncate">{user?.displayName || 'Admin'}</p>
            <p className="truncate">{user?.email}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-lg hover:bg-stone-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              View Storefront
            </Link>
            <button
              type="button"
              onClick={() => void logOut()}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-zinc-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm font-medium text-zinc-500">Admin</span>
            <span className="text-zinc-300">/</span>
            <h1 className="font-display text-base font-semibold text-zinc-900 truncate">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadRuntimeAndFirestore()}
              disabled={loadingRuntime}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 bg-white rounded-lg hover:bg-stone-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRuntime ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </header>

        {/* Mobile Tab Strip */}
        <div className="md:hidden bg-white border-b border-zinc-200 px-3 py-2 flex gap-1.5 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                tab === item.id ? 'bg-zinc-900 text-white' : 'text-zinc-600 bg-stone-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full space-y-6">
          {/* ---- OVERVIEW TAB ---- */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-900">
                    Cloud Firestore Catalog Sync
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    {seedDone
                      ? 'Catalog, categories, shipping zones, payment definitions, and legal pages are synced to Firestore.'
                      : 'Click once to populate your live Cloud Firestore database with the 16 Warung Daeng Soppeng menu items and store config.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSeedFirestore()}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 disabled:bg-zinc-300 shrink-0 cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  {seeding ? 'Syncing...' : seedDone ? 'Re-Sync Defaults' : 'Initialize Firestore Catalog'}
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <p className="text-xs text-zinc-500">Total Orders</p>
                  <p className="font-mono text-2xl font-bold text-zinc-900 tabular-nums mt-1">
                    {metrics.totalOrders}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <p className="text-xs text-zinc-500">Net Verified Sales</p>
                  <p className="font-mono text-xl font-bold text-zinc-900 tabular-nums mt-1">
                    {formatIdr(metrics.netVerifiedSales)}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <p className="text-xs text-zinc-500">Pending Payments</p>
                  <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums mt-1">
                    {metrics.pendingCount}
                  </p>
                </div>
                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <p className="text-xs text-zinc-500">Failed / Cancelled</p>
                  <p className="font-mono text-2xl font-bold text-red-700 tabular-nums mt-1">
                    {metrics.failedCount}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-900">
                    Orders by Payment Provider
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Live reconciliation uses verified paid transactions less recorded refunds.
                  </p>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={providerChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#52525b' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#52525b' }} />
                      <Tooltip />
                      <Bar dataKey="orders" fill="#b45309" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-900">
                    Performance by Branch
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Tenant {tenant.tenant_id} · Verified paid orders less recorded branch refunds.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="border-b border-zinc-200 text-xs text-zinc-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Branch</th>
                        <th className="py-2 pr-4 font-medium">Status</th>
                        <th className="py-2 pr-4 font-medium text-right">Orders</th>
                        <th className="py-2 pr-4 font-medium text-right">Paid</th>
                        <th className="py-2 text-right font-medium">Net Verified Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {(branchReports.length > 0
                        ? branchReports
                        : branchesList.map((b) => ({
                            branch_id: b.branch_id,
                            name: b.name,
                            status: b.status,
                            orderCount: 0,
                            paidCount: 0,
                            netVerifiedSalesIdr: 0,
                          }))
                      ).map((row) => (
                        <tr key={row.branch_id}>
                          <td className="py-2.5 pr-4 font-medium text-zinc-900">{row.name}</td>
                          <td className="py-2.5 pr-4 text-xs text-zinc-600 capitalize">{row.status}</td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{row.orderCount}</td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{row.paidCount}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-medium text-zinc-900">
                            {formatIdr(row.netVerifiedSalesIdr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ---- TENANTS & BRANCHES TAB ---- */}
          {tab === 'branches' && (
            <div className="space-y-6">
              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-zinc-900">
                      {tenant.name}
                    </h2>
                    <p className="text-xs font-mono text-zinc-500 mt-0.5">
                      {tenant.tenant_id} · {tenant.subscriptionPlan.toUpperCase()} · {tenant.status} · {tenant.primaryCurrency}
                    </p>
                  </div>
                  <p className="text-xs text-zinc-500">Owner: {tenant.ownerEmail}</p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-zinc-100 text-xs">
                  <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                    <p className="text-zinc-500">Multi-Branch</p>
                    <p className="font-semibold text-zinc-900 mt-0.5">
                      {tenant.features.multiBranch ? 'Enabled' : 'Disabled'}
                    </p>
                  </div>
                  <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                    <p className="text-zinc-500">Smart POS Ready</p>
                    <p className="font-semibold text-zinc-900 mt-0.5">
                      {tenant.features.smartPosReady ? 'Enabled' : 'Disabled'}
                    </p>
                  </div>
                  <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                    <p className="text-zinc-500">QR Self-Order</p>
                    <p className="font-semibold text-zinc-900 mt-0.5">
                      {tenant.features.qrSelfOrderReady ? 'Enabled' : 'Disabled'}
                    </p>
                  </div>
                  <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                    <p className="text-zinc-500">White-Label Ready</p>
                    <p className="font-semibold text-zinc-900 mt-0.5">
                      {tenant.features.whiteLabelReady ? 'Enabled' : 'Disabled'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
                <div className="px-5 py-4 border-b border-zinc-200">
                  <h2 className="font-display text-base font-semibold text-zinc-900">
                    Managed Outlets ({branchesList.length})
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Shared products apply across all branches while stock, orders, and reports stay branch-isolated.
                  </p>
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-zinc-200 text-xs text-zinc-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Outlet</th>
                      <th className="px-4 py-3 font-medium">Code</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Online Orders</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {branchesList.map((b) => (
                      <tr key={b.branch_id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-zinc-900">
                            {b.name}
                            {b.isPrimary ? ' · Primary' : ''}
                          </p>
                          <p className="text-xs text-zinc-500">{b.address}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-zinc-700">{b.code}</td>
                        <td className="px-4 py-3">
                          <select
                            value={b.status}
                            onChange={(e) =>
                              void handlePatchBranch(b.branch_id, {
                                status: e.target.value as BranchRecord['status'],
                              })
                            }
                            className="px-2 py-1 text-xs bg-white border border-zinc-300 rounded"
                          >
                            <option value="active">active</option>
                            <option value="planned">planned</option>
                            <option value="inactive">inactive</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              void handlePatchBranch(b.branch_id, {
                                acceptsOnlineOrders: !b.acceptsOnlineOrders,
                              })
                            }
                            className={`px-3 py-1 text-xs font-medium rounded-lg border cursor-pointer ${
                              b.acceptsOnlineOrders
                                ? 'bg-zinc-900 text-white border-zinc-900'
                                : 'bg-white text-zinc-600 border-zinc-300'
                            }`}
                          >
                            {b.acceptsOnlineOrders ? 'Accepting' : 'Paused'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <form
                onSubmit={handleCreateBranch}
                className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
              >
                <h3 className="font-display text-base font-semibold text-zinc-900">
                  Add Expansion Branch
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Branch name (e.g. Branch 4 Cabenge)"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                  <input
                    required
                    placeholder="Code (e.g. WDS-SPG-04)"
                    value={newBranchCode}
                    onChange={(e) => setNewBranchCode(e.target.value.toUpperCase())}
                    className="px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                  <input
                    required
                    placeholder="Phone"
                    value={newBranchPhone}
                    onChange={(e) => setNewBranchPhone(e.target.value)}
                    className="px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Street address"
                    value={newBranchAddress}
                    onChange={(e) => setNewBranchAddress(e.target.value)}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                  <input
                    required
                    placeholder="Operating hours"
                    value={newBranchHours}
                    onChange={(e) => setNewBranchHours(e.target.value)}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create Branch
                </button>
              </form>
            </div>
          )}

          {/* ---- CATALOG & STOCK TAB ---- */}
          {tab === 'catalog' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveProduct}
                className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-zinc-900">
                    {editingProduct ? `Edit: ${editingProduct.name}` : 'Add New Product'}
                  </h2>
                  {editingProduct && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(null);
                        setNewProdName('');
                        setNewProdDesc('');
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    required
                    placeholder="Product name"
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                  <select
                    value={newProdCategory}
                    onChange={(e) => setNewProdCategory(e.target.value)}
                    className="px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <input
                    required
                    type="number"
                    min={0}
                    placeholder="Price (IDR)"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    className="px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                  <input
                    required
                    type="number"
                    min={0}
                    placeholder="Stock"
                    value={newProdStock}
                    onChange={(e) => setNewProdStock(e.target.value)}
                    className="px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    placeholder="Unit (e.g. porsi, pack 25 butir, cup)"
                    value={newProdUnit}
                    onChange={(e) => setNewProdUnit(e.target.value)}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                  <select
                    value={newProdImage}
                    onChange={(e) => setNewProdImage(e.target.value)}
                    className="px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  >
                    <option value="/images/bakso_bakar_skewer.jpg">Photo: Bakso Bakar</option>
                    <option value="/images/pentol_telur_tahu.jpg">Photo: Pentol &amp; Tahu</option>
                    <option value="/images/sosis_bakar_jumbo.jpg">Photo: Sosis Bakar</option>
                    <option value="/images/bakso_kemasan_frozen.jpg">Photo: Frozen Pack</option>
                    <option value="/images/pop_ice_drinks.jpg">Photo: Pop Ice Drinks</option>
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {editingProduct ? 'Save Changes' : 'Save Product'}
                  </button>
                </div>

                <textarea
                  rows={2}
                  placeholder="Product description"
                  value={newProdDesc}
                  onChange={(e) => setNewProdDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </form>

              <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-zinc-200 text-xs text-zinc-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Product</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium text-right">Price (IDR)</th>
                      <th className="px-4 py-3 font-medium text-right">Stock</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {products.map((p) => (
                      <tr key={p.id} className="hover:bg-stone-50">
                        <td className="px-4 py-3 font-medium text-zinc-900">{p.name}</td>
                        <td className="px-4 py-3 text-zinc-500 text-xs">
                          {categories.find((c) => c.id === p.categoryId)?.name || p.categoryId}
                        </td>
                        <td className="px-4 py-3 font-mono text-right tabular-nums">
                          {formatIdr(p.priceIdr)}
                        </td>
                        <td className="px-4 py-3 font-mono text-right tabular-nums">{p.stock}</td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(p);
                              setNewProdName(p.name);
                              setNewProdCategory(p.categoryId);
                              setNewProdPrice(String(p.priceIdr));
                              setNewProdStock(String(p.stock));
                              setNewProdUnit(p.unit);
                              setNewProdDesc(p.description);
                              setNewProdImage(p.imageUrl);
                            }}
                            className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(p)}
                            aria-label={`Delete ${p.name}`}
                            className="text-zinc-400 hover:text-red-700 cursor-pointer inline-flex align-middle"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Branch Inventory Operations & Movement Ledger */}
              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-zinc-900">
                      Branch Inventory &amp; Movement Ledger
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Stock is tracked per branch (on hand, reserved, available). All mutations write an immutable audit entry.
                    </p>
                  </div>
                  <select
                    value={selectedInvBranchId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedInvBranchId(nextId);
                      void loadBranchInventory(nextId);
                    }}
                    className="px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                  >
                    {branchesList.map((b) => (
                      <option key={b.branch_id} value={b.branch_id}>
                        {b.name} ({b.status})
                      </option>
                    ))}
                  </select>
                </div>

                <form
                  onSubmit={handleSubmitInventoryOp}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-zinc-100"
                >
                  <select
                    value={invProductId}
                    onChange={(e) => setInvProductId(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg lg:col-span-2"
                  >
                    {INITIAL_PRODUCTS.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <select
                    value={invOp}
                    onChange={(e) => setInvOp(e.target.value as InventoryOperationType)}
                    className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                  >
                    <option value="stock_in">stock_in (+)</option>
                    <option value="stock_out">stock_out (-)</option>
                    <option value="adjustment">adjustment (=)</option>
                    <option value="return">return (+)</option>
                  </select>
                  <input
                    required
                    type="number"
                    min={0}
                    value={invQty}
                    onChange={(e) => setInvQty(e.target.value)}
                    placeholder="Qty"
                    className="px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 text-xs font-semibold bg-zinc-900 text-white rounded-lg hover:bg-amber-700 cursor-pointer"
                  >
                    Apply Stock Op
                  </button>
                  <input
                    value={invNote}
                    onChange={(e) => setInvNote(e.target.value)}
                    placeholder="Optional movement note (e.g. Morning restock)"
                    className="px-3 py-2 text-xs border border-zinc-300 rounded-lg sm:col-span-2 lg:col-span-5"
                  />
                </form>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-zinc-200 text-zinc-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Product</th>
                        <th className="py-2 pr-4 font-medium text-right">On Hand</th>
                        <th className="py-2 pr-4 font-medium text-right">Reserved</th>
                        <th className="py-2 text-right font-medium">Available</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {branchInventory.map((inv) => {
                        const available = Math.max(0, inv.stock_on_hand - inv.reserved);
                        return (
                          <tr key={inv.id}>
                            <td className="py-2 pr-4 font-medium text-zinc-900">{inv.productName}</td>
                            <td className="py-2 pr-4 text-right font-mono tabular-nums">{inv.stock_on_hand}</td>
                            <td className="py-2 pr-4 text-right font-mono tabular-nums text-amber-700">{inv.reserved}</td>
                            <td className={`py-2 text-right font-mono tabular-nums font-semibold ${available <= inv.low_stock_threshold ? 'text-red-700' : 'text-zinc-900'}`}>
                              {available}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {inventoryMovements.length > 0 && (
                  <div className="pt-3 border-t border-zinc-100 space-y-2">
                    <h3 className="text-xs font-semibold text-zinc-700">
                      Recent Movement Ledger ({inventoryMovements.length})
                    </h3>
                    <ul className="divide-y divide-zinc-100 text-xs">
                      {inventoryMovements.slice(0, 12).map((mv) => (
                        <li key={mv.id} className="py-1.5 flex flex-col sm:flex-row sm:justify-between gap-1">
                          <span>
                            <span className="font-mono font-semibold text-zinc-900">{mv.operation}</span>
                            {' · '}
                            <span className="text-zinc-800">{mv.productName}</span>
                            {' · '}
                            <span className="font-mono">{mv.quantityDelta >= 0 ? `+${mv.quantityDelta}` : mv.quantityDelta}</span>
                            {' · '}
                            <span className="text-zinc-500">{mv.note}</span>
                          </span>
                          <span className="font-mono text-zinc-400 shrink-0">
                            {mv.stockBefore}→{mv.stockAfter} (res {mv.reservedAfter})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-2">
                <h3 className="text-sm font-semibold text-zinc-900">Active Promo Codes</h3>
                <ul className="divide-y divide-zinc-100 text-sm">
                  {discounts.map((d) => (
                    <li key={d.id} className="py-2 flex justify-between">
                      <span>
                        <span className="font-mono font-semibold text-zinc-900">{d.code}</span>
                        {' · '}
                        <span className="text-zinc-600">{d.title}</span>
                      </span>
                      <span className="text-xs text-zinc-500">
                        Min {formatIdr(d.minOrderIdr)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* ---- ORDERS & REFUNDS TAB ---- */}
          {tab === 'orders' && (
            <div className="space-y-6">
              <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
                <div className="px-5 py-4 border-b border-zinc-200">
                  <h2 className="font-display text-base font-semibold text-zinc-900">
                    Order Management ({orders.length})
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Payment status and fulfillment status are updated independently. Source tags prepare for future Smart POS sync.
                  </p>
                </div>

                {orders.length === 0 ? (
                  <p className="p-8 text-sm text-zinc-500 text-center">
                    No orders recorded yet. Place a test order from Checkout to inspect payment attempts and status controls.
                  </p>
                ) : (
                  <table className="w-full text-sm text-left">
                    <thead className="border-b border-zinc-200 text-xs text-zinc-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Order</th>
                        <th className="px-4 py-3 font-medium">Customer</th>
                        <th className="px-4 py-3 font-medium">Payment Status</th>
                        <th className="px-4 py-3 font-medium">Fulfillment</th>
                        <th className="px-4 py-3 font-medium text-right">Total</th>
                        <th className="px-4 py-3 font-medium text-right">Refund</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {orders.map((ord) => (
                        <tr key={ord.id}>
                          <td className="px-4 py-3">
                            <p className="font-mono font-medium text-zinc-900">{ord.orderCode}</p>
                            <p className="text-xs text-zinc-500">
                              {ord.source} · {ord.paymentProvider} · {ord.branchName || ord.branch_id}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-zinc-900">{ord.customerName}</p>
                            <p className="text-xs text-zinc-500 font-mono">{ord.customerPhone}</p>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={ord.paymentStatus}
                              onChange={(e) =>
                                void handleUpdateOrderStatus(
                                  ord.id,
                                  e.target.value as PaymentStatus,
                                  undefined
                                )
                              }
                              className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                            >
                              {['pending', 'processing', 'paid', 'failed', 'expired', 'cancelled', 'partially_refunded', 'refunded'].map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={ord.fulfillmentStatus}
                              onChange={(e) =>
                                void handleUpdateOrderStatus(
                                  ord.id,
                                  undefined,
                                  e.target.value as FulfillmentStatus
                                )
                              }
                              className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                            >
                              {['awaiting_payment', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'cancelled'].map((s) => (
                                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 font-mono text-right tabular-nums">
                            {formatIdr(ord.totalIdr)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setRefundOrderId(ord.id);
                                setRefundAmount(String(ord.totalIdr));
                              }}
                              className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                            >
                              Record Refund
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {refundOrderId && (
                <form
                  onSubmit={handleRecordRefund}
                  className="bg-white border border-red-200 rounded-xl p-5 space-y-3"
                >
                  <h3 className="text-sm font-semibold text-zinc-900">Record Manual Refund</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      required
                      type="number"
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      placeholder="Amount (IDR)"
                      className="px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                    />
                    <input
                      required
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="Reason for refund"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold bg-red-700 text-white rounded-lg cursor-pointer"
                      >
                        Save Refund
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefundOrderId(null)}
                        className="px-3 py-2 text-xs border border-zinc-300 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Refund History ({refunds.length})
                </h3>
                {refunds.length === 0 ? (
                  <p className="text-xs text-zinc-500">No refunds recorded.</p>
                ) : (
                  <ul className="divide-y divide-zinc-100 text-sm">
                    {refunds.map((rf) => (
                      <li key={rf.refundId} className="py-2 flex justify-between gap-4">
                        <span>
                          <span className="font-mono font-medium">{rf.orderCode}</span> — {rf.reason}
                        </span>
                        <span className="font-mono text-red-700 tabular-nums">
                          -{formatIdr(rf.amountIdr)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* ---- PAYMENT GATEWAYS TAB ---- */}
          {tab === 'payments' && (
            <div className="space-y-6">
              <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-2">
                <h2 className="font-display text-base font-semibold text-zinc-900">
                  Multi-Provider Payment Orchestration (V3.0)
                </h2>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  All provider secret keys live strictly in server environment variables (never saved in browser storage and never displayed in full). Versioned webhooks run at <span className="font-mono text-zinc-900">/api/v1/webhooks/&lt;provider&gt;</span> with signature checks, idempotency, and state-machine terminal protection. Gateways listed as &quot;Awaiting Credentials&quot; remain in honest sandbox preview mode until merchant keys are installed.
                </p>
              </div>

              {reconcileReport && (
                <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-zinc-900">
                        Daily Payment Reconciliation ({reconcileReport.tenant_id})
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Status:{' '}
                        <span className={`font-medium ${reconcileReport.dailyStatus === 'balanced' ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {reconcileReport.dailyStatus === 'balanced' ? 'Balanced' : 'Review Required'}
                        </span>
                        {' · '}
                        Discrepancies: {reconcileReport.discrepancies.length}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-zinc-500 tabular-nums">
                      Net Verified: {formatIdr(reconcileReport.totals.netVerifiedAmountIdr)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                    <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                      <p className="text-zinc-500">Total Volume</p>
                      <p className="font-mono font-semibold text-zinc-900 tabular-nums mt-0.5">
                        {formatIdr(reconcileReport.totals.totalPaymentAmountIdr)}
                      </p>
                    </div>
                    <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                      <p className="text-zinc-500">Paid</p>
                      <p className="font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                        {reconcileReport.totals.paidCount}
                      </p>
                    </div>
                    <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                      <p className="text-zinc-500">Pending</p>
                      <p className="font-mono font-semibold text-amber-700 tabular-nums mt-0.5">
                        {reconcileReport.totals.pendingCount}
                      </p>
                    </div>
                    <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                      <p className="text-zinc-500">Expired</p>
                      <p className="font-mono font-semibold text-zinc-700 tabular-nums mt-0.5">
                        {reconcileReport.totals.expiredCount}
                      </p>
                    </div>
                    <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                      <p className="text-zinc-500">Failed</p>
                      <p className="font-mono font-semibold text-red-700 tabular-nums mt-0.5">
                        {reconcileReport.totals.failedCount}
                      </p>
                    </div>
                    <div className="bg-stone-50 border border-zinc-200 rounded-lg p-3">
                      <p className="text-zinc-500">Refunded</p>
                      <p className="font-mono font-semibold text-red-700 tabular-nums mt-0.5">
                        {reconcileReport.totals.refundedCount}
                      </p>
                    </div>
                  </div>

                  {reconcileReport.discrepancies.length > 0 && (
                    <ul className="divide-y divide-amber-100 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 text-xs text-amber-900">
                      {reconcileReport.discrepancies.map((d, idx) => (
                        <li key={`${d.orderId}-${idx}`} className="py-1.5">
                          <span className="font-mono font-semibold">{d.orderCode}</span> · {d.type}: {d.detail}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {paymentProviders.map((prov) => (
                  <div
                    key={prov.providerId}
                    className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-semibold text-zinc-900">
                          {prov.displayName}
                        </h3>
                        <p className="text-xs text-zinc-500">
                          Tier {prov.priorityTier} · {prov.environment} ·{' '}
                          {prov.integrationState === 'manual_active'
                            ? 'Manual Active'
                            : prov.integrationState === 'env_detected'
                              ? 'Server Key Detected'
                              : 'Awaiting Credentials'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleProvider(prov.providerId, !prov.enabled)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                          prov.enabled
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-600 border-zinc-300'
                        }`}
                      >
                        {prov.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>

                    <p className="text-xs text-zinc-600">{prov.notes}</p>

                    <div className="pt-2 border-t border-zinc-100 text-xs space-y-1">
                      <p>
                        <span className="text-zinc-500">Webhook endpoint: </span>
                        <span className="font-mono text-zinc-800">{prov.webhookPath}</span>
                      </p>
                      {prov.envVarNames.length > 0 && (
                        <p>
                          <span className="text-zinc-500">Server env vars: </span>
                          <span className="font-mono text-zinc-800">{prov.envVarNames.join(', ')}</span>
                        </p>
                      )}
                      {prov.merchantCodeMasked && (
                        <p>
                          <span className="text-zinc-500">Masked ref: </span>
                          <span className="font-mono text-zinc-800">{prov.merchantCodeMasked}</span>
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Recent Payment Attempts ({attempts.length}) &amp; Webhooks ({webhooks.length})
                </h3>
                {attempts.length === 0 ? (
                  <p className="text-xs text-zinc-500">No payment attempts yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-zinc-200 text-zinc-500">
                        <tr>
                          <th className="py-2 pr-4 font-medium">Attempt ID</th>
                          <th className="py-2 pr-4 font-medium">Order</th>
                          <th className="py-2 pr-4 font-medium">Provider</th>
                          <th className="py-2 pr-4 font-medium">Mode</th>
                          <th className="py-2 pr-4 font-medium">Status</th>
                          <th className="py-2 text-right font-medium">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {attempts.map((a) => (
                          <tr key={a.attemptId}>
                            <td className="py-2 pr-4 font-mono">{a.attemptId}</td>
                            <td className="py-2 pr-4 font-mono">{a.orderCode}</td>
                            <td className="py-2 pr-4 uppercase">{a.provider}</td>
                            <td className="py-2 pr-4">{a.mode}</td>
                            <td className="py-2 pr-4 uppercase font-medium">{a.status}</td>
                            <td className="py-2 text-right font-mono tabular-nums">{formatIdr(a.amountIdr)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-2">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Configured Checkout Methods ({paymentMethods.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  {paymentMethods.map((m) => (
                    <div key={m.id} className="p-3 bg-stone-50 border border-zinc-200 rounded-lg">
                      <p className="font-medium text-zinc-900">{m.label}</p>
                      <p className="text-zinc-500 mt-0.5">
                        {m.group} · {m.providerId} · {m.feeIdr === 0 ? 'Free' : formatIdr(m.feeIdr)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ---- STOREFRONT & LEGAL TAB ---- */}
          {tab === 'storefront' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveBusinessProfile}
                className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
              >
                <h2 className="font-display text-base font-semibold text-zinc-900">
                  Business Profile
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-zinc-600 mb-1">Business Name</label>
                    <input
                      value={profileDraft.name}
                      onChange={(e) => setProfileDraft({ ...profileDraft, name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-600 mb-1">Tagline</label>
                    <input
                      value={profileDraft.tagline}
                      onChange={(e) => setProfileDraft({ ...profileDraft, tagline: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-600 mb-1">WhatsApp</label>
                    <input
                      value={profileDraft.whatsapp}
                      onChange={(e) => setProfileDraft({ ...profileDraft, whatsapp: e.target.value })}
                      className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-600 mb-1">Email</label>
                    <input
                      value={profileDraft.email}
                      onChange={(e) => setProfileDraft({ ...profileDraft, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 mb-1">Address</label>
                  <input
                    value={profileDraft.address}
                    onChange={(e) => setProfileDraft({ ...profileDraft, address: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold bg-zinc-900 text-white rounded-lg hover:bg-amber-700 cursor-pointer"
                >
                  Save Profile
                </button>
              </form>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-zinc-900">
                  Shipping Zones (Soppeng Local Delivery)
                </h2>
                <ul className="divide-y divide-zinc-100 text-sm">
                  {shippingZones.map((zone) => (
                    <li key={zone.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-zinc-900">{zone.name}</p>
                        <p className="text-xs text-zinc-500">{zone.estimatedTime}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums">{formatIdr(zone.feeIdr)}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setLocalShippingZones(
                              shippingZones.map((z) =>
                                z.id === zone.id ? { ...z, active: !z.active } : z
                              )
                            );
                          }}
                          className="text-xs text-amber-700 hover:underline cursor-pointer"
                        >
                          {zone.active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-semibold text-zinc-900">
                    Legal Pages Editor
                  </h2>
                  <select
                    value={activeLegalSlug}
                    onChange={(e) => {
                      const nextSlug = e.target.value;
                      setActiveLegalSlug(nextSlug);
                      const found = legalPages.find((p) => p.slug === nextSlug);
                      setLegalDraftBody(found?.body || '');
                    }}
                    className="px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-lg"
                  >
                    {legalPages.map((lp) => (
                      <option key={lp.slug} value={lp.slug}>{lp.title}</option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={8}
                  value={effectiveLegalBody}
                  onChange={(e) => setLegalDraftBody(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg leading-relaxed"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveLegalPage()}
                  className="px-4 py-2 text-sm font-semibold bg-zinc-900 text-white rounded-lg hover:bg-amber-700 cursor-pointer"
                >
                  Save Legal Policy
                </button>
              </div>
            </div>
          )}

          {/* ---- ROLES & AUDIT TAB ---- */}
          {tab === 'system' && (
            <div className="space-y-6">
              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-zinc-900">
                  Role-Based Access Control (RBAC Matrix)
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="border-b border-zinc-200 text-xs text-zinc-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Scope</th>
                        <th className="py-2 pr-4 font-medium">Role</th>
                        <th className="py-2 font-medium">Least-Privilege Scope</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {V3_ROLE_MATRIX.map((r) => (
                        <tr key={r.role}>
                          <td className="py-2.5 pr-4 font-mono text-xs text-zinc-500">{r.scope}</td>
                          <td className="py-2.5 pr-4 font-medium text-zinc-900">{r.label}</td>
                          <td className="py-2.5 text-zinc-600">{r.access}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-zinc-900">
                  Audit Logs ({auditLogs.length})
                </h2>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Actions performed by admins and verified payment webhooks appear here.
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-100 text-xs">
                    {auditLogs.slice(0, 25).map((log) => (
                      <li key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1">
                        <div>
                          <span className="font-mono font-semibold text-zinc-900">{log.action}</span>
                          {' · '}
                          <span className="text-zinc-600">{log.summary}</span>
                        </div>
                        <span className="text-zinc-400 font-mono shrink-0">
                          {log.actorEmail || log.actorUid}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-zinc-900">
                  Tenant Memberships ({memberships.length})
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-zinc-200 text-zinc-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">User</th>
                        <th className="py-2 pr-4 font-medium">Tenant</th>
                        <th className="py-2 pr-4 font-medium">Role</th>
                        <th className="py-2 pr-4 font-medium">Branch Access</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {memberships.map((m) => (
                        <tr key={m.membership_id}>
                          <td className="py-2 pr-4 font-mono text-zinc-900">{m.email}</td>
                          <td className="py-2 pr-4 font-mono text-zinc-500">{m.tenant_id}</td>
                          <td className="py-2 pr-4 text-zinc-900">{m.role_id}</td>
                          <td className="py-2 pr-4 font-mono text-zinc-600">{m.branch_access.join(', ')}</td>
                          <td className="py-2 text-zinc-700 capitalize">{m.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-zinc-900">
                  Order Status History ({orderStatusHistory.length})
                </h2>
                {orderStatusHistory.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Append-only lifecycle transitions appear whenever orders are created or updated.
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-100 text-xs">
                    {orderStatusHistory.slice(0, 20).map((h) => (
                      <li key={h.history_id} className="py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                        <span>
                          <span className="font-mono font-semibold text-zinc-900">{h.order_code}</span>
                          {' · '}
                          <span className="text-zinc-800">{h.order_status.replace(/_/g, ' ')}</span>
                          {' / '}
                          <span className="text-amber-800 uppercase font-medium">{h.payment_status}</span>
                          {h.reason ? ` · ${h.reason}` : ''}
                        </span>
                        <span className="font-mono text-zinc-400 shrink-0">{h.actor_id}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <h2 className="font-display text-base font-semibold text-zinc-900">
                    Firestore Schema Registry (V3.0 · {WDS_V3_COLLECTIONS.length} Collections)
                  </h2>
                  <span className="text-xs font-mono text-zinc-500">
                    Notifications: {notifications.length} · Integer IDR · Totals Immutable
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-zinc-200 text-zinc-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Domain</th>
                        <th className="py-2 pr-4 font-medium">Collection</th>
                        <th className="py-2 pr-4 font-medium">Scope</th>
                        <th className="py-2 font-medium">Write Policy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {WDS_V3_COLLECTIONS.map((col) => (
                        <tr key={col.name}>
                          <td className="py-1.5 pr-4 text-zinc-500">{col.group}</td>
                          <td className="py-1.5 pr-4 font-mono text-zinc-900">{col.name}</td>
                          <td className="py-1.5 pr-4 text-zinc-600">{col.scope}</td>
                          <td className="py-1.5 text-zinc-600">{col.writePolicy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-2 text-xs text-zinc-600">
                <h2 className="font-display text-base font-semibold text-zinc-900">
                  Smart POS Integration Readiness
                </h2>
                <p>
                  Every order carries an explicit source identifier (<span className="font-mono text-zinc-900">website</span>, <span className="font-mono text-zinc-900">pos</span>, or <span className="font-mono text-zinc-900">qr_self_order</span>) and normalized integer Rupiah pricing so future Warung Daeng Smart POS, multi-outlet stock sync, and KDS modules plug in without breaking existing records.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
