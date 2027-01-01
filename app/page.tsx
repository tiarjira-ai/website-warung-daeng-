'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin, MessageCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { ProductCard } from '@/components/ProductCard';
import { useStore } from '@/components/StoreProvider';

export default function HomePage() {
  const { businessProfile, categories, products } = useStore();
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const visibleProducts = useMemo(() => {
    const base =
      activeCategory === 'all'
        ? products.filter((p) => p.featured)
        : products.filter((p) => p.categoryId === activeCategory);
    return base.slice(0, 6);
  }, [activeCategory, products]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    categories.forEach((c) => {
      map[c.id] = c.name;
    });
    return map;
  }, [categories]);

  const waDigits = businessProfile.whatsapp.replace(/^0/, '').replace(/\D/g, '');

  return (
    <div>
      {/* Section 1: Editorial Split Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-14 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col justify-center space-y-6"
          >
            <p className="text-xs font-medium text-amber-800 tracking-wide">
              Cikke&apos;e, Jl. Salotungo · Soppeng, Sulawesi Selatan
            </p>

            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-zinc-900 leading-[1.08]">
              {businessProfile.name}
            </h1>

            <p className="text-base sm:text-lg text-zinc-600 leading-relaxed max-w-md">
              {businessProfile.tagline} Bakar segar sesuai pesanan, kemasan frozen higienis untuk stok rumah, dan minuman Pop Ice dingin.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/menu"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 transition-colors whitespace-nowrap"
              >
                <span>Order Menu</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href={`https://wa.me/62${waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium border border-zinc-300 text-zinc-800 bg-white rounded-lg hover:border-zinc-900 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>
            </div>

            <div className="pt-4 border-t border-zinc-200 grid grid-cols-3 gap-4 text-left">
              <div>
                <p className="font-mono text-lg font-semibold text-zinc-900 tabular-nums">16</p>
                <p className="text-xs text-zinc-500">Menu items</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-zinc-900 tabular-nums">Rp7k</p>
                <p className="text-xs text-zinc-500">Starting price</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-zinc-900 tabular-nums">10–22</p>
                <p className="text-xs text-zinc-500">Open WITA</p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-zinc-900 min-h-[300px] lg:min-h-[440px]"
          >
            <img
              src="/images/hero_warung_spread.jpg"
              alt="Bakso bakar, tahu bakar, sosis bakar, and chilled Pop Ice drinks served by Warung Daeng Soppeng"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-2 text-white">
              <p className="text-sm font-medium">
                Bakso Bakar · Pentol Telur · Tahu Bakso · Pop Ice
              </p>
              <p className="text-xs text-white/85">Pickup &amp; local delivery Soppeng</p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Featured Collection Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-zinc-200">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
              Featured Menu
            </h2>
            <p className="text-sm text-zinc-600 max-w-lg">
              Pilihan terlaris setiap hari — dari tusuk bakar bumbu karamel hingga kemasan beku siap simpan.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter menu categories"
            className="inline-flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg overflow-x-auto max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'all'}
              onClick={() => setActiveCategory('all')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Best Sellers
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              categoryName={categoryNameMap[product.categoryId]}
            />
          ))}
        </div>

        <div className="mt-10 flex justify-center">
          <Link
            href="/menu"
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold border border-zinc-300 bg-white text-zinc-900 rounded-lg hover:border-zinc-900 transition-colors"
          >
            <span>View All {products.length} Products</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Section 3: How to Order & Outlet Information */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-zinc-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
                Simple Ordering &amp; Payment Flow
              </h2>
              <p className="text-sm text-zinc-600 max-w-xl">
                Guest checkout is enabled — no account required. Order totals and payment channels are validated on the server before confirmation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
              <div className="space-y-2 pt-4 border-t border-zinc-200">
                <p className="font-mono text-xs text-amber-800">01</p>
                <h3 className="font-display text-base font-semibold text-zinc-900">Select Menu</h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Choose grilled skewers, frozen packs, or Pop Ice flavors with optional spice levels.
                </p>
              </div>
              <div className="space-y-2 pt-4 border-t border-zinc-200">
                <p className="font-mono text-xs text-amber-800">02</p>
                <h3 className="font-display text-base font-semibold text-zinc-900">Pickup or Delivery</h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Collect free at Cikke&apos;e outlet or choose your Soppeng local delivery zone.
                </p>
              </div>
              <div className="space-y-2 pt-4 border-t border-zinc-200">
                <p className="font-mono text-xs text-amber-800">03</p>
                <h3 className="font-display text-base font-semibold text-zinc-900">Verified Payment</h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Pay via active payment provider or Manual Transfer verified by our staff before preparation.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-900">
                    Visit Our Outlet
                  </h3>
                  <p className="text-sm text-zinc-600 mt-1 leading-relaxed">
                    {businessProfile.address}
                  </p>
                </div>
              </div>
              <div className="pt-4 border-t border-zinc-100 space-y-1.5 text-sm text-zinc-600">
                <p><span className="font-medium text-zinc-900">Hours:</span> {businessProfile.openHours}</p>
                <p><span className="font-medium text-zinc-900">WhatsApp:</span> {businessProfile.whatsapp}</p>
                <p><span className="font-medium text-zinc-900">Email:</span> {businessProfile.email}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/contact"
                className="px-4 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors"
              >
                Contact Details
              </Link>
              <Link
                href="/track"
                className="px-4 py-2.5 text-sm font-medium border border-zinc-300 text-zinc-800 rounded-lg hover:border-zinc-900 transition-colors"
              >
                Track an Order
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
