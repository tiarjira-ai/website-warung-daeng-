import type {
  BusinessProfile,
  Category,
  DiscountRule,
  LegalPage,
  PaymentMethodOption,
  PaymentProviderConfig,
  Product,
  ShippingZone,
} from './types';

export const ADMIN_EMAIL = 'tiarjira@gmail.com';

export function formatIdr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return safe < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export const INITIAL_BUSINESS_PROFILE: BusinessProfile = {
  name: 'Warung Daeng Soppeng',
  tagline: 'Jajanan Favorit & Minuman Segar Harga Bersahabat.',
  category: 'Food & Beverage',
  address: "Cikke'e, Jl. Salotungo, Soppeng, Sulawesi Selatan",
  whatsapp: '085342016403',
  email: 'tiarjira@gmail.com',
  openHours: 'Setiap Hari · 10:00 – 22:00 WITA',
  bankAccountSummary:
    'Manual Bank Transfer details are shared upon confirmation via official WhatsApp 085342016403 until automated merchant settlement is activated.',
};

export const INITIAL_CATEGORIES: Category[] = [
  {
    id: 'cat-grilled',
    slug: 'grilled-savory',
    name: 'Grilled & Savory',
    description: 'Bakso bakar, pentol telur, tahu bakar, dan sosis bakar racikan bumbu khas Soppeng.',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'cat-frozen',
    slug: 'frozen-packs',
    name: 'Frozen Packs',
    description: 'Bakso dan tahu bakso kemasan beku higienis, praktis disimpan untuk stok rumah.',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'cat-drinks',
    slug: 'pop-ice-drinks',
    name: 'Pop Ice Drinks',
    description: 'Minuman Pop Ice blend segar dingin dengan aneka varian rasa favorit.',
    sortOrder: 3,
    active: true,
  },
];

