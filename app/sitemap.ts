import type { MetadataRoute } from 'next';
import { INITIAL_LEGAL_PAGES, INITIAL_PRODUCTS } from '@/lib/catalog-data';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL || 'https://warungdaengsoppeng.pages.dev';
  const now = new Date();

  const staticRoutes = ['', '/menu', '/about', '/contact', '/track'].map((route) => ({
    url: `${base}${route}`,
    lastModified: now,
    changeFrequency: 'weekly' as const,
    priority: route === '' ? 1 : 0.8,
  }));

  const productRoutes = INITIAL_PRODUCTS.map((product) => ({
    url: `${base}/menu/${product.slug}`,
    lastModified: now,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  const legalRoutes = INITIAL_LEGAL_PAGES.map((page) => ({
    url: `${base}/legal/${page.slug}`,
    lastModified: now,
    changeFrequency: 'monthly' as const,
    priority: 0.4,
  }));

  return [...staticRoutes, ...productRoutes, ...legalRoutes];
}
