# KaKap (Kasir Lengkap)

KaKap adalah aplikasi kasir lengkap untuk warung dan UMKM mikro. Pemilik dapat mencatat penjualan, kulakan, stok, kasbon, laporan, dan pesanan etalase langsung dari ucapan atau teks.

## Persyaratan

- Node.js 20 atau lebih baru
- Supabase Postgres/Auth/Storage untuk backend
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
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://aasmazmnlidzkhncjdpk.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
```

Jangan commit `.env.local`. Supabase publishable key boleh berada di klien, tetapi `SUPABASE_SECRET_KEY` hanya boleh ada di server dan tidak boleh diberi prefix `NEXT_PUBLIC_`.

## Deployment Production (Vercel)

Login, pendaftaran, dan sesi demo memerlukan database yang dapat dijangkau dari server. Sebelum mengumumkan deployment:

1. Pada pengaturan project Vercel, atur **Production Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`: URL project Supabase.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: publishable key aman untuk klien dan server.
   - `SUPABASE_SECRET_KEY`: secret key hanya untuk server; jangan gunakan prefix `NEXT_PUBLIC_`.
   - `NEXT_PUBLIC_APP_URL`: URL production yang benar, misalnya `https://kakap-wine.vercel.app`.
   - `GEMINI_API_KEY` hanya jika fitur Gemini memang akan digunakan.
2. Pastikan project Supabase aktif dan migration/RLS sudah diterapkan.
3. Health check hanya membuktikan Supabase dapat dijangkau; lanjutkan pengujian akun dan route mutasi secara terpisah.
4. Setelah mengubah environment variable, deploy ulang agar fungsi production memakai konfigurasi terbaru.
5. Buka `https://<domain-production>/api/health`; lanjutkan pengujian akun hanya jika merespons HTTP 200 dengan `{"status":"ok"}`. Kemudian uji pendaftaran menggunakan alamat QA yang dikuasai tim, logout, dan login kembali. Jangan gunakan alamat/kata sandi peserta lain untuk tes.
6. Sesi **Masuk sebagai Demo** di production memerlukan template demo yang telah diprovisikan secara terpisah. Endpoint production sengaja tidak membuat seed otomatis. Jika health 200 tetapi demo gagal dengan pesan template belum disiapkan, siapkan fixture melalui proses provisioning yang disetujui; jangan jalankan seed/reset ke database berisi data nyata.

Jika health mengembalikan HTTP 503, periksa environment Vercel, status project Supabase, dan Vercel Function Logs.

Jalankan aplikasi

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
- Transaksi disimpan dalam Supabase Postgres dengan kunci `idempotencyKey` dan RLS tenant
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