export const INITIAL_PRODUCTS: Product[] = [
  // ---- Food: Grilled & Savory (5 items) ----
  {
    id: 'prod-bakso-bakar',
    slug: 'bakso-bakar',
    name: 'Bakso Bakar',
    categoryId: 'cat-grilled',
    description:
      'Bakso sapi pilihan dibakar di atas arang dengan olesan kecap manis pedas gurih yang karamelisasi sempurna. Disajikan hangat per porsi dengan sambal.',
    priceIdr: 15000,
    stock: 48,
    unit: 'porsi (4 tusuk)',
    imageUrl: '/images/bakso_bakar_skewer.jpg',
    featured: true,
    active: true,
    isFrozen: false,
    variants: [
      { id: 'var-manis', label: 'Manis Gurih', priceDeltaIdr: 0, stock: 24 },
      { id: 'var-sedang', label: 'Pedas Sedang', priceDeltaIdr: 0, stock: 16 },
      { id: 'var-ekstra', label: 'Ekstra Pedas', priceDeltaIdr: 2000, stock: 8 },
    ],
  },
  {
    id: 'prod-pentol-telur',
    slug: 'pentol-telur',
    name: 'Pentol Telur',
    categoryId: 'cat-grilled',
    description:
      'Pentol bakso berisi telur puyuh utuh dengan tekstur kenyal dan bumbu kacang pedas khas Warung Daeng.',
    priceIdr: 12000,
    stock: 36,
    unit: 'porsi',
    imageUrl: '/images/pentol_telur_tahu.jpg',
    featured: true,
    active: true,
    isFrozen: false,
    variants: [
      { id: 'var-orig', label: 'Bumbu Kacang', priceDeltaIdr: 0, stock: 20 },
      { id: 'var-pedas', label: 'Bumbu Kacang Pedas', priceDeltaIdr: 0, stock: 16 },
    ],
  },
  {
    id: 'prod-tahu-bakar',
    slug: 'tahu-bakar',
    name: 'Tahu Bakar',
    categoryId: 'cat-grilled',
    description:
      'Potongan tahu lembut yang dibakar hingga bagian luar kecokelatan dan beraroma asap, dilumuri bumbu kecap bawang cabai.',
    priceIdr: 10000,
    stock: 40,
    unit: 'porsi (4 potong)',
    imageUrl: '/images/pentol_telur_tahu.jpg',
    featured: false,
    active: true,
    isFrozen: false,
    variants: [
      { id: 'var-original', label: 'Manis Kecap', priceDeltaIdr: 0, stock: 22 },
      { id: 'var-pedas', label: 'Pedas Mantap', priceDeltaIdr: 0, stock: 18 },
    ],
  },
  {
    id: 'prod-sosis-bakar',
    slug: 'sosis-bakar',
    name: 'Sosis Bakar',
    categoryId: 'cat-grilled',
    description:
      'Sosis jumbo bermotif sayat diagonal yang dipanggang hingga renyah di luar, lengkap dengan olesan saus BBQ pedas manis.',
    priceIdr: 12000,
    stock: 32,
    unit: 'tusuk jumbo',
    imageUrl: '/images/sosis_bakar_jumbo.jpg',
    featured: true,
    active: true,
    isFrozen: false,
    variants: [
      { id: 'var-bbq', label: 'BBQ Manis', priceDeltaIdr: 0, stock: 18 },
      { id: 'var-spicy', label: 'Pedas Lada Hitam', priceDeltaIdr: 2000, stock: 14 },
    ],
  },
  {
    id: 'prod-tahu-bakso',
    slug: 'tahu-bakso',
    name: 'Tahu Bakso',
    categoryId: 'cat-grilled',
    description:
      'Tahu goreng isi adonan bakso daging padat dan gurih. Nikmat disantap langsung bersama cabai rawit atau saus sambal.',
    priceIdr: 12000,
    stock: 44,
    unit: 'porsi (4 potong)',
    imageUrl: '/images/pentol_telur_tahu.jpg',
    featured: false,
    active: true,
    isFrozen: false,
    variants: [
      { id: 'var-kukus', label: 'Hangat Kukus', priceDeltaIdr: 0, stock: 24 },
      { id: 'var-goreng', label: 'Goreng Renyah', priceDeltaIdr: 0, stock: 20 },
    ],
  },

  // ---- Food: Frozen Packs (3 items) ----
  {
    id: 'prod-bakso-kemasan',
    slug: 'bakso-kemasan',
    name: 'Bakso Kemasan',
    categoryId: 'cat-frozen',
    description:
      'Bakso sapi kemasan vakum beku isi 25 butir. Praktis untuk bakso kuah, tumisan, atau dibakar ulang di rumah.',
    priceIdr: 35000,
    stock: 28,
    unit: 'pack (25 butir)',
    imageUrl: '/images/bakso_kemasan_frozen.jpg',
    featured: true,
    active: true,
    isFrozen: true,
    variants: [
      { id: 'var-25', label: 'Pack 25 Butir', priceDeltaIdr: 0, stock: 20 },
      { id: 'var-50', label: 'Pack Hemat 50 Butir', priceDeltaIdr: 30000, stock: 8 },
    ],
  },
  {
    id: 'prod-tahu-bakso-kemasan',
    slug: 'tahu-bakso-kemasan',
    name: 'Tahu Bakso Kemasan',
    categoryId: 'cat-frozen',
    description:
      'Tahu bakso beku higienis isi 10 potong siap goreng atau kukus. Cocok untuk camilan keluarga di rumah.',
    priceIdr: 25000,
    stock: 26,
    unit: 'pack (10 potong)',
    imageUrl: '/images/bakso_kemasan_frozen.jpg',
    featured: false,
    active: true,
    isFrozen: true,
    variants: [{ id: 'var-10', label: 'Pack 10 Potong', priceDeltaIdr: 0, stock: 26 }],
  },
  {
    id: 'prod-bakso-ayam-kemasan',
    slug: 'bakso-ayam-kemasan',
    name: 'Bakso Ayam Kemasan',
    categoryId: 'cat-frozen',
    description:
      'Bakso ayam gurih rendah lemak dalam kemasan vakum beku isi 25 butir. Lembut, higienis, dan tahan lama di freezer.',
    priceIdr: 30000,
    stock: 24,
    unit: 'pack (25 butir)',
    imageUrl: '/images/bakso_kemasan_frozen.jpg',
    featured: false,
    active: true,
    isFrozen: true,
    variants: [{ id: 'var-25', label: 'Pack 25 Butir', priceDeltaIdr: 0, stock: 24 }],
  },

  // ---- Beverages: Pop Ice (8 items) ----
  {
    id: 'prod-pop-ice-cokelat',
    slug: 'pop-ice-cokelat',
    name: 'Pop Ice Cokelat',
    categoryId: 'cat-drinks',
    description: 'Es blend cokelat kental dingin yang manis pas untuk menemani jajanan bakar.',
    priceIdr: 7000,
    stock: 60,
    unit: 'cup 14 oz',
    imageUrl: '/images/pop_ice_drinks.jpg',
    featured: true,
    active: true,
    isFrozen: false,
    variants: [
      { id: 'var-reg', label: 'Original', priceDeltaIdr: 0, stock: 40 },
      { id: 'var-top', label: 'Tambah Keju / Meses', priceDeltaIdr: 2000, stock: 20 },
    ],
  },
  {
    id: 'prod-pop-ice-stroberi',
    slug: 'pop-ice-stroberi',
    name: 'Pop Ice Stroberi',
    categoryId: 'cat-drinks',
    description: 'Minuman es blend rasa stroberi segar manis dengan es serut lembut.',
    priceIdr: 7000,
    stock: 55,
    unit: 'cup 14 oz',
    imageUrl: '/images/pop_ice_drinks.jpg',
    featured: false,
    active: true,
    isFrozen: false,
    variants: [
      { id: 'var-reg', label: 'Original', priceDeltaIdr: 0, stock: 35 },
      { id: 'var-top', label: 'Tambah Keju / Meses', priceDeltaIdr: 2000, stock: 20 },
    ],
  },
  {
    id: 'prod-pop-ice-melon',
    slug: 'pop-ice-melon',
    name: 'Pop Ice Melon',
    categoryId: 'cat-drinks',
    description: 'Perpaduan segar aroma melon manis dan es dingin menyegarkan.',
    priceIdr: 7000,
    stock: 50,
    unit: 'cup 14 oz',
    imageUrl: '/images/pop_ice_drinks.jpg',
    featured: false,
    active: true,
    isFrozen: false,
    variants: [{ id: 'var-reg', label: 'Original', priceDeltaIdr: 0, stock: 50 }],
  },
  {
    id: 'prod-pop-ice-taro',
    slug: 'pop-ice-taro',
    name: 'Pop Ice Taro',
    categoryId: 'cat-drinks',
    description: 'Es blend rasa talas ungu creamy yang jadi favorit pelanggan.',
    priceIdr: 7000,
    stock: 52,
    unit: 'cup 14 oz',
    imageUrl: '/images/pop_ice_drinks.jpg',
    featured: true,
    active: true,
    isFrozen: false,
    variants: [
      { id: 'var-reg', label: 'Original', priceDeltaIdr: 0, stock: 32 },
      { id: 'var-top', label: 'Tambah Keju / Meses', priceDeltaIdr: 2000, stock: 20 },
    ],
  },
  {
    id: 'prod-pop-ice-permen-karet',
    slug: 'pop-ice-permen-karet',
    name: 'Pop Ice Permen Karet',
    categoryId: 'cat-drinks',
    description: 'Es blend rasa bubblegum manis unik yang segar dinikmati siang hari.',
    priceIdr: 7000,
    stock: 45,
    unit: 'cup 14 oz',
    imageUrl: '/images/pop_ice_drinks.jpg',
    featured: false,
    active: true,
    isFrozen: false,
    variants: [{ id: 'var-reg', label: 'Original', priceDeltaIdr: 0, stock: 45 }],
  },
  {
    id: 'prod-pop-ice-mangga',
    slug: 'pop-ice-mangga',
    name: 'Pop Ice Mangga',
    categoryId: 'cat-drinks',
    description: 'Es blend rasa mangga tropis manis segar dengan sensasi dingin.',
    priceIdr: 7000,
    stock: 48,
    unit: 'cup 14 oz',
    imageUrl: '/images/pop_ice_drinks.jpg',
    featured: false,
    active: true,
    isFrozen: false,
    variants: [{ id: 'var-reg', label: 'Original', priceDeltaIdr: 0, stock: 48 }],
  },
  {
    id: 'prod-pop-ice-alpukat',
    slug: 'pop-ice-alpukat',
    name: 'Pop Ice Alpukat',
    categoryId: 'cat-drinks',
    description: 'Minuman es blend rasa alpukat lembut dengan sentuhan susu manis.',
    priceIdr: 7000,
    stock: 42,
    unit: 'cup 14 oz',
    imageUrl: '/images/pop_ice_drinks.jpg',
    featured: false,
    active: true,
    isFrozen: false,
    variants: [{ id: 'var-reg', label: 'Original', priceDeltaIdr: 0, stock: 42 }],
  },
  {
    id: 'prod-pop-ice-cappuccino',
    slug: 'pop-ice-cappuccino',
    name: 'Pop Ice Cappuccino',
    categoryId: 'cat-drinks',
    description: 'Es blend cappuccino creamy dengan aroma kopi ringan yang menyegarkan.',
    priceIdr: 8000,
    stock: 50,
    unit: 'cup 14 oz',
    imageUrl: '/images/pop_ice_drinks.jpg',
    featured: false,
    active: true,
    isFrozen: false,
    variants: [{ id: 'var-reg', label: 'Original', priceDeltaIdr: 0, stock: 50 }],
  },
];

