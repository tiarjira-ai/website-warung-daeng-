'use client';

import React from 'react';
import { Clock, Mail, MapPin, MessageCircle } from 'lucide-react';
import { useStore } from '@/components/StoreProvider';
import { formatIdr } from '@/lib/catalog-data';

export default function ContactPage() {
  const { businessProfile, branches, shippingZones } = useStore();
  const waDigits = businessProfile.whatsapp.replace(/^0/, '').replace(/\D/g, '');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <div className="space-y-3 max-w-2xl">
        <p className="text-xs font-medium text-amber-800">Contact Information</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900">
          Reach {businessProfile.name}
        </h1>
        <p className="text-base text-zinc-600">
          For order inquiries, frozen pack stock checks, manual transfer verification, or customer support, contact our official channels below.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-zinc-900">Outlet Address</h2>
              <p className="text-sm text-zinc-600 mt-1">{businessProfile.address}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-zinc-900">Operating Hours</h2>
              <p className="text-sm text-zinc-600 mt-1">{businessProfile.openHours}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MessageCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-zinc-900">WhatsApp</h2>
              <a
                href={`https://wa.me/62${waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-amber-700 hover:underline mt-1 block font-mono"
              >
                {businessProfile.whatsapp}
              </a>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Mail className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-zinc-900">Email</h2>
              <a
                href={`mailto:${businessProfile.email}`}
                className="text-sm text-amber-700 hover:underline mt-1 block"
              >
                {businessProfile.email}
              </a>
            </div>
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-lg font-bold text-zinc-900">
            Local Delivery Coverage
          </h2>
          <p className="text-sm text-zinc-600">
            Self-pickup is always free at our Salotungo outlet. Flat delivery rates apply for nearby Soppeng zones:
          </p>
          <ul className="divide-y divide-zinc-100 text-sm pt-2">
            {shippingZones.filter((z) => z.active).map((zone) => (
              <li key={zone.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-zinc-900">{zone.name}</p>
                  <p className="text-xs text-zinc-500">{zone.estimatedTime}</p>
                </div>
                <span className="font-mono font-medium text-zinc-900 tabular-nums shrink-0">
                  {formatIdr(zone.feeIdr)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <section className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-zinc-900">
            Outlet Branches
          </h2>
          <p className="text-sm text-zinc-600 mt-1">
            Warung Daeng operates centrally from our Soppeng main outlet with planned expansion branches managed under one multi-branch catalog.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {branches.map((branch) => (
            <div
              key={branch.branch_id}
              className="border border-zinc-200 rounded-xl p-4 space-y-1.5 bg-stone-50"
            >
              <p className="text-xs font-mono text-zinc-500">
                {branch.code} · {branch.status === 'active' ? 'Open' : branch.status === 'planned' ? 'Planned' : 'Closed'}
              </p>
              <h3 className="font-display text-sm font-semibold text-zinc-900">
                {branch.name}
              </h3>
              <p className="text-xs text-zinc-600 leading-relaxed">{branch.address}</p>
              <p className="text-xs text-zinc-500 pt-1">{branch.openHours}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
