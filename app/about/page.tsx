'use client';

import React from 'react';
import Link from 'next/link';
import { useStore } from '@/components/StoreProvider';

export default function AboutPage() {
  const { businessProfile } = useStore();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <div className="space-y-4">
        <p className="text-xs font-medium text-amber-800">About Us</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900">
          {businessProfile.name}
        </h1>
        <p className="text-lg text-zinc-600 leading-relaxed">
          {businessProfile.tagline} Serving families, students, and local neighbors from {businessProfile.address}.
        </p>
      </div>

      <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-100">
        <img
          src="/images/hero_warung_spread.jpg"
          alt="Warung Daeng Soppeng culinary spread"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>

      <div className="space-y-8 text-zinc-700 leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-zinc-900">Our Story</h2>
          <p className="text-sm sm:text-base">
            Warung Daeng Soppeng started as a neighborhood food and beverage stall focused on freshly grilled snacks—bakso bakar, pentol telur, tahu bakar, sosis bakar, and tahu bakso—paired with chilled blended Pop Ice drinks at honest everyday prices. Responding to local customer requests, we also pack vacuum-sealed frozen bakso and tahu bakso so families can enjoy the same flavors at home.
          </p>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-zinc-200">
          <section className="space-y-2">
            <h2 className="font-display text-xl font-bold text-zinc-900">Vision</h2>
            <p className="text-sm sm:text-base">
              To become a trusted modern neighborhood F&amp;B brand in Soppeng that pairs consistent local taste with convenient, transparent digital ordering and payment systems.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="font-display text-xl font-bold text-zinc-900">Mission</h2>
            <ul className="space-y-2 text-sm sm:text-base list-disc pl-5">
              <li>Prepare every grilled portion fresh to order with clean kitchen standards.</li>
              <li>Offer affordable frozen food packs for households around Soppeng.</li>
              <li>Provide clear pricing, honest order tracking, and convenient pickup or local delivery.</li>
            </ul>
          </section>
        </div>

        <section className="space-y-2 pt-6 border-t border-zinc-200">
          <h2 className="font-display text-xl font-bold text-zinc-900">Product Quality Commitment</h2>
          <p className="text-sm sm:text-base">
            We handle fresh daily ingredients separately from sealed frozen stock, store frozen items chilled until dispatch, and display transparent pricing without hidden charges. Questions or special orders are answered directly by our team via WhatsApp {businessProfile.whatsapp} or email {businessProfile.email}.
          </p>
        </section>
      </div>

      <div className="pt-6">
        <Link
          href="/menu"
          className="inline-flex px-6 py-3 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 transition-colors"
        >
          Explore the Menu
        </Link>
      </div>
    </div>
  );
}
