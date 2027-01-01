'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  INITIAL_BUSINESS_PROFILE,
  INITIAL_CATEGORIES,
  INITIAL_DISCOUNTS,
  INITIAL_LEGAL_PAGES,
  INITIAL_PAYMENT_METHODS,
  INITIAL_PAYMENT_PROVIDERS,
  INITIAL_PRODUCTS,
  INITIAL_SHIPPING_ZONES,
} from '@/lib/catalog-data';
import {
  DEFAULT_BRANCH_ID,
  INITIAL_BRANCHES,
} from '@/lib/tenant-data';
import type {
  BranchRecord,
  BusinessProfile,
  CartItem,
  Category,
  DiscountRule,
  LegalPage,
  PaymentMethodOption,
  PaymentProviderConfig,
  Product,
  ShippingZone,
} from '@/lib/types';

interface StoreContextValue {
  businessProfile: BusinessProfile;
  branches: BranchRecord[];
  activeBranchId: string;
  categories: Category[];
  products: Product[];
  shippingZones: ShippingZone[];
  discounts: DiscountRule[];
  paymentProviders: PaymentProviderConfig[];
  paymentMethods: PaymentMethodOption[];
  legalPages: LegalPage[];
  cart: CartItem[];
  cartOpen: boolean;
  cartCount: number;
  cartSubtotalIdr: number;
  toastMessage: string | null;
  setActiveBranchId: (branchId: string) => void;
  setCartOpen: (open: boolean) => void;
  addToCart: (item: CartItem) => void;
  updateCartQty: (productId: string, variantLabel: string, qty: number) => void;
  removeFromCart: (productId: string, variantLabel: string) => void;
  clearCart: () => void;
  refreshCatalog: () => Promise<void>;
  setLocalProducts: (items: Product[]) => void;
  setLocalBranches: (branches: BranchRecord[]) => void;
  setLocalBusinessProfile: (profile: BusinessProfile) => void;
  setLocalPaymentProviders: (providers: PaymentProviderConfig[]) => void;
  setLocalPaymentMethods: (methods: PaymentMethodOption[]) => void;
  setLocalShippingZones: (zones: ShippingZone[]) => void;
  setLocalLegalPages: (pages: LegalPage[]) => void;
  showToast: (msg: string) => void;
}

const CART_STORAGE_KEY = 'wds_cart_v2';
const BRANCH_STORAGE_KEY = 'wds_branch_v3';

