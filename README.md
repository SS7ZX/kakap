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

2. Buat konfigurasi lokal untuk menjalankan web app dari komputer ini. Backend tetap memakai Supabase hosted; langkah ini tidak membuat database lokal.

```bat
copy .env.example .env.local
```

3. Isi `.env.local` untuk proses Next.js lokal. Gunakan URL/key publishable project Supabase dan secret key hanya di server:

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

Login, pendaftaran, dan sesi demo memakai Supabase dari Vercel Functions. Sebelum deployment:

1. Pada pengaturan project Vercel, atur **Production Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`: URL project Supabase.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: publishable key aman untuk klien dan server.
   - `SUPABASE_SECRET_KEY`: secret key hanya untuk server; jangan gunakan prefix `NEXT_PUBLIC_`. Jangan masukkan ke Git, log, atau chat.
   - `NEXT_PUBLIC_APP_URL`: URL production yang benar, misalnya `https://kakap-wine.vercel.app`.
   - `GEMINI_API_KEY` hanya jika fitur Gemini memang akan digunakan.
2. Pastikan project Supabase aktif. Migration lokal yang memperketat grants/RLS belum diterapkan ke hosted project. Riwayat migration hosted juga perlu direkonsiliasi dahulu; jangan jalankan `db push` sebelum dry-run ditinjau dan perubahan hosted disetujui. Periksa juga bahwa `profiles.shop_id` dan `shops.owner_id` cocok; kode baru menolak pasangan yang tidak cocok sehingga akun lama yang datanya belum konsisten perlu dipulihkan lebih dulu.
3. Health check hanya membuktikan Supabase dapat dijangkau; lanjutkan pengujian akun dan route mutasi secara terpisah.
4. Setelah mengubah environment variable, deploy ulang agar fungsi production memakai konfigurasi terbaru.
5. Buka `https://<domain-production>/api/health`; lanjutkan pengujian akun hanya jika merespons HTTP 200 dengan `{"status":"ok"}`. Health check tidak membuktikan Auth, mutasi, dan alur bisnis lengkap.
6. **Masuk sebagai Demo** membuat toko demo terpisah. PIN demo saat ini `1234`; jangan gunakan data demo untuk transaksi sungguhan.
7. E2E production menulis data QA. Jalankan hanya pada deployment khusus uji yang disetujui:

   ```powershell
   $env:PLAYWRIGHT_BASE_URL = "https://your-approved-qa-deployment.example"
   $env:E2E_ALLOW_MUTATIONS = "true"
   npm run e2e:production
   ```

   Jangan arahkan ke toko nyata.
8. Untuk pendaftaran yang terverifikasi, aktifkan email confirmation, SMTP production, Site URL, dan redirect allowlist Supabase untuk `https://<domain-production>/auth/callback`. Kode tidak lagi menandai email baru sebagai terverifikasi.
9. Jika tombol demo dipakai, aktifkan **Anonymous Sign-Ins** di Supabase Auth. Tenant demo dibuat terpisah per sesi dan hanya berisi data fiktif.

Jika health mengembalikan HTTP 503, periksa environment Vercel, status project Supabase, dan Vercel Function Logs.

Jalankan aplikasi

```bat
npm run dev
```

6. Buka `http://localhost:3000`.

## Akun Demo

Tombol **Masuk sebagai Demo** membuat toko dan katalog fiktif yang terisolasi untuk sesi baru; perubahan satu pengunjung tidak mengubah toko demo pengunjung lain. PIN pemilik demo adalah `1234`. Gunakan hanya untuk data demo, jangan pernah sebagai PIN toko nyata.

## Struktur Utama

- `app/api` berisi route autentikasi, kasir, katalog, kasbon, laporan, toko publik, dan reset demo
- `supabase/migrations` berisi skema dan perubahan database
- `lib/supabase` berisi klien Supabase browser/server; akses secret hanya di server
- `lib` berisi autentikasi Supabase, sesi, sanitasi, parser, kesehatan usaha, antrean offline, dan utilitas domain
- `components` berisi shell aplikasi, kasir lengkap, struk digital, dan modal QR
- `scripts/check-production-env.ts` memeriksa environment Supabase sebelum build/start

## Kontrak Keamanan

- Supabase Auth memverifikasi sesi; tenant diambil dari profil dan dicek terhadap `shops.owner_id`
- Route server memakai service-role client setelah pemeriksaan sesi dan membatasi setiap query dengan `shopId`
- API tenant tidak boleh mengembalikan data toko lain
- Request JSON disanitasi dan divalidasi dengan Zod
- Cookie Supabase dikelola melalui `@supabase/ssr`; mode pemilik memakai cookie HMAC `httpOnly` berumur 20 menit
- Saat `GEMINI_API_KEY` aktif, field nomor telepon pelanggan tidak ditambahkan sebagai konteks Gemini; data pribadi yang diketik/diucapkan di dalam transkrip dapat ikut terkirim
- Mode pemilik memerlukan cookie otorisasi server dan PIN 4 digit
- Route transaksi memakai kunci idempotensi, tetapi beberapa mutasi keuangan masih berupa beberapa query terpisah dan belum atomik. Jangan anggap retry/void/pembayaran tahan terhadap semua kegagalan parsial sampai operasi tersebut dipindah ke RPC transaksional dan diuji.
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

Kode runtime menggunakan Next.js, React, Supabase, Zod, bcryptjs, Lucide, UUID, dan qrcode.react. Mongoose hanya tersisa sebagai tooling tes/legacy development, bukan backend production. Lisensi setiap paket mengikuti lisensi publisher masing-masing.

## Dokumentasi Arsitektur

Diagram UML use case, domain, sequence, activity, dan state machine tersedia di [Dokumentasi Arsitektur UML](docs/UML_ARCHITECTURE.md).

Penjelasan mendalam tentang produk, arsitektur, model data, alur uang/suara/offline, API, keamanan, `tsconfig.json`, setup, dan batas pengujian tersedia di [Panduan Lengkap Proyek KaKap](docs/PROJECT-EXPLANATION.md).

Runbook rehearsal, naskah demo 3 menit dan 8–12 menit, alur cadangan, checklist operator, serta batas klaim demo tersedia di [Panduan Demo End-to-End](docs/demo-script.md).# kakap