export const INITIAL_SHIPPING_ZONES: ShippingZone[] = [
  {
    id: 'zone-salotungo',
    code: 'salotungo',
    name: "Area Cikke'e & Jl. Salotungo (≤ 2 km)",
    feeIdr: 5000,
    estimatedTime: '15–25 menit',
    active: true,
  },
  {
    id: 'zone-watansoppeng',
    code: 'watansoppeng',
    name: 'Pusat Kota Watansoppeng (2–5 km)',
    feeIdr: 10000,
    estimatedTime: '25–40 menit',
    active: true,
  },
  {
    id: 'zone-soppeng-outer',
    code: 'soppeng-outer',
    name: 'Kecamatan Sekitar Soppeng (5–10 km)',
    feeIdr: 15000,
    estimatedTime: '35–55 menit',
    active: true,
  },
];

export const INITIAL_DISCOUNTS: DiscountRule[] = [
  {
    id: 'disc-hemat10',
    code: 'HEMAT10',
    title: 'Diskon 10% Minimal Rp50.000',
    discountType: 'percent',
    value: 10,
    minOrderIdr: 50000,
    active: true,
  },
  {
    id: 'disc-daeng5000',
    code: 'DAENG5K',
    title: 'Potongan Rp5.000 Minimal Rp35.000',
    discountType: 'fixed',
    value: 5000,
    minOrderIdr: 35000,
    active: true,
  },
];

