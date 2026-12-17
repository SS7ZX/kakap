# Baseline Audit KaKap

Tanggal pemeriksaan: 2026-12-15

## Lingkungan

- Branch: `upgrade/full-audit`
- Framework: Next.js 16.5.1
- React: 19.3.1
- TypeScript: 5
- Database: MongoDB melalui Mongoose 9.13.4

## Repositori

- Sebelum audit, folder tidak memiliki commit meskipun sudah memiliki `.git`.
- Commit baseline dibuat pada branch `upgrade/full-audit`.
- `.env.local` tidak dilacak.
- `.env.example` kini diizinkan untuk dilacak.
- `node_modules` dan `.next` terabaikan oleh `.gitignore`.

## Perintah Verifikasi

### TERBUKTI: npm install

- Status: berhasil.
- Hasil: 393 paket ter-audit.
- Peringatan: npm melihat konflik peer dependency antara `eslint` 10.17.0 dengan plugin Next.js yang mendukung ESLint 2 sampai 9.
- Lokasi yang relevan: `package.json`, `package-lock.json`.

### TERBUKTI: npx tsc --noEmit

- Status: berhasil.
- Tidak ada error TypeScript yang dilaporkan.

### TERBUKTI: npm run lint

- Status: berhasil.
- Tidak ada temuan ESLint yang dilaporkan.

### TERBUKTI: npm run build

- Status: berhasil.
- 24 halaman/route dikumpulkan.
- Seluruh route statis dan dinamis berhasil dibentuk.

### TERBUKTI: npm audit

- Status: berhasil.
- 0 kerentanan.
- Total paket yang diaudit: 523.

## Inventaris Baseline

### Halaman

- `/`
- `/login`
- `/kasir`
- `/katalog`
- `/kasbon`
- `/laporan`
- `/pengaturan`
- `/toko/[slug]`

### Route API

- `/api/auth/register`
- `/api/auth/login`
- `/api/auth/logout`
- `/api/auth/me`
- `/api/auth/demo`
- `/api/demo/reset`
- `/api/parse`
- `/api/transactions`
- `/api/products`
- `/api/products/[id]`
- `/api/customers`
- `/api/customers/[id]/ledger`
- `/api/debts/payments`
- `/api/reports/daily`
- `/api/shop`
- `/api/shop/pin`
- `/api/storefront/[slug]`

### Model

- `Shop`
- `User`
- `Product`
- `Customer`
- `Transaction`
- `LedgerEntry`

### Dokumentasi Lokal Next.js

Dokumentasi Next.js terpasang tersedia di `node_modules/next/dist/docs/`. Peninjauan berikutnya akan membatasi penggunaan API Next.js pada pola yang didukung versi terpasang.

## Batas Pengujian Baseline

- BELUM DIUJI: login demo dan alur browser.
- BELUM DIUJI: responsif pada 360, 390, 768, 1280, dan 1920 px.
- BELUM DIUJI: screenshot sebelum.
- BELUM DIUJI: integritas transaksi pada MongoDB lokal atau Atlas.
- BELUM DIUJI: ketersediaan Gemini API.
- BELUM DIUJI: output Lighthouse.
