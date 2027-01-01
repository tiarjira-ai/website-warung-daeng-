import type { Metadata } from 'next';
import './globals.css';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import { StoreProvider } from '@/components/StoreProvider';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { CartDrawer } from '@/components/CartDrawer';

const APP_URL = process.env.APP_URL || 'https://warungdaengsoppeng.pages.dev';

export const metadata: Metadata = {
  title: 'Warung Daeng Soppeng – Bakso Bakar, Frozen Food & Pop Ice',
  description:
    "Pesan bakso bakar, pentol telur, sosis bakar, tahu bakso kemasan beku, dan Pop Ice segar dari Cikke'e, Jl. Salotungo, Soppeng.",
  metadataBase: new URL(APP_URL),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Warung Daeng Soppeng – Jajanan Favorit & Minuman Segar',
    description:
      "Pesan jajanan bakar, frozen food higienis, dan minuman Pop Ice segar dari Cikke'e, Jl. Salotungo, Soppeng, Sulawesi Selatan.",
    type: 'website',
    siteName: 'Warung Daeng Soppeng',
    locale: 'id_ID',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Warung Daeng Soppeng – Jajanan Favorit & Minuman Segar',
    description:
      "Online ordering resmi Warung Daeng Soppeng. Pickup atau antar lokal area Soppeng.",
  },
};

const restaurantJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FoodEstablishment',
  name: 'Warung Daeng Soppeng',
  description: 'Jajanan Favorit & Minuman Segar Harga Bersahabat.',
  servesCuisine: 'Indonesian Street Food & Beverages',
  telephone: '+6285342016403',
  email: 'tiarjira@gmail.com',
  address: {
    '@type': 'PostalAddress',
    streetAddress: "Cikke'e, Jl. Salotungo",
    addressLocality: 'Soppeng',
    addressRegion: 'Sulawesi Selatan',
    addressCountry: 'ID',
  },
  openingHours: 'Mo-Su 10:00-22:00',
  priceRange: 'Rp',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning className="min-h-screen flex flex-col bg-stone-50 text-zinc-900">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantJsonLd) }}
        />
        <FirebaseProvider>
          <StoreProvider>
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
            <CartDrawer />
          </StoreProvider>
        </FirebaseProvider>
      </body>
    </html>
  );
}