export const INITIAL_PAYMENT_PROVIDERS: PaymentProviderConfig[] = [
  {
    providerId: 'midtrans',
    displayName: 'Midtrans',
    priorityTier: 1,
    enabled: true,
    isDefault: true,
    priority: 1,
    environment: 'sandbox',
    merchantCodeMasked: '',
    webhookPath: '/api/payments/webhook/midtrans',
    supportedGroups: ['QRIS', 'Virtual Account', 'E-Wallet', 'Card Payment', 'Retail Payment'],
    integrationState: 'not_configured',
    envVarNames: ['MIDTRANS_SERVER_KEY', 'MIDTRANS_CLIENT_KEY'],
    notes: 'Priority 1 gateway. Requires MIDTRANS_SERVER_KEY in server environment to create live/sandbox transactions.',
  },
  {
    providerId: 'xendit',
    displayName: 'Xendit',
    priorityTier: 1,
    enabled: true,
    isDefault: false,
    priority: 2,
    environment: 'sandbox',
    merchantCodeMasked: '',
    webhookPath: '/api/payments/webhook/xendit',
    supportedGroups: ['QRIS', 'Virtual Account', 'E-Wallet', 'Bank Transfer', 'Retail Payment'],
    integrationState: 'not_configured',
    envVarNames: ['XENDIT_SECRET_KEY', 'XENDIT_WEBHOOK_TOKEN'],
    notes: 'Priority 1 gateway. Uses constant-time x-callback-token webhook verification.',
  },
  {
    providerId: 'paylabs',
    displayName: 'Paylabs',
    priorityTier: 1,
    enabled: false,
    isDefault: false,
    priority: 3,
    environment: 'sandbox',
    merchantCodeMasked: '',
    webhookPath: '/api/payments/webhook/paylabs',
    supportedGroups: ['QRIS', 'Virtual Account', 'E-Wallet', 'Card Payment'],
    integrationState: 'not_configured',
    envVarNames: ['PAYLABS_MERCHANT_ID', 'PAYLABS_PRIVATE_KEY', 'PAYLABS_PUBLIC_KEY'],
    notes: 'Priority 1 gateway. Configure merchant ID and RSA key pair on server before activation.',
  },
  {
    providerId: 'doku',
    displayName: 'DOKU',
    priorityTier: 2,
    enabled: false,
    isDefault: false,
    priority: 4,
    environment: 'sandbox',
    merchantCodeMasked: '',
    webhookPath: '/api/payments/webhook/doku',
    supportedGroups: ['QRIS', 'Virtual Account', 'E-Wallet', 'Card Payment', 'Retail Payment'],
    integrationState: 'not_configured',
    envVarNames: ['DOKU_CLIENT_ID', 'DOKU_SECRET_KEY'],
    notes: 'Priority 2 gateway. Supports HMAC-SHA256 Jokul signature verification.',
  },
  {
    providerId: 'duitku',
    displayName: 'Duitku',
    priorityTier: 2,
    enabled: false,
    isDefault: false,
    priority: 5,
    environment: 'sandbox',
    merchantCodeMasked: '',
    webhookPath: '/api/payments/webhook/duitku',
    supportedGroups: ['QRIS', 'Virtual Account', 'E-Wallet', 'Retail Payment'],
    integrationState: 'not_configured',
    envVarNames: ['DUITKU_MERCHANT_CODE', 'DUITKU_API_KEY'],
    notes: 'Priority 2 gateway. Verifies SHA256/MD5 merchant callback signatures.',
  },
  {
    providerId: 'manual',
    displayName: 'Manual Bank Transfer',
    priorityTier: 3,
    enabled: true,
    isDefault: false,
    priority: 6,
    environment: 'production',
    merchantCodeMasked: 'Direct Confirmation',
    webhookPath: '/api/payments/webhook/manual',
    supportedGroups: ['Manual Transfer'],
    integrationState: 'manual_active',
    envVarNames: [],
    notes: 'Active fallback while automated merchant gateway applications are pending approval.',
  },
];

