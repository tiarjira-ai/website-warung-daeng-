'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Plus, Utensils } from 'lucide-react';
import { formatIdr } from '@/lib/catalog-data';
import type { Product } from '@/lib/types';
import { useStore } from './StoreProvider';

interface ProductCardProps {
  product: Product;
  categoryName?: string;
}

export function ProductCard({ product, categoryName }: ProductCardProps) {
  const { addToCart } = useStore();
  const [imgFailed, setImgFailed] = useState(false);

  const defaultVariant = product.variants?.[0]?.label || 'Original';
  const outOfStock = product.stock <= 0;

  return (
    <article className="group bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5">
      <Link href={`/menu/${product.slug}`} className="relative aspect-[4/3] bg-stone-100 overflow-hidden block">
        {!imgFailed ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200 text-zinc-500 p-4 text-center">
            <Utensils className="w-8 h-8 mb-2 opacity-60" />
            <span className="text-sm font-medium">{product.name}</span>
          </div>
        )}
      </Link>

      <div className="p-4 sm:p-5 flex-1 flex flex-col">
        <div className="text-xs text-zinc-500 flex items-center gap-1.5">
          <span>{categoryName || (product.isFrozen ? 'Frozen Packs' : 'Menu')}</span>
          <span aria-hidden="true">·</span>
          <span>{outOfStock ? 'Out of stock' : `${product.stock} left`}</span>
        </div>

        <Link
          href={`/menu/${product.slug}`}
          className="mt-1.5 font-display text-base font-semibold text-zinc-900 hover:text-amber-700 transition-colors"
        >
          {product.name}
        </Link>

        <p className="mt-1 text-sm text-zinc-500 line-clamp-2 leading-relaxed">
          {product.description}
        </p>

        <div className="mt-auto pt-4 flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
              {formatIdr(product.priceIdr)}
            </p>
            <p className="text-xs text-zinc-400">{product.unit}</p>
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() =>
              addToCart({
                productId: product.id,
                slug: product.slug,
                name: product.name,
                variantLabel: defaultVariant,
                unitPriceIdr: product.priceIdr,
                quantity: 1,
                imageUrl: product.imageUrl,
                isFrozen: product.isFrozen,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-zinc-900 text-white hover:bg-amber-700 disabled:bg-zinc-200 disabled:text-zinc-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{outOfStock ? 'Sold Out' : 'Add'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
