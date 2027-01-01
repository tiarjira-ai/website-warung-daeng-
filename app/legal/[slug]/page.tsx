'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useStore } from '@/components/StoreProvider';

export default function LegalPageView() {
  const params = useParams<{ slug: string }>();
  const { legalPages, businessProfile } = useStore();

  const page = legalPages.find((p) => p.slug === params?.slug);

  if (!page) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-zinc-900">Policy page not found</h1>
        <Link href="/" className="text-sm text-amber-700 hover:underline">
          Return to homepage
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="flex flex-wrap gap-4 text-xs text-zinc-500 border-b border-zinc-200 pb-4">
        {legalPages.map((lp) => (
          <Link
            key={lp.slug}
            href={`/legal/${lp.slug}`}
            className={
              lp.slug === page.slug
                ? 'font-semibold text-zinc-900 underline underline-offset-4'
                : 'hover:text-zinc-900'
            }
          >
            {lp.title}
          </Link>
        ))}
      </div>

      <article className="space-y-4">
        <p className="text-xs text-zinc-500">
          {businessProfile.name} · Updated {page.updatedAt}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-900">
          {page.title}
        </h1>
        <div className="pt-4 space-y-4 text-sm sm:text-base text-zinc-700 leading-relaxed whitespace-pre-line">
          {page.body}
        </div>
      </article>
    </div>
  );
}