export const INITIAL_PAYMENT_METHODS: PaymentMethodOption[] = [
  {
    id: 'pm-qris-midtrans',
    code: 'qris_midtrans',
    label: 'QRIS (All Banks & E-Wallets)',
    group: 'QRIS',
    providerId: 'midtrans',
    feeIdr: 0,
    active: true,
    instructions: 'Scan the generated QRIS code using any mobile banking or e-wallet app.',
  },
  {
    id: 'pm-va-bca-midtrans',
    code: 'bca_va_midtrans',
    label: 'BCA Virtual Account',
    group: 'Virtual Account',
    providerId: 'midtrans',
    feeIdr: 4000,
    active: true,
    instructions: 'Transfer the exact amount to your unique Virtual Account number before expiration.',
  },
  {
    id: 'pm-va-bri-xendit',
    code: 'bri_va_xendit',
    label: 'BRI Virtual Account',
    group: 'Virtual Account',
    providerId: 'xendit',
    feeIdr: 4000,
    active: true,
    instructions: 'Complete payment through BRImo, ATM BRI, or Internet Banking using your VA reference.',
  },
  {
    id: 'pm-ewallet-gopay',
    code: 'gopay_midtrans',
    label: 'GoPay',
    group: 'E-Wallet',
    providerId: 'midtrans',
    feeIdr: 1500,
    active: true,
    instructions: 'Approve payment inside your GoPay app or scan the QR reference.',
  },
  {
    id: 'pm-ewallet-ovo-xendit',
    code: 'ovo_xendit',
    label: 'OVO / DANA / ShopeePay',
    group: 'E-Wallet',
    providerId: 'xendit',
    feeIdr: 1500,
    active: true,
    instructions: 'Confirm the payment prompt from your selected e-wallet application.',
  },
  {
    id: 'pm-bank-xendit',
    code: 'bank_transfer_xendit',
    label: 'Interbank Transfer (Mandiri / BNI)',
    group: 'Bank Transfer',
    providerId: 'xendit',
    feeIdr: 4000,
    active: true,
    instructions: 'Send funds to the assigned bank transfer account number with exact nominal.',
  },
  {
    id: 'pm-card-midtrans',
    code: 'card_midtrans',
    label: 'Visa / Mastercard',
    group: 'Card Payment',
    providerId: 'midtrans',
    feeIdr: 5000,
    active: true,
    instructions: 'Card payments are processed strictly through the hosted 3DS gateway checkout page.',
  },
  {
    id: 'pm-retail-midtrans',
    code: 'retail_indomaret',
    label: 'Alfamart / Indomaret',
    group: 'Retail Payment',
    providerId: 'midtrans',
    feeIdr: 3500,
    active: true,
    instructions: 'Present your payment code at the nearest participating cashier.',
  },
  {
    id: 'pm-manual-transfer',
    code: 'manual_bank_transfer',
    label: 'Manual Transfer & WhatsApp Verification',
    group: 'Manual Transfer',
    providerId: 'manual',
    feeIdr: 0,
    active: true,
    instructions: 'Submit your order and confirm transfer proof directly with Warung Daeng Soppeng via WhatsApp 085342016403.',
  },
];

