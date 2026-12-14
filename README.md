# Kara (Kasir Suara)

Kara adalah aplikasi kasir suara untuk warung dan UMKM mikro. Pemilik dapat mencatat penjualan, kulakan, stok, kasbon, laporan, dan pesanan etalase langsung dari ucapan atau teks.

## Persyaratan

- Node.js 20 atau lebih baru
- MongoDB lokal atau MongoDB Atlas
- Gemini API key opsional untuk parser AI

## Menjalankan Secara Lokal

1. Instal dependensi

```bash
npm install
```

2. Salin konfigurasi lingkungan

```bash
cp .env.example .env.local
```

3. Isi:

- `MONGODB_URI`
- `JWT_SECRET`
- `GEMINI_API_KEY`
- `NEXT_PUBLIC_APP_URL`

4. Jalankan seed demo

```bash
npx tsx scripts/seed.ts
```

5. Jalankan aplikasi

```bash
npm run dev
```

Buka `http://localhost:3000`. Demo tersedia dari beranda atau halaman login dengan akun `demo@kara.id`.

## Struktur Utama

- `app/api` berisi route autentikasi, kasir, katalog, kasbon, laporan, toko publik, dan reset demo
- `models` berisi model Shop, User, Product, Customer, Transaction, dan LedgerEntry
- `lib` berisi database, sesi JWT, sanitasi, parser, kesehatan usaha, antrian offline, dan utilitas domain
- `components` berisi shell aplikasi, kasir suara, struk digital, dan modal QR
- `scripts/seed.ts` membuat data demo yang dapat dijalankan berulang

## Kontrak Keamanan

- Setiap kueri dan mutasi tenant dibatasi dengan `shopId` dari cookie JWT `kara_session`
- Data lintas toko dikembalikan sebagai `404 Not Found`
- Request JSON disanitasi dan divalidasi dengan Zod
- Cookie sesi memakai `httpOnly`, `sameSite=lax`, dan `secure` pada produksi
- Konten pelanggan yang sensitif tidak dikirim ke Gemini
- Transaksi disimpan dalam MongoDB transaction dengan kunci `idempotencyKey`
- Perubahan stok dan kasbon hanya dilakukan setelah konfirmasi manusia
- Antrian offline tersimpan di localStorage dan sinkron disertai deduplikasi

## Perintah Verifikasi

```bash
npx tsc --noEmit
npm run build
```

## Lisensi dan Dependensi Terbuka

Kode proyek ini menggunakan Next.js, React, Mongoose, Zod, Jose, bcryptjs, Lucide, UUID, dan qrcode.react. Lisensi setiap paket mengikuti lisensi publisher masing-masing yang tercatat pada paket npm.

## Dokumentasi Arsitektur

Diagram UML use case, domain, sequence, activity, dan state machine tersedia di [Dokumentasi Arsitektur UML](docs/UML_ARCHITECTURE.md).