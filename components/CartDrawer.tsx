'use client';

import React from 'react';
import Link from 'next/link';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatIdr } from '@/lib/catalog-data';
import { useStore } from './StoreProvider';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    cartSubtotalIdr,
    setCartOpen,
    updateCartQty,
    removeFromCart,
  } = useStore();

  return (
    <AnimatePresence>
      {cartOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setCartOpen(false)}
            className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[1px]"
            aria-hidden="true"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Shopping Bag"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-md bg-white border-l border-zinc-200 flex flex-col"
          >
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-zinc-900">
                Your Bag
              </h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close bag"
                className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
                  <ShoppingBag className="w-10 h-10 text-zinc-300" />
                  <div className="space-y-1">
                    <p className="font-medium text-zinc-900">Your bag is empty</p>
                    <p className="text-sm text-zinc-500">
                      Add Bakso Bakar, frozen packs, or chilled Pop Ice to begin ordering.
                    </p>
                  </div>
                  <Link
                    href="/menu"
                    onClick={() => setCartOpen(false)}
                    className="px-5 py-2.5 text-sm font-medium bg-amber-700 text-white rounded-lg hover:bg-amber-800 transition-colors"
                  >
                    Browse Menu
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-zinc-200">
                  {cart.map((item) => (
                    <li key={`${item.productId}-${item.variantLabel}`} className="py-4 flex gap-4">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-lg object-cover bg-stone-100 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={`/menu/${item.slug}`}
                              onClick={() => setCartOpen(false)}
                              className="font-medium text-sm text-zinc-900 hover:text-amber-700 block truncate"
                            >
                              {item.name}
                            </Link>
                            <p className="text-xs text-zinc-500 mt-0.5">
                              {item.variantLabel}
                              {item.isFrozen ? ' · Frozen' : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.productId, item.variantLabel)}
                            aria-label={`Remove ${item.name}`}
                            className="p-1 text-zinc-400 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(item.productId, item.variantLabel, item.quantity - 1)
                              }
                              aria-label="Decrease quantity"
                              className="w-8 h-8 flex items-center justify-center text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-sm font-mono tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(item.productId, item.variantLabel, item.quantity + 1)
                              }
                              aria-label="Increase quantity"
                              className="w-8 h-8 flex items-center justify-center text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="font-mono text-sm font-medium text-zinc-900 tabular-nums">
                            {formatIdr(item.unitPriceIdr * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-6 border-t border-zinc-200 bg-stone-50 space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-600">Estimated Subtotal</span>
                  <span className="font-mono font-semibold text-base text-zinc-900 tabular-nums">
                    {formatIdr(cartSubtotalIdr)}
                  </span>
                </div>
                <p className="text-xs text-zinc-500">
                  Final shipping, promo codes, and payment fees are verified on the server at checkout.
                </p>
                <Link
                  href="/checkout"
                  onClick={() => setCartOpen(false)}
                  className="block w-full text-center py-3 px-4 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 transition-colors"
                >
                  Proceed to Checkout
                </Link>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
