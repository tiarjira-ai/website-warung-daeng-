'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  MessageCircle,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '@/components/FirebaseProvider';
import { useStore } from '@/components/StoreProvider';
import { formatIdr, PAYMENT_METHOD_GROUPS } from '@/lib/catalog-data';
import { db } from '@/lib/firebase';
import type {
  OrderMethod,
  OrderRecord,
  PaymentAttemptRecord,
  PaymentMethodGroup,
} from '@/lib/types';

interface ServerSummary {
  tenant_id?: string;
  branch_id?: string;
  branchName?: string;
  subtotalIdr: number;
  shippingIdr: number;
  discountIdr: number;
  feeIdr: number;
  totalIdr: number;
  appliedDiscountCode?: string;
  paymentProvider: string;
  paymentMethodLabel: string;
}

export default function CheckoutPage() {
  const { user } = useAuth();
  const {
    businessProfile,
    branches,
    activeBranchId,
    setActiveBranchId,
    cart,
    shippingZones,
    paymentProviders,
    paymentMethods,
    clearCart,
    showToast,
  } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [orderMethod, setOrderMethod] = useState<OrderMethod>('pickup');
  const [shippingZoneId, setShippingZoneId] = useState(shippingZones[0]?.id || 'zone-salotungo');
  const [discountInput, setDiscountInput] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState('');
  const [selectedMethodCode, setSelectedMethodCode] = useState('manual_bank_transfer');
  const [summary, setSummary] = useState<ServerSummary | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>('');

  // Post-order payment instruction state
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [createdAttempt, setCreatedAttempt] = useState<PaymentAttemptRecord | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const effectiveName = customerName || user?.displayName || '';
  const effectiveEmail = customerEmail || user?.email || '';

  const onlineBranches = useMemo(
    () => branches.filter((b) => b.status === 'active' && b.acceptsOnlineOrders),
    [branches]
  );

  const selectedBranch = useMemo(
    () => onlineBranches.find((b) => b.branch_id === activeBranchId) || onlineBranches[0],
    [onlineBranches, activeBranchId]
  );

  const effectiveBranchId = selectedBranch?.branch_id || activeBranchId;

  const activeProviderIds = useMemo(
    () => new Set(paymentProviders.filter((p) => p.enabled).map((p) => p.providerId)),
    [paymentProviders]
  );

  const groupedMethods = useMemo(() => {
    const groups: Record<PaymentMethodGroup, typeof paymentMethods> = {
      QRIS: [],
      'Virtual Account': [],
      'E-Wallet': [],
      'Bank Transfer': [],
      'Card Payment': [],
      'Retail Payment': [],
      'Manual Transfer': [],
    };
    paymentMethods
      .filter((m) => m.active && activeProviderIds.has(m.providerId))
      .forEach((m) => {
        groups[m.group].push(m);
      });
    return groups;
  }, [paymentMethods, activeProviderIds]);

  // Re-validate order totals on the server whenever cart/shipping/promo/payment changes
  useEffect(() => {
    if (cart.length === 0 || createdOrder) return;
    const controller = new AbortController();

    async function runCalc() {
      setCalcError(null);
      try {
        const res = await fetch('/api/orders/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            items: cart.map((c) => ({
              productId: c.productId,
              variantLabel: c.variantLabel,
              quantity: c.quantity,
            })),
            branchId: effectiveBranchId,
            orderMethod,
            shippingZoneId: orderMethod === 'delivery' ? shippingZoneId : undefined,
            discountCode: appliedDiscount || undefined,
            paymentMethodCode: selectedMethodCode,
          }),
        });
        const data = (await res.json()) as { summary?: ServerSummary; error?: string };
        if (!res.ok || !data.summary) {
          setCalcError(data.error || 'Could not validate total on server.');
          setSummary(null);
          return;
        }
        setSummary(data.summary);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setCalcError('Network error while calculating total.');
        }
      }
    }

    void runCalc();
    return () => controller.abort();
  }, [cart, effectiveBranchId, orderMethod, shippingZoneId, appliedDiscount, selectedMethodCode, createdOrder]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);

    try {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }
      const res = await fetch('/api/payments/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          customerName: effectiveName,
          customerPhone,
          customerEmail: effectiveEmail,
          customerAddress:
            orderMethod === 'delivery'
              ? customerAddress
              : `Pickup at ${selectedBranch?.address || "Cikke'e, Jl. Salotungo"}`,
          orderMethod,
          branchId: effectiveBranchId,
          shippingZoneId: orderMethod === 'delivery' ? shippingZoneId : undefined,
          discountCode: appliedDiscount || undefined,
          paymentMethodCode: selectedMethodCode,
          ownerUid: user?.uid,
          items: cart.map((c) => ({
            productId: c.productId,
            variantLabel: c.variantLabel,
            quantity: c.quantity,
          })),
        }),
      });

      const data = (await res.json()) as {
        order?: OrderRecord;
        paymentAttempt?: PaymentAttemptRecord;
        error?: string;
      };

      if (!res.ok || !data.order || !data.paymentAttempt) {
        setSubmitError(data.error || 'Order creation failed. Please review your details.');
        return;
      }

      // If signed in with verified account, mirror order under user's protected Firestore path
      if (user?.uid && user.emailVerified) {
        try {
          await setDoc(doc(db, 'orders', data.order.id), {
            tenant_id: data.order.tenant_id,
            branch_id: data.order.branch_id,
            orderCode: data.order.orderCode,
            ownerUid: user.uid,
            source: 'website',
            customerName: data.order.customerName,
            customerPhone: data.order.customerPhone,
            customerEmail: data.order.customerEmail,
            customerAddress: data.order.customerAddress,
            orderMethod: data.order.orderMethod,
            shippingZoneId: data.order.shippingZoneId || '',
            subtotalIdr: data.order.subtotalIdr,
            shippingIdr: data.order.shippingIdr,
            discountIdr: data.order.discountIdr,
            feeIdr: data.order.feeIdr,
            totalIdr: data.order.totalIdr,
            paymentStatus: 'pending',
            fulfillmentStatus: 'awaiting_payment',
            paymentProvider: data.order.paymentProvider,
            paymentMethod: data.order.paymentMethod,
            activeAttemptId: data.order.activeAttemptId,
            itemCount: data.order.items.reduce((s, i) => s + i.quantity, 0),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Keep server order confirmation accessible even if Firestore mirror skips
        }
      }

      setCreatedOrder(data.order);
      setCreatedAttempt(data.paymentAttempt);
      clearCart();
    } catch {
      setSubmitError('Unable to reach server checkout endpoint. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!createdOrder) return;
    setCheckingStatus(true);
    try {
      const last4 = createdOrder.customerPhone.replace(/\D/g, '').slice(-4);
      const res = await fetch(
        `/api/payments/status?orderCode=${encodeURIComponent(createdOrder.orderCode)}&phoneLast4=${encodeURIComponent(last4)}`
      );
      const data = (await res.json()) as {
        order?: Partial<OrderRecord>;
        paymentAttempt?: PaymentAttemptRecord;
      };
      if (res.ok && data.order) {
        setCreatedOrder((prev) => (prev ? { ...prev, ...data.order } : prev));
        if (data.paymentAttempt) setCreatedAttempt(data.paymentAttempt);
        showToast('Status refreshed from server');
      }
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleCancelAttempt = async () => {
    if (!createdOrder || !createdAttempt) return;
    setCancelling(true);
    try {
      const last4 = createdOrder.customerPhone.replace(/\D/g, '').slice(-4);
      const res = await fetch('/api/payments/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId: createdAttempt.attemptId,
          orderCode: createdOrder.orderCode,
          phoneLast4: last4,
        }),
      });
      const data = (await res.json()) as {
        order?: OrderRecord;
        paymentAttempt?: PaymentAttemptRecord;
        error?: string;
      };
      if (res.ok && data.order && data.paymentAttempt) {
        setCreatedOrder(data.order);
        setCreatedAttempt(data.paymentAttempt);
        showToast('Order payment attempt cancelled');
      } else {
        showToast(data.error || 'Could not cancel order');
      }
    } finally {
      setCancelling(false);
    }
  };

  // Post-order Payment Instructions View
  if (createdOrder && createdAttempt) {
    const waDigits = businessProfile.whatsapp.replace(/^0/, '').replace(/\D/g, '');
    const waMessage = encodeURIComponent(
      `Halo Warung Daeng Soppeng, saya ingin konfirmasi pesanan ${createdOrder.orderCode} sejumlah ${formatIdr(createdOrder.totalIdr)} (${createdOrder.paymentMethodLabel}).`
    );

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-6">
            <div className="space-y-1">
              <p className="text-xs font-medium text-amber-800">
                Order Created · Awaiting Payment Verification
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900">
                {createdOrder.orderCode}
              </h1>
              <p className="text-sm text-zinc-500">
                Payment Status: <span className="font-semibold text-zinc-900 uppercase">{createdOrder.paymentStatus}</span>
                {' · '}
                Fulfillment: <span className="font-semibold text-zinc-900">{createdOrder.fulfillmentStatus.replace(/_/g, ' ')}</span>
                {createdOrder.branchName ? ` · ${createdOrder.branchName}` : ''}
              </p>
            </div>
            <CheckCircle2 className="w-7 h-7 text-amber-700 shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-stone-50 border border-zinc-200 rounded-xl p-4">
            <div>
              <p className="text-xs text-zinc-500">Reference Code</p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="font-mono font-semibold text-zinc-900">
                  {createdAttempt.paymentInstructions.referenceCode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(createdAttempt.paymentInstructions.referenceCode);
                    showToast('Reference copied');
                  }}
                  aria-label="Copy reference code"
                  className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Total Due (Server Verified)</p>
              <p className="font-mono font-semibold text-lg text-zinc-900 tabular-nums mt-0.5">
                {formatIdr(createdOrder.totalIdr)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Provider &amp; Method</p>
              <p className="font-medium text-zinc-900 mt-0.5">
                {createdAttempt.provider.toUpperCase()} · {createdAttempt.paymentMethodLabel}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Expires At</p>
              <p className="font-mono text-zinc-800 mt-0.5 text-xs" suppressHydrationWarning>
                {new Intl.DateTimeFormat('id-ID', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: 'Asia/Makassar',
                }).format(new Date(createdAttempt.expiresAt))} WITA
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-zinc-900">
              {createdAttempt.paymentInstructions.title}
            </h2>
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
              {createdAttempt.paymentInstructions.caveat}
            </p>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-zinc-700 leading-relaxed">
              {createdAttempt.paymentInstructions.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="flex flex-wrap gap-3 pt-4 border-t border-zinc-200">
            <a
              href={`https://wa.me/62${waDigits}?text=${waMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Confirm via WhatsApp
            </a>
            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={checkingStatus}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-zinc-300 bg-white text-zinc-900 rounded-lg hover:border-zinc-900 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${checkingStatus ? 'animate-spin' : ''}`} />
              Check Payment Status
            </button>
            {createdOrder.paymentStatus === 'pending' && (
              <button
                type="button"
                onClick={handleCancelAttempt}
                disabled={cancelling}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-red-700 border border-red-200 bg-white rounded-lg hover:bg-red-50 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                Cancel Order
              </button>
            )}
          </div>
        </div>

        <div className="text-center">
          <Link href="/menu" className="text-sm font-medium text-zinc-600 hover:text-zinc-900">
            Back to Menu
          </Link>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <ShoppingBag className="w-10 h-10 text-zinc-300 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-zinc-900">Your bag is empty</h1>
        <p className="text-sm text-zinc-600">
          Add products from the Warung Daeng Soppeng menu before checking out.
        </p>
        <Link
          href="/menu"
          className="inline-flex px-6 py-3 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800"
        >
          Browse Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8 space-y-1">
        <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-900">
          Checkout
        </h1>
        <p className="text-sm text-zinc-600">
          Guest checkout enabled. All prices, shipping, discounts, and fees are validated independently by the server.
        </p>
      </div>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Customer, Order Method, Payment */}
        <div className="lg:col-span-7 space-y-8">
          <section className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-zinc-900">
              1. Customer Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name *</label>
                <input
                  required
                  type="text"
                  value={effectiveName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nama lengkap"
                  className="w-full px-3 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">WhatsApp Number *</label>
                <input
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="w-full px-3 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Email (optional)</label>
              <input
                type="email"
                value={effectiveEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="email@example.com"
                className="w-full px-3 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
              />
            </div>
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-zinc-900">
              2. Branch, Pickup or Local Delivery
            </h2>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Fulfillment Branch *
              </label>
              <select
                value={effectiveBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
              >
                {onlineBranches.map((branch) => (
                  <option key={branch.branch_id} value={branch.branch_id}>
                    {branch.name} — {branch.address}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setOrderMethod('pickup')}
                className={`p-3.5 text-left rounded-xl border transition-colors cursor-pointer ${
                  orderMethod === 'pickup'
                    ? 'border-amber-700 bg-amber-50'
                    : 'border-zinc-200 hover:border-zinc-400'
                }`}
              >
                <p className="text-sm font-semibold text-zinc-900">Outlet Pickup</p>
                <p className="text-xs text-zinc-500 mt-0.5 truncate">
                  Free · {selectedBranch?.code || 'WDS-SPG-01'}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setOrderMethod('delivery')}
                className={`p-3.5 text-left rounded-xl border transition-colors cursor-pointer ${
                  orderMethod === 'delivery'
                    ? 'border-amber-700 bg-amber-50'
                    : 'border-zinc-200 hover:border-zinc-400'
                }`}
              >
                <p className="text-sm font-semibold text-zinc-900">Local Delivery</p>
                <p className="text-xs text-zinc-500 mt-0.5">Soppeng zones</p>
              </button>
            </div>

            {orderMethod === 'delivery' && (
              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Delivery Zone *</label>
                  <select
                    value={shippingZoneId}
                    onChange={(e) => setShippingZoneId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
                  >
                    {shippingZones.filter((z) => z.active).map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name} — {formatIdr(zone.feeIdr)} ({zone.estimatedTime})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Full Delivery Address *</label>
                  <textarea
                    required
                    rows={2}
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Jalan, nomor rumah, patokan di Soppeng"
                    className="w-full px-3 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
                  />
                </div>
              </div>
            )}
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-900">
                3. Select Payment Method
              </h2>
              <p className="text-xs text-zinc-500 mt-1">
                Every option maps directly to its payment provider. Unconfigured gateways remain in honest sandbox preview mode until merchant credentials are installed.
              </p>
            </div>

            <div className="space-y-5">
              {PAYMENT_METHOD_GROUPS.map((group) => {
                const items = groupedMethods[group];
                if (!items || items.length === 0) return null;
                return (
                  <div key={group} className="space-y-2">
                    <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
                      {group}
                    </h3>
                    <div className="space-y-2">
                      {items.map((method) => {
                        const provider = paymentProviders.find(
                          (p) => p.providerId === method.providerId
                        );
                        const selected = selectedMethodCode === method.code;
                        return (
                          <button
                            key={method.id}
                            type="button"
                            onClick={() => setSelectedMethodCode(method.code)}
                            className={`w-full p-3.5 text-left rounded-xl border flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                              selected
                                ? 'border-amber-700 bg-amber-50'
                                : 'border-zinc-200 hover:border-zinc-400'
                            }`}
                          >
                            <div>
                              <p className="text-sm font-medium text-zinc-900">{method.label}</p>
                              <p className="text-xs text-zinc-500 mt-0.5">
                                {provider?.displayName || method.providerId}
                                {' · '}
                                {provider?.integrationState === 'manual_active'
                                  ? 'Active'
                                  : provider?.integrationState === 'env_detected'
                                    ? 'Configured'
                                    : 'Sandbox / Pending Key'}
                              </p>
                            </div>
                            <span className="font-mono text-xs text-zinc-700 tabular-nums shrink-0">
                              {method.feeIdr === 0 ? 'Free' : `+${formatIdr(method.feeIdr)}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-zinc-200 rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-zinc-900">
            Order Summary
          </h2>

          <ul className="divide-y divide-zinc-100 text-sm">
            {cart.map((item) => (
              <li key={`${item.productId}-${item.variantLabel}`} className="py-2.5 flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-zinc-900 truncate">
                    {item.name} × {item.quantity}
                  </p>
                  <p className="text-xs text-zinc-500">{item.variantLabel}</p>
                </div>
                <span className="font-mono tabular-nums text-zinc-800 shrink-0">
                  {formatIdr(item.unitPriceIdr * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="pt-3 border-t border-zinc-200 space-y-2">
            <label className="block text-xs font-medium text-zinc-700">
              Promo Code (try HEMAT10 or DAENG5K)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value.toUpperCase())}
                placeholder="HEMAT10"
                className="flex-1 px-3 py-2 text-sm font-mono uppercase border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
              />
              <button
                type="button"
                onClick={() => setAppliedDiscount(discountInput.trim().toUpperCase())}
                className="px-4 py-2 text-xs font-semibold bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 cursor-pointer"
              >
                Apply
              </button>
            </div>
            {calcError && (
              <p className="text-xs text-red-700 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {calcError}
              </p>
            )}
          </div>

          {summary && (
            <div className="pt-4 border-t border-zinc-200 space-y-2 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatIdr(summary.subtotalIdr)}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Shipping</span>
                <span className="font-mono tabular-nums">
                  {summary.shippingIdr === 0 ? 'Free' : formatIdr(summary.shippingIdr)}
                </span>
              </div>
              {summary.discountIdr > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount ({summary.appliedDiscountCode})</span>
                  <span className="font-mono tabular-nums">-{formatIdr(summary.discountIdr)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>Payment Fee</span>
                <span className="font-mono tabular-nums">
                  {summary.feeIdr === 0 ? 'Free' : formatIdr(summary.feeIdr)}
                </span>
              </div>
              <div className="flex justify-between pt-3 border-t border-zinc-200 text-base font-semibold text-zinc-900">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatIdr(summary.totalIdr)}</span>
              </div>
            </div>
          )}

          {submitError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !summary}
            className="w-full py-3.5 px-4 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 disabled:bg-zinc-300 disabled:text-zinc-500 transition-colors cursor-pointer"
          >
            {submitting ? 'Creating Order...' : 'Place Order & Get Payment Instructions'}
          </button>

          <p className="text-xs text-zinc-500 leading-relaxed">
            By placing an order, you agree to our{' '}
            <Link href="/legal/terms-and-conditions" className="underline hover:text-zinc-900">
              Terms &amp; Conditions
            </Link>{' '}
            and{' '}
            <Link href="/legal/refund-policy" className="underline hover:text-zinc-900">
              Refund Policy
            </Link>.
          </p>
        </aside>
      </form>
    </div>
  );
}
