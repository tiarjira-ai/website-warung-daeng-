# Panduan Deploy Cloudflare Workers (OpenNext) — Warung Daeng Soppeng

Aplikasi ini menggunakan **Next.js 15 App Router** dengan adapter resmi **`@opennextjs/cloudflare`** untuk deployment ke **Cloudflare Workers + Static Assets** (menggantikan konfigurasi lama `pages_build_output_dir = ".vercel/output/static"`).

## 1. File Konfigurasi yang Sudah Disiapkan
- `open-next.config.ts` — Konfigurasi adapter OpenNext Cloudflare (`defineCloudflareConfig({})`).
- `wrangler.toml` — Entry point `.open-next/worker.js`, asset `.open-next/assets`, `nodejs_compat`, `global_fetch_strictly_public`, binding `WORKER_SELF_REFERENCE`, default `PAYMENT_ENV = "sandbox"`, dan observability aktif.
- `public/_headers` — Header keamanan (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`) dan cache immutable untuk `/_next/static/*` serta `/images/*`.
- `.node-version` — Mengunci versi Node.js ke `22` agar konsisten di Cloudflare CI.
- `.gitignore`, `eslint.config.mjs`, `tsconfig.json` — Mengecualikan `.open-next` dan `.wrangler`.

## 2. Pengaturan di Cloudflare Dashboard (Workers & Pages → Create → Import Git Repo)
- **Build command**: `bun run cf:build` (atau `npm run cf:build`)
- **Deploy command**: `bunx wrangler deploy` (atau `npx wrangler deploy`)
- **Root directory**: `/`
- **Node.js version**: `22` (otomatis terbaca dari `.node-version`)
- **PENTING**: Pastikan proyek dibuat sebagai **Worker** (bukan legacy Pages `next-on-pages`), dan **jangan** tambahkan `export const runtime = 'edge'` pada route karena seluruh API route memakai runtime Node.js compatibility (`nodejs_compat`) untuk modul `crypto` dan `Buffer`.

## 3. Environment Variables & Secrets (Server-Only)
Tambahkan di **Cloudflare Dashboard → Settings → Variables and Secrets** (atau via `bunx wrangler secret put NAMA_VAR`):
- `APP_URL` — URL produksi (misal `https://warung-daeng-soppeng.workers.dev` atau domain kustom)
- `PAYMENT_ENV` — `sandbox` (default di `wrangler.toml`) atau `production` setelah kredensial merchant aktif & teruji
- `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`
- `XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN`, `XENDIT_SUBACCOUNT_ID`
- `PAYLABS_MERCHANT_ID`, `PAYLABS_PRIVATE_KEY`, `PAYLABS_PUBLIC_KEY`
- `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY`
- `DUITKU_MERCHANT_CODE`, `DUITKU_API_KEY`
- `GEMINI_API_KEY` (opsional, jika fitur AI diaktifkan)

Jangan pernah menaruh secret payment gateway dengan prefix `NEXT_PUBLIC_`.

## 4. Firebase Authentication — Authorized Domains
Setelah URL Cloudflare aktif, tambahkan domain produksi (misal `warung-daeng-soppeng.<subdomain>.workers.dev` dan domain kustom) di **Firebase Console → Authentication → Settings → Authorized domains** agar login admin Google tetap berfungsi.

## 5. Verifikasi Sebelum Deploy
```bash
bun install
bun run lint
bun run cf:build
bun run cf:check
```
(`cf:check` menjalankan `wrangler deploy --dry-run` tanpa memublikasikan ke akun produksi.)