export const INITIAL_LEGAL_PAGES: LegalPage[] = [
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    body: `Warung Daeng Soppeng respects your privacy. This policy describes how we collect, use, and protect personal data when you browse our website or place an order.

1. Information We Collect
When placing an order, we collect your name, WhatsApp number, email address (optional for guest checkout), and delivery address (only if local delivery is selected). We do not collect or store full debit/credit card numbers or banking PINs on our website.

2. How We Use Your Data
We use your information strictly to prepare and fulfill your order, send payment status confirmations, coordinate local delivery around Soppeng, and respond to customer support messages.

3. Third-Party Payment Providers
Online payments are designed to be processed through licensed Indonesian payment gateways configured by the business (such as Midtrans, Xendit, Paylabs, DOKU, or Duitku). Each provider handles sensitive payment credentials under its own privacy and security standards.

4. Data Security & Access
Account personal data is isolated in protected database records accessible only to the account owner and authorized Warung Daeng Soppeng staff.

5. Contact for Privacy Requests
To request correction or deletion of your personal data, contact us at tiarjira@gmail.com or WhatsApp 085342016403.`,
    updatedAt: '2026-12-31',
  },
  {
    slug: 'terms-and-conditions',
    title: 'Terms and Conditions',
    body: `By accessing or ordering from Warung Daeng Soppeng (Cikke'e, Jl. Salotungo, Soppeng, Sulawesi Selatan), you agree to the following terms.

1. Orders & Pricing
All product prices are listed in Indonesian Rupiah (IDR). Final order totals—including shipping fees, applicable discounts, and payment channel fees—are calculated and validated on the server prior to payment creation.

2. Stock Availability
Menu availability reflects daily kitchen preparation and frozen stock. If an item becomes unavailable after an order is placed, our team will contact you via WhatsApp 085342016403 to offer a replacement or refund.

3. Payment Confirmation
Orders enter preparation only after verified payment confirmation (either via authenticated payment gateway webhook or manual transfer verification by authorized staff). Returning to a browser confirmation page alone does not mark an order as paid.

4. Pickup & Local Delivery
Customers choosing Pickup must collect orders at our Cikke'e, Jl. Salotungo outlet during operating hours. Delivery times are estimates and may vary with weather or local traffic.

5. Contact Information
For questions regarding these terms, reach us via email at tiarjira@gmail.com or WhatsApp 085342016403.`,
    updatedAt: '2026-12-31',
  },
  {
    slug: 'refund-policy',
    title: 'Refund and Return Policy',
    body: `Because Warung Daeng Soppeng sells freshly prepared food, chilled beverages, and frozen food packs, we handle refunds and replacements carefully and transparently.

1. Eligible Refund Cases
You are eligible for a replacement or refund if:
- Payment was verified for an order that cannot be fulfilled due to stock depletion.
- You received an incorrect item or missing item from your confirmed order.
- A frozen food pack arrives thawed or damaged during our local delivery.

2. Non-Eligible Cases
Change-of-mind cancellations after fresh food preparation has begun, or orders left uncollected after operating hours close, are generally not eligible for full refunds.

3. How to Request a Refund
Contact our team within 2 hours of receiving fresh items (or 12 hours for frozen packs) via WhatsApp 085342016403 or email tiarjira@gmail.com with your Order Code and clear photo documentation.

4. Refund Processing & Audit Trail
Approved refunds are linked to the original transaction ID and processed either through the originating payment gateway (when supported) or recorded as a manual bank transfer refund.`,
    updatedAt: '2026-12-31',
  },
  {
    slug: 'shipping-policy',
    title: 'Shipping Policy',
    body: `Warung Daeng Soppeng currently serves customers through in-store pickup and local delivery within Soppeng, Sulawesi Selatan.

1. Store Pickup (Free)
Pick up orders directly at Warung Daeng Soppeng, Cikke'e, Jl. Salotungo, Soppeng, Sulawesi Selatan during operating hours (10:00 – 22:00 WITA).

2. Local Delivery Zones & Fees
- Area Cikke'e & Jl. Salotungo (≤ 2 km): Rp5.000 (est. 15–25 minutes)
- Pusat Kota Watansoppeng (2–5 km): Rp10.000 (est. 25–40 minutes)
- Kecamatan Sekitar Soppeng (5–10 km): Rp15.000 (est. 35–55 minutes)

3. Frozen Food Handling
Frozen items (Bakso Kemasan, Tahu Bakso Kemasan, Bakso Ayam Kemasan) are packed cold prior to dispatch. Please place frozen products in your freezer immediately upon delivery.

4. Delivery Coordination
Our courier or staff may contact your provided WhatsApp number if clarification of your delivery address is needed.`,
    updatedAt: '2026-12-31',
  },
];

export const PAYMENT_METHOD_GROUPS = [
  'QRIS',
  'Virtual Account',
  'E-Wallet',
  'Bank Transfer',
  'Card Payment',
  'Retail Payment',
  'Manual Transfer',
] as const;