const StoreContext = createContext<StoreContextValue | null>(null);

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(INITIAL_BUSINESS_PROFILE);
  const [branches, setBranches] = useState<BranchRecord[]>(INITIAL_BRANCHES);
  const [activeBranchId, setActiveBranchId] = useState<string>(DEFAULT_BRANCH_ID);
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>(INITIAL_SHIPPING_ZONES);
  const [discounts] = useState<DiscountRule[]>(INITIAL_DISCOUNTS);
  const [paymentProviders, setPaymentProviders] =
    useState<PaymentProviderConfig[]>(INITIAL_PAYMENT_PROVIDERS);
  const [paymentMethods, setPaymentMethods] =
    useState<PaymentMethodOption[]>(INITIAL_PAYMENT_METHODS);
  const [legalPages, setLegalPages] = useState<LegalPage[]>(INITIAL_LEGAL_PAGES);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Hydrate persisted cart and branch selection safely on client
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(CART_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as CartItem[];
          if (Array.isArray(parsed)) {
            setCart(parsed);
          }
        }
        const savedBranch = window.localStorage.getItem(BRANCH_STORAGE_KEY);
        if (savedBranch && savedBranch.trim()) {
          setActiveBranchId(savedBranch.trim());
        }
      } catch {
        // ignore storage parse error
      } finally {
        setCartHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!cartHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore quota error
    }
  }, [cart, cartHydrated]);

  useEffect(() => {
    if (!cartHydrated) return;
    try {
      window.localStorage.setItem(BRANCH_STORAGE_KEY, activeBranchId);
    } catch {
      // ignore quota error
    }
  }, [activeBranchId, cartHydrated]);

  const refreshCatalog = useCallback(async () => {
    try {
      const [profileSnap, prodSnap, catSnap, zoneSnap, legalSnap, branchSnap] = await Promise.all([
        getDoc(doc(db, 'business_profiles', 'main')),
        getDocs(query(collection(db, 'products'), where('active', '==', true), limit(50))),
        getDocs(query(collection(db, 'categories'), limit(20))),
        getDocs(query(collection(db, 'shipping_zones'), limit(20))),
        getDocs(query(collection(db, 'legal_pages'), limit(10))),
        getDocs(query(collection(db, 'branches'), limit(20))),
      ]);

      if (profileSnap.exists()) {
        const p = profileSnap.data() as BusinessProfile;
        setBusinessProfile((prev) => ({ ...prev, ...p }));
      }

      if (!branchSnap.empty) {
        const fsBranches: BranchRecord[] = branchSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            tenant_id: String(data.tenant_id || 'wds-tenant'),
            branch_id: String(data.branch_id || d.id),
            code: String(data.code || d.id),
            name: String(data.name || ''),
            address: String(data.address || ''),
            phone: String(data.phone || ''),
            openHours: String(data.openHours || ''),
            status: (data.status === 'active' || data.status === 'inactive' ? data.status : 'planned'),
            isPrimary: Boolean(data.isPrimary),
            acceptsOnlineOrders: Boolean(data.acceptsOnlineOrders),
            updatedAt: '2026-12-31T00:00:00.000Z',
          };
        });
        setBranches(fsBranches);
      }

      if (!prodSnap.empty) {
        const loaded: Product[] = prodSnap.docs.map((d) => {
          const data = d.data();
          const fallback = INITIAL_PRODUCTS.find((item) => item.id === d.id);
          return {
            id: d.id,
            slug: String(data.slug || d.id),
            name: String(data.name || ''),
            categoryId: String(data.categoryId || 'cat-grilled'),
            description: String(data.description || ''),
            priceIdr: Number(data.priceIdr || 0),
            stock: Number(data.stock || 0),
            unit: String(data.unit || 'porsi'),
            imageUrl: String(data.imageUrl || fallback?.imageUrl || '/images/bakso_bakar_skewer.jpg'),
            featured: Boolean(data.featured),
            active: Boolean(data.active),
            isFrozen: Boolean(data.isFrozen),
            variants: fallback?.variants,
          };
        });
        setProducts(loaded);
      }

      if (!catSnap.empty) {
        setCategories(
          catSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
            .sort((a, b) => a.sortOrder - b.sortOrder)
        );
      }

      if (!zoneSnap.empty) {
        setShippingZones(
          zoneSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShippingZone, 'id'>) }))
        );
      }

      if (!legalSnap.empty) {
        setLegalPages(
          legalSnap.docs.map((d) => {
            const data = d.data();
            return {
              slug: String(data.slug || d.id),
              title: String(data.title || ''),
              body: String(data.body || ''),
              updatedAt: '2026-12-31',
            };
          })
        );
      }
    } catch {
      // Gracefully keep bundled catalog defaults before Firestore is seeded
    }

    // Fetch live runtime active branches and non-secret provider readiness from server routes
    try {
      const [provRes, branchRes] = await Promise.all([
        fetch('/api/payments/providers', { cache: 'no-store' }),
        fetch('/api/v1/branches', { cache: 'no-store' }),
      ]);
      if (provRes.ok) {
        const data = (await provRes.json()) as {
          providers?: PaymentProviderConfig[];
          methods?: PaymentMethodOption[];
        };
        if (data.providers?.length) setPaymentProviders(data.providers);
        if (data.methods?.length) setPaymentMethods(data.methods);
      }
      if (branchRes.ok) {
        const bData = (await branchRes.json()) as { branches?: BranchRecord[] };
        if (bData.branches?.length) {
          setBranches((prev) => {
            const map = new Map(prev.map((b) => [b.branch_id, b]));
            bData.branches!.forEach((rb) => map.set(rb.branch_id, rb));
            return Array.from(map.values());
          });
        }
      }
    } catch {
      // keep initial provider and branch definitions
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshCatalog();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshCatalog]);

  const addToCart = useCallback(
    (incoming: CartItem) => {
      setCart((prev) => {
        const idx = prev.findIndex(
          (item) =>
            item.productId === incoming.productId &&
            item.variantLabel === incoming.variantLabel
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            quantity: Math.min(99, next[idx].quantity + incoming.quantity),
          };
          return next;
        }
        return [...prev, incoming];
      });
      showToast(`${incoming.name} added to bag`);
    },
    [showToast]
  );

  const updateCartQty = useCallback((productId: string, variantLabel: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) =>
        prev.filter((i) => !(i.productId === productId && i.variantLabel === variantLabel))
      );
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.productId === productId && i.variantLabel === variantLabel
          ? { ...i, quantity: Math.min(99, qty) }
          : i
      )
    );
  }, []);

  const removeFromCart = useCallback((productId: string, variantLabel: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variantLabel === variantLabel))
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotalIdr = cart.reduce((sum, item) => sum + item.unitPriceIdr * item.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        businessProfile,
        branches,
        activeBranchId,
        categories,
        products,
        shippingZones,
        discounts,
        paymentProviders,
        paymentMethods,
        legalPages,
        cart,
        cartOpen,
        cartCount,
        cartSubtotalIdr,
        toastMessage,
        setActiveBranchId,
        setCartOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        refreshCatalog,
        setLocalProducts: setProducts,
        setLocalBranches: setBranches,
        setLocalBusinessProfile: setBusinessProfile,
        setLocalPaymentProviders: setPaymentProviders,
        setLocalPaymentMethods: setPaymentMethods,
        setLocalShippingZones: setShippingZones,
        setLocalLegalPages: setLegalPages,
        showToast,
      }}
    >
      {children}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 text-white text-sm font-medium px-5 py-2.5 rounded-lg shadow-lg whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}
    </StoreContext.Provider>
  );
}
