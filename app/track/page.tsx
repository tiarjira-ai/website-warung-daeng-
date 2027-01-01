'use client';

import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { Search } from 'lucide-react';
import { useAuth } from '@/components/FirebaseProvider';
import { formatIdr } from '@/lib/catalog-data';
import { db } from '@/lib/firebase';
import type { OrderRecord } from '@/lib/types';

export default function TrackOrderPage() {
  const { user, authReady, signInWithGoogle } = useAuth();
  const [orderCode, setOrderCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [foundOrder, setFoundOrder] = useState<Partial<OrderRecord> | null>(null);
  const [myOrders, setMyOrders] = useState<Partial<OrderRecord>[]>([]);

  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const uid = user.uid;
    async function loadMyOrders() {
      try {
        const q = query(
          collection(db, 'orders'),
          where('ownerUid', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(20)
        );
        const snap = await getDocs(q);
        setMyOrders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Partial<OrderRecord>),
          }))
        );
      } catch {
        // Ignore if index not deployed yet or empty
      }
    }
    void loadMyOrders();
  }, [authReady, user?.uid]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFoundOrder(null);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/payments/status?orderCode=${encodeURIComponent(orderCode.trim().toUpperCase())}&phoneLast4=${encodeURIComponent(phoneLast4.trim())}`
      );
      const data = (await res.json()) as { order?: Partial<OrderRecord>; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error || 'Order not found.');
        return;
      }
      setFoundOrder(data.order);
    } catch {
      setError('Unable to check order status right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-900">
          Track Your Order
        </h1>
        <p className="text-sm text-zinc-600">
          Payment status and fulfillment status are tracked independently for accuracy.
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Order Code</label>
            <input
              required
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
              placeholder="WDS-261231-ABCD"
              className="w-full px-3 py-2.5 text-sm font-mono uppercase border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Last 4 Digits of WhatsApp
            </label>
            <input
              required
              type="text"
              maxLength={4}
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, ''))}
              placeholder="6403"
              className="w-full px-3 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-amber-700"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-zinc-900 text-white rounded-lg hover:bg-amber-700 transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4" />
          {loading ? 'Checking...' : 'Check Status'}
        </button>

        {error && <p className="text-sm text-red-700 pt-2">{error}</p>}
      </form>

      {foundOrder && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
            <div>
              <p className="text-xs text-zinc-500">Order Code</p>
              <h2 className="font-mono text-xl font-bold text-zinc-900">{foundOrder.orderCode}</h2>
            </div>
            <div className="text-right text-sm">
              <p className="text-zinc-600">
                Payment: <span className="font-semibold text-zinc-900 uppercase">{foundOrder.paymentStatus}</span>
              </p>
              <p className="text-zinc-600">
                Fulfillment: <span className="font-semibold text-zinc-900 capitalize">{foundOrder.fulfillmentStatus?.replace(/_/g, ' ')}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-zinc-500">Method</p>
              <p className="font-medium capitalize text-zinc-900">{foundOrder.orderMethod}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Provider</p>
              <p className="font-medium uppercase text-zinc-900">{foundOrder.paymentProvider}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Source</p>
              <p className="font-mono text-xs text-zinc-800">{foundOrder.source}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Total</p>
              <p className="font-mono font-semibold text-zinc-900 tabular-nums">
                {formatIdr(foundOrder.totalIdr || 0)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Signed-in Customer Order History */}
      <section className="pt-6 border-t border-zinc-200 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-bold text-zinc-900">Your Order History</h2>
          {!user && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-4 py-2 text-xs font-medium border border-zinc-300 rounded-lg bg-white hover:border-zinc-900 cursor-pointer"
            >
              Sign in with Google
            </button>
          )}
        </div>

        {!user ? (
          <p className="text-sm text-zinc-500">
            Optional: Sign in with Google to view orders saved under your account. Guest checkout remains available anytime.
          </p>
        ) : myOrders.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No saved orders found for {user.email} yet.
          </p>
        ) : (
          <div className="overflow-x-auto bg-white border border-zinc-200 rounded-xl">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-zinc-200 text-xs text-zinc-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order Code</th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 font-medium">Fulfillment</th>
                  <th className="px-4 py-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {myOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="px-4 py-3 font-mono font-medium text-zinc-900">{ord.orderCode}</td>
                    <td className="px-4 py-3 uppercase text-xs text-zinc-700">{ord.paymentStatus}</td>
                    <td className="px-4 py-3 capitalize text-xs text-zinc-700">{ord.fulfillmentStatus?.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 font-mono text-right tabular-nums">{formatIdr(ord.totalIdr || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
