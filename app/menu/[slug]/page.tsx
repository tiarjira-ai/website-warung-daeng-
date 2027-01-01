'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Minus, Plus, ShoppingBag } from 'lucide-react';
import { ProductCard } from '@/components/ProductCard';
import { useStore } from '@/components/StoreProvider';
import { formatIdr } from '@/lib/catalog-data';

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const { products, categories, addToCart, setCartOpen } = useStore();

  const product = useMemo(
    () => products.find((p) => p.slug === params?.slug),
    [products, params?.slug]
  );

  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-zinc-900">Product not found</h1>
        <Link
          href="/menu"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Menu
        </Link>
      </div>
    );
  }

  const category = categories.find((c) => c.id === product.categoryId);
  const variants = product.variants?.length
    ? product.variants
    : [{ id: 'default', label: 'Original', priceDeltaIdr: 0, stock: product.stock }];
  const activeVariant = variants[selectedVariantIdx] || variants[0];
  const unitPriceIdr = product.priceIdr + activeVariant.priceDeltaIdr;
  const maxQty = Math.max(1, product.stock);

  const related = products
    .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 3);

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: product.imageUrl,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'IDR',
      price: unitPriceIdr,
      availability:
        product.stock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
    },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />

      <Link
        href="/menu"
        className="inline-flex items-center gap-1.5 text-sm text-zinc-600 hover:text-zinc-900 mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Menu</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-7 bg-stone-100 rounded-2xl overflow-hidden aspect-[4/3] border border-zinc-200">
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs text-zinc-500">
              {category?.name || 'Menu'} · {product.unit} · {product.stock > 0 ? `${product.stock} in stock` : 'Sold out'}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold text-zinc-900 tracking-tight">
              {product.name}
            </h1>
            <p className="mt-3 font-mono text-2xl font-semibold text-zinc-900 tabular-nums">
              {formatIdr(unitPriceIdr)}
            </p>
          </div>

          <p className="text-sm text-zinc-600 leading-relaxed">{product.description}</p>

          {variants.length > 1 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-zinc-900">Select Option</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v, idx) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantIdx(idx)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      idx === selectedVariantIdx
                        ? 'border-amber-700 bg-amber-50 text-amber-900'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {v.label}
                    {v.priceDeltaIdr > 0 ? ` (+${formatIdr(v.priceDeltaIdr)})` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
            <span className="text-sm font-medium text-zinc-700">Quantity</span>
            <div className="inline-flex items-center border border-zinc-300 rounded-lg">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-mono text-sm tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                aria-label="Increase quantity"
                className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => {
              addToCart({
                productId: product.id,
                slug: product.slug,
                name: product.name,
                variantLabel: activeVariant.label,
                unitPriceIdr,
                quantity,
                imageUrl: product.imageUrl,
                isFrozen: product.isFrozen,
              });
              setCartOpen(true);
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 text-sm font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 disabled:bg-zinc-200 disabled:text-zinc-500 transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>
              Add to Bag — {formatIdr(unitPriceIdr * quantity)}
            </span>
          </button>

          {product.isFrozen && (
            <p className="text-xs text-zinc-500 leading-relaxed">
              Frozen pack note: Keep frozen immediately after pickup or local delivery to preserve quality.
            </p>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-20 pt-12 border-t border-zinc-200">
          <h2 className="font-display text-2xl font-bold text-zinc-900 mb-6">
            Related Menu Items
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} categoryName={category?.name} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
