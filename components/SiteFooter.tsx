'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useStore } from './StoreProvider';

export function SiteFooter() {
  const pathname = usePathname();
  const { businessProfile } = useStore();

  if (pathname?.startsWith('/admin')) {
    return null;
  }

  return (
    <footer className="border-t border-zinc-200 bg-white mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-zinc-900">
              {businessProfile.name}
            </h2>
            <p className="text-sm text-zinc-600 max-w-sm leading-relaxed">
              {businessProfile.tagline}
            </p>
            <p className="text-sm text-zinc-500 pt-1">
              {businessProfile.address}
            </p>
            <p className="text-sm text-zinc-500">
              {businessProfile.openHours}
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900">Storefront</h3>
            <ul className="space-y-2 text-sm text-zinc-600">
              <li><Link href="/menu" className="hover:text-zinc-900">Full Menu</Link></li>
              <li><Link href="/about" className="hover:text-zinc-900">About Us</Link></li>
              <li><Link href="/track" className="hover:text-zinc-900">Track Order</Link></li>
              <li><Link href="/contact" className="hover:text-zinc-900">Contact</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900">Policies</h3>
            <ul className="space-y-2 text-sm text-zinc-600">
              <li><Link href="/legal/privacy-policy" className="hover:text-zinc-900">Privacy Policy</Link></li>
              <li><Link href="/legal/terms-and-conditions" className="hover:text-zinc-900">Terms & Conditions</Link></li>
              <li><Link href="/legal/refund-policy" className="hover:text-zinc-900">Refund & Return Policy</Link></li>
              <li><Link href="/legal/shipping-policy" className="hover:text-zinc-900">Shipping Policy</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900">Contact</h3>
            <ul className="space-y-2 text-sm text-zinc-600">
              <li>
                <a
                  href={`https://wa.me/62${businessProfile.whatsapp.replace(/^0/, '').replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-amber-700"
                >
                  WA {businessProfile.whatsapp}
                </a>
              </li>
              <li>
                <a href={`mailto:${businessProfile.email}`} className="hover:text-amber-700 break-all">
                  {businessProfile.email}
                </a>
              </li>
              <li>
                <Link href="/admin" className="hover:text-zinc-900">Staff Admin</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-zinc-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-zinc-500">
          <p suppressHydrationWarning>
            © {new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Makassar' }).format(new Date())} {businessProfile.name}. All rights reserved.
          </p>
          <p>Soppeng, Sulawesi Selatan · Pickup & Local Delivery</p>
        </div>
      </div>
    </footer>
  );
}
