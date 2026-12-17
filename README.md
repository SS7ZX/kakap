# KaKap (Kasir Lengkap)

KaKap adalah aplikasi kasir lengkap untuk warung dan UMKM mikro. Pemilik dapat mencatat penjualan, kulakan, stok, kasbon, laporan, dan pesanan etalase langsung dari ucapan atau teks.

## Persyaratan

- Node.js 20 atau lebih baru
- MongoDB lokal untuk pengujian, MongoDB Atlas untuk deployment
- npm
- Gemini API key opsional untuk parser AI
- Browser Chromium atau browser dengan dukungan Web Speech API untuk input mikrofon

## Instalasi di Windows

1. Buka terminal pada folder proyek.

```bat
cd C:\Projects\techcomfest-2027\kara
npm install
```

2. Buat konfigurasi lokal.

```bat
copy .env.example .env.local
```

3. Isi `.env.local` dengan nilai lokal yang nyata:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/kara
JWT_SECRET=ganti_dengan_rahasia_panjang_yang_unik
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Jangan commit `.env.local`. Pada production, `JWT_SECRET` tidak boleh kosong atau memakai contoh dokumentasi.

4. Pastikan MongoDB lokal sudah berjalan. Jalankan seed hanya ketika database memang database uji lokal.

```bat
npx tsx scripts/seed.ts
```

5. Jalankan aplikasi

```bat
npm run dev
```

6. Buka `http://localhost:3000`.

## Akun Demo

Tombol **Masuk sebagai Demo** membuat salinan toko terisolasi untuk sesi tersebut; perubahan satu pengunjung tidak mengubah data demo pengunjung lain. Login email/kata sandi untuk akun template demo sengaja ditolak agar toko template tidak dipakai langsung.

Pada database lokal yang sudah di-seed, template demo menyediakan:

- Email: `demo@kara.id`
- Kata sandi: `DemoKara2027!`
- PIN pemilik: `1234`

Gunakan tombol demo untuk presentasi. Kredensial template hanya untuk fixture lokal; jangan seed atau jalankan pengujian mutasi pada database produksi.

## Struktur Utama

- `app/api` berisi route autentikasi, kasir, katalog, kasbon, laporan, toko publik, dan reset demo
- `models` berisi model Shop, User, Product, Customer, Transaction, dan LedgerEntry
- `lib` berisi database, sesi JWT, sanitasi, parser, kesehatan usaha, antrian offline, dan utilitas domain
- `components` berisi shell aplikasi, kasir lengkap, struk digital, dan modal QR
- `scripts/seed.ts` membuat data demo yang dapat dijalankan berulang

## Kontrak Keamanan

- Setiap kueri dan mutasi tenant dibatasi dengan `shopId` dari cookie JWT `kara_session`
- API tenant tidak boleh mengembalikan data toko lain
- Request JSON disanitasi dan divalidasi dengan Zod
- Cookie sesi memakai `httpOnly`, `sameSite=lax`, dan `secure` pada produksi
- Saat `GEMINI_API_KEY` aktif, field nomor telepon pelanggan tidak ditambahkan sebagai konteks Gemini; data pribadi yang diketik/diucapkan di dalam transkrip dapat ikut terkirim
- Mode pemilik memerlukan cookie otorisasi server dan PIN 4 digit
- Transaksi disimpan dalam MongoDB transaction dengan kunci `idempotencyKey`
- Perubahan stok dan kasbon hanya dilakukan setelah konfirmasi manusia
- Antrian offline dipisahkan per `shopId` dan sinkron disertai deduplikasi
- Hari laporan dihitung dengan zona waktu Asia/Jakarta

## Perintah Verifikasi

```bat
npm test
npx tsc --noEmit
npm run lint
npm run build
npm audit
npm run evaluate:parser
npm run e2e
```

## Status Offline

Service worker menyimpan shell aplikasi dan mendukung cache navigasi dasar pada build production. Antrean transaksi tetap tersimpan di `localStorage`.

Batas offline yang perlu diperhitungkan:

- Parsing server membutuhkan koneksi atau parser lokal untuk kasus terbatas.
- Login, pengambilan laporan, dan sinkron transaksi membutuhkan server.
- Reload halaman yang belum pernah dibuka tidak dapat dijamin tersedia tanpa cache.
- Beberapa browser tidak mendukung Web Speech API.

## Lisensi dan Dependensi Terbuka

Kode proyek ini menggunakan Next.js, React, Mongoose, Zod, Jose, bcryptjs, Lucide, UUID, dan qrcode.react. Lisensi setiap paket mengikuti lisensi publisher masing-masing.

## Dokumentasi Arsitektur

Diagram UML use case, domain, sequence, activity, dan state machine tersedia di [Dokumentasi Arsitektur UML](docs/UML_ARCHITECTURE.md).

Penjelasan mendalam tentang produk, arsitektur, model data, alur uang/suara/offline, API, keamanan, `tsconfig.json`, setup, dan batas pengujian tersedia di [Panduan Lengkap Proyek KaKap](docs/PROJECT-EXPLANATION.md).

Runbook rehearsal, naskah demo 3 menit dan 8–12 menit, alur cadangan, checklist operator, serta batas klaim demo tersedia di [Panduan Demo End-to-End](docs/demo-script.md).# kakap
