# KaKap — Project Brief for Claude

> Salin seluruh dokumen ini ke Claude sebagai konteks awal. Dokumen ini dibuat
> dari pembacaan source dan dokumentasi workspace, bukan dari akses ke deployment
> production. Jangan menganggap klaim yang belum diberi label **TERBUKTI** sebagai
> hasil uji terbaru.

## 1. Identitas dan tujuan produk

Nama repo/folder adalah `kara`; nama produk yang tampil di aplikasi adalah
**KaKap (Kasir Lengkap)**. KaKap adalah web app kasir untuk penjaga warung dan
usaha mikro di Indonesia. Pengguna dapat mencatat penjualan dengan suara atau
teks, memeriksa draft sebelum menyimpan, mengelola stok dan HPP, mencatat
kasbon/cicilan, membaca laporan usaha, dan membagikan katalog etalase publik
yang mengarahkan pemesan ke WhatsApp.

Masalah yang dituju: pemilik/penjaga warung sering melayani pelanggan sambil
mengingat barang, jumlah, harga, uang tunai, stok, dan utang. UI mencoba
mempercepat pencatatan tanpa menghilangkan kendali manusia: suara hanya
menghasilkan draft; pengguna tetap membaca, mengoreksi, lalu mengonfirmasi.

KaKap bukan:

- payment gateway atau pemroses transfer/kartu;
- sistem akuntansi berstandar audit atau pengganti pembukuan resmi;
- jaminan bahwa hasil speech recognition atau AI selalu benar;
- aplikasi offline penuh: antrean tertentu bisa disimpan lokal, tetapi akun,
parser server, laporan, dan sinkronisasi memerlukan koneksi.

## 2. Pengguna, peran, dan batas akses

- **Kasir/staf** menjalankan penjualan dan melihat informasi operasional yang
  dibatasi. Harga jual diperlukan untuk transaksi, tetapi HPP, nilai modal,
  laba, dan sebagian detail laporan hanya ditampilkan dalam Mode Pemilik.
- **Pemilik** mengelola katalog, HPP, kulakan, pelanggan/kasbon, laporan,
  pengaturan toko, koreksi/void, tutup hari, dan fitur lain yang memerlukan
  otorisasi pemilik.
- **Demo** memakai identitas autentikasi dan toko demo yang terisolasi per sesi,
  bukan satu toko demo bersama. PIN contoh pada fixture demo adalah `1234` dan
  hanya untuk demonstrasi, bukan untuk akun sungguhan.
- **Pengunjung etalase publik** hanya boleh membaca informasi toko dan produk
  yang dipublikasikan; tidak mendapat akses ke ledger, transaksi, HPP, atau
  data internal.

Sesi user diverifikasi melalui Supabase Auth. `getSession()` membaca claim
terverifikasi, lalu memeriksa `profiles` dan `shops`. Akun biasa harus punya
profile role owner dan `shops.owner_id` yang cocok dengan user. Akun demo harus
memiliki role demo, identitas demo instance, dan toko tanpa owner biasa.
Pemanggilan query data tenant dari route menggunakan `session.shopId`, bukan ID
toko dari body request.

Mode Pemilik adalah pemeriksaan tambahan, bukan login kedua: PIN disimpan dalam
bentuk hash; token/cookie mode pemilik HMAC ditandatangani, `HttpOnly`,
`SameSite=Strict`, `Secure` pada production, diikat ke user+toko, dan berumur
pendek (20 menit menurut implementasi saat ini). Route sensitif tetap harus
memeriksa session dan mode pemilik di server; menyembunyikan tombol di UI saja
tidak cukup.

## 3. Teknologi dan bentuk aplikasi

- Next.js 16 App Router, React 19, TypeScript.
- Supabase Auth untuk autentikasi.
- Supabase PostgreSQL untuk data toko, produk, pelanggan, transaksi, ledger,
  laporan, dan rate limit.
- Supabase Storage tersedia untuk aset toko.
- `@supabase/ssr` mengelola session/cookie browser dan server.
- Server menggunakan Supabase secret key melalui `createAdminClient()`.
  Secret key melewati RLS, sehingga setiap route server wajib autentikasi,
  otorisasi, dan membatasi setiap query dengan tenant `shopId`.
- Zod memvalidasi payload; helper security membaca body dengan batas ukuran dan
  membersihkan struktur input.
- Gemini opsional untuk interpretasi bahasa; parser lokal adalah fallback.
- Lucide untuk ikon, QR code untuk fitur etalase, Playwright untuk E2E, axe
  untuk pemeriksaan aksesibilitas.
- Mongoose/MongoDB masih ada sebagai dependency/test legacy dari arsitektur
  terdahulu; route runtime yang diperiksa sekarang memakai Supabase, bukan
  MongoDB.

Alur request ringkas:

1. Browser memanggil UI/API Next.js.
2. `proxy.ts` menangani refresh cookie Supabase.
3. API route memverifikasi session menggunakan `getSession()`.
4. Route memvalidasi input dan memeriksa hak akses, termasuk Mode Pemilik jika
   perlu.
5. Route memakai Supabase server client. Untuk operasi finansial tertentu,
   route memanggil PostgreSQL RPC transaksional.
6. API mengembalikan hasil/error yang dipakai UI untuk menampilkan status.

## 4. Halaman utama

| Route | Kegunaan |
|---|---|
| `/` | Landing page, penjelasan produk, CTA dan contoh struk/demo. |
| `/login` | Login, pendaftaran, dan masuk demo. |
| `/kasir` | Ringkasan hari ini, kasir suara/ketik, konfirmasi draft, struk, transaksi terbaru. |
| `/kasbon` | Cari pelanggan, saldo piutang, riwayat ledger, catat pembayaran/cicilan. |
| `/katalog` | Cari dan kelola barang, harga, stok, unit, HPP/ambang stok (detail pemilik digate). |
| `/laporan` | Ringkasan, tren, kesehatan usaha, produk terlaris, ekspor/tutup hari sesuai role. |
| `/pengaturan` | Profil toko, PIN/Mode Pemilik, opsi demo/sesi dan pengaturan terkait. |
| `/toko/[slug]` | Etalase publik untuk toko/produk publik. |

`AppShell` memberi navigasi aplikasi dan status online/offline. `VoiceCashier`
menangani input suara/teks, draft, edit, simpan, struk, antrean offline, dan
status sinkronisasi. UI memiliki state loading, error, kosong, dan sukses pada
berbagai alur; jangan menyimpulkan semua state di semua halaman telah diuji
manual hanya dari keberadaan komponen.

## 5. Data dan relasi domain

Skema utama berada di `supabase/migrations`. Tabel inti:

- `shops`: identitas toko, slug, kontak/tagline, target harian, owner, flag demo.
- `profiles`: kaitan user Auth ke toko, role owner/demo, metadata isolasi demo.
- `products`: nama, aliases, harga jual, HPP, revisi HPP, stok, satuan,
  ambang stok, flag publik.
- `customers`: nama/kontak, saldo cache `debt_balance`.
- `transactions`: header transaksi, jenis, total, pembayaran awal, customer,
  asal input, transkrip, status void, idempotency key, fingerprint request.
- `transaction_items`: snapshot nama, kuantitas, harga jual, HPP, dan data revisi
  HPP per item. Snapshot biaya/harga historis diperlukan agar laporan lama tidak
  ikut berubah saat katalog diedit.
- `ledger_entries`: mutasi `debt` atau `payment` pada saldo pelanggan, termasuk
  referensi transaksi dan key deduplikasi.
- `day_closes`: ringkasan penutupan kas per toko dan tanggal.
- `rate_limit_buckets`: bucket pembatasan request yang dibagi lintas instance.

Uang diperlakukan sebagai Rupiah integer pada validasi API dan operasi transaksi
utama; kuantitas dapat berupa bilangan sampai dua desimal. Skema SQL menggunakan
`numeric` untuk nominal/kuantitas dan constraints untuk nilai/relasi. Jangan
menganggap data lama pasti sudah memenuhi aturan yang sekarang: migrasi,
riwayat schema hosted, dan rekonsiliasi legacy memerlukan pemeriksaan terpisah.

## 6. Alur bisnis penting

### Penjualan tunai

1. Pengguna berbicara atau mengetik.
2. Parser menghasilkan intent, nama barang, jumlah, kandidat pelanggan, dan
   catatan ketidakpastian.
3. UI menampilkan draft yang bisa diperiksa dan dikoreksi.
4. Saat disimpan, server memvalidasi request dan mengirim intent serta item ke
   `create_transaction_atomic`.
5. Fungsi SQL menyelesaikan barang dalam tenant, mengambil harga/HPP katalog
   dari database (bukan mempercayai nilai harga dari klien untuk penjualan),
   memeriksa stok dan total, mengunci record relevan, mengurangi stok, lalu
   menulis transaksi serta item sebagai satu operasi database.
6. Client menampilkan struk/status tersimpan setelah server mengonfirmasi.

Penolakan stok/validasi/konflik harus ditampilkan. Jika koneksi putus setelah
server mungkin sudah commit, jangan membuat transaksi baru dengan key lain;
retry dengan idempotency key semula agar server mengembalikan hasil replay.

### Penjualan kasbon

Penjualan kredit menyimpan transaksi dan membuat ledger debt untuk sisa setelah
DP. Pelanggan harus teridentifikasi; jumlah DP tidak boleh lebih dari total.
Saldo pelanggan diringkas dalam `debt_balance`, sementara ledger adalah jejak
mutasi yang menjelaskan asal saldo. Harga dan HPP item disimpan sebagai snapshot.

### Pembayaran cicilan

Route pembayaran memerlukan Mode Pemilik dan memanggil
`record_debt_payment_atomic`. Fungsi memvalidasi pelanggan/nominal, mengunci
pelanggan, membaca saldo ledger, menolak pembayaran melebihi saldo, mencatat
entry payment, dan memperbarui saldo dalam satu transaksi DB. Fingerprint
payload + idempotency key membedakan retry identik dari pemakaian key untuk
pembayaran yang berbeda.

### Kulakan/restock

Kulakan memerlukan Mode Pemilik. Input jumlah dan biaya diverifikasi server.
RPC transaksi saat ini membuat atau memperbarui produk/stok dan menyimpan
snapshot harga/HPP/revisi untuk keperluan void dan histori. Total agregat
transaksi dibatasi Rp100.000.000 oleh implementasi RPC yang ada di workspace;
deployment hanya memperoleh aturan itu setelah migration terkait benar-benar
diterapkan dan diverifikasi.

### Void/koreksi transaksi

Void bukan menghapus histori. Route memerlukan Mode Pemilik dan memanggil
`void_transaction_atomic`, yang menandai transaksi void serta membalik stok dan
koreksi ledger yang relevan dalam transaksi. Kulakan yang stoknya sudah terpakai
tidak boleh dibalik sehingga menghasilkan stok negatif. Nominal reversal adalah
rekonsiliasi ledger; sistem tidak dapat membuktikan bahwa uang fisik benar-benar
telah dikembalikan ke pelanggan.

### Tutup hari dan laporan

Laporan menggunakan tanggal/zona Asia/Jakarta, mengecualikan transaksi void
sebagai penjualan, menghitung omzet dan untung kotor dari snapshot item, utang
baru/pembayaran dari ledger, serta stok menipis dan ringkasan tren. “Untung
kotor” bukan laba bersih: biaya operasional, pajak, kehilangan, dan seluruh
arus kas di luar pencatatan aplikasi tidak otomatis diketahui.

Perbedaan penting: `POST /api/reports/close-day` pada source yang diperiksa
masih membaca transaksi/ledger, menghitung ringkasan di route, lalu menyimpan
`day_closes` melalui operasi terpisah. Jangan menyebut tutup hari sebagai
snapshot atomik/transaksional sampai route/RPC dan uji race/snapshot membuktikan
hal tersebut. Unique key toko+tanggal mencegah duplikasi tanggal, tetapi bukan
bukti semua pembacaan terjadi pada satu snapshot DB.

## 7. Suara dan interpretasi bahasa

Web Speech API browser mengubah suara menjadi teks jika browser/perangkat
mendukungnya. Pengguna masih dapat mengetik jika mic tidak tersedia. Teks
diteruskan ke `POST /api/parse`, yang:

- membatasi panjang transkrip dan rate limit per toko;
- mengambil katalog/alias produk serta nama pelanggan milik toko;
- mencoba Gemini jika `GEMINI_API_KEY` tersedia;
- memvalidasi hasil model dengan schema;
- jika gagal/timeout/tidak tersedia, memakai aturan parser lokal;
- mencocokkan hasil kembali ke katalog lokal untuk mendapatkan identitas,
  harga/HPP/stok dan kandidat pelanggan;
- mengirim hasil draft ke UI untuk diperiksa sebelum mutasi.

Gemini bukan sumber kebenaran harga/stok. RPC transaksi menghitung/memvalidasi
ulang nilai finansial terhadap database. Field nomor telepon pelanggan tidak
ditambahkan sebagai konteks Gemini, tetapi teks transkrip dan nama barang/
pelanggan dapat berisi data pribadi; jika dikirim, nilai itu keluar ke provider
AI. Ucapan juga mungkin diproses oleh layanan speech recognition browser.
Jangan masukkan data pribadi ke demo/prompt saat AI aktif tanpa persetujuan.

Parser saat ini memuat katalog dan pelanggan dengan pagination sampai seluruh
record ditemukan, lalu melakukan matching di memori. Ini membantu matching
fuzzy lokal, tetapi biaya latency/memori meningkat sesuai ukuran tenant.
Pengukuran katalog 1.000 produk bukan benchmark endpoint parser atau database
hosted. Blind set terakhir di laporan lama 24/30; itu bukan bukti akurasi
produksi. Jangan menambah klaim akurasi umum dari corpus pengembangan.

## 8. Offline dan PWA

- `public/sw.js`, manifest, ikon, dan komponen service worker mendukung
  installability dan cache shell/aset publik dasar.
- Transaksi (tunai/kasbon/restock) dan pembayaran tertentu dapat disimpan dalam
  antrean browser `localStorage` dengan namespace per `shopId`.
- Item antrean mempunyai idempotency key, waktu antre, payload, dan status/
  alasan sinkronisasi. Koneksi kembali memicu upaya flush.
- Error validasi dapat dibuka sebagai draft untuk diperbaiki; item dipertahankan
  sampai server berhasil atau pengguna menghapusnya secara sadar.
- Payload antrean divalidasi saat dibaca dan dikirim; data corrupt/cross-shop
  tidak boleh diam-diam menimpa antrean.
- `localStorage` bukan database aman terenkripsi, bukan backup, dan dapat hilang
  jika data browser dihapus/perangkat rusak. Jangan menyimpan data sensitif
  sungguhan di perangkat bersama.
- Shell offline tidak berarti login, parser server, laporan, katalog terbaru,
  atau sinkronisasi dapat berjalan tanpa server. Uji perangkat nyata tetap
  diperlukan.

## 9. Peta API utama

Semua endpoint harus dievaluasi berdasarkan implementasi route saat ini,
khususnya autentikasi, Mode Pemilik, tenant filter, input validation, status
HTTP, rate limiting, dan kemungkinan side effect.

| Endpoint | Fungsi |
|---|---|
| `/api/auth/login`, `/register`, `/logout`, `/me` | Session/auth user dan pemeriksaan session aplikasi. |
| `/api/auth/demo` | Membuat session/toko demo terisolasi, dengan limiter. |
| `/api/auth/owner-mode` dan `/api/shop/pin` | Verifikasi PIN serta aktivasi/kunci Mode Pemilik. |
| `/api/demo/reset` | Reset data demo untuk tenant yang terotorisasi. |
| `/api/products`, `/api/products/[id]` | Baca/pagination/search, tambah, ubah, hapus barang. |
| `/api/customers`, `/api/customers/[id]/ledger` | Daftar/cari pelanggan, saldo dan riwayat ledger. |
| `/api/parse` | Interpretasi transkrip, bukan mutasi finansial. |
| `/api/transactions` | Membuat sale, sale_credit, atau restock melalui RPC atomik. |
| `/api/transactions/[id]/void` | Koreksi transaksi melalui RPC atomik. |
| `/api/debts/payments` | Mencatat pembayaran melalui RPC atomik. |
| `/api/reports/daily` | Ringkasan hari/tren dan data pemilik sesuai mode. |
| `/api/reports/daily/export` | Ekspor CSV tanggal tertentu; bukan backup lengkap seluruh akun. |
| `/api/reports/close-day` | Membuat ringkasan tutup hari; saat ini belum terbukti snapshot atomik. |
| `/api/shop` | Membaca/mengubah profil toko yang diizinkan. |
| `/api/storefront/[slug]` | Data publik etalase, seharusnya hanya field publik. |
| `/api/health`, `/api/supabase-health` | Pemeriksaan konektivitas dasar, bukan jaminan semua fitur sehat. |

## 10. Keamanan, privasi, dan batas kepercayaan

- Jangan pernah mencetak, menaruh di prompt, atau commit nilai secret dari
  `.env.local`, hosting provider, Supabase, atau Gemini.
- `NEXT_PUBLIC_SUPABASE_URL` dan publishable key adalah konfigurasi publik;
  `SUPABASE_SECRET_KEY` server-only, tanpa prefix `NEXT_PUBLIC_`.
- Admin/service-role client mem-bypass RLS. Jangan menambah route yang
  menggunakan client ini tanpa memverifikasi session, owner role/Mode Pemilik
  jika perlu, dan membatasi semua read/write pada `session.shopId`.
- RLS/migration lokal dan schema hosted mungkin tidak selaras. Kode saja tidak
  membuktikan policy telah berlaku pada project hosted.
- Input API dibatasi dan divalidasi dengan Zod/helper body. Validasi klien
  hanya untuk UX; server dan database harus jadi otoritas.
- Rate limit persisten dipakai pada beberapa endpoint sensitif; periksa route
  spesifik, jangan menganggap semua API rate-limited.
- Hindari log yang berisi transkrip, customer records, token, secrets, atau
  payload finansial lengkap.
- CSV harus menetralkan nilai teks yang dapat ditafsirkan spreadsheet sebagai
  formula.
- Storefront hanya boleh menampilkan data yang sengaja dipublikasikan.
- Gemini optional; nama pelanggan dan transkrip adalah data yang bisa keluar
  ke vendor. Provider, data retention, dan aturan kompetisi perlu dikonfirmasi.
- CORS/CSRF, CSP, cookie, request-size, lockout, dan izin route perlu diuji
  terhadap versi/migration hosted yang benar. Jangan klaim “aman total”.

## 11. Setup dan pengembangan lokal

Persyaratan README: Node.js 20+, npm, browser modern; backend yang dijalankan
oleh aplikasi adalah Supabase hosted, bukan database lokal otomatis. Gemini
optional.

Windows:

```powershell
cd C:\Projects\techcomfest-2027\kara
npm ci
Copy-Item .env.example .env.local
```

Isi environment lokal secara lokal saja:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
NEXT_PUBLIC_APP_URL=http://localhost:3000
GEMINI_API_KEY=
```

Jangan salin nilai real ke chat atau commit. Periksa `.env.example` dan
`scripts/check-production-env.ts` untuk kontrak versi saat ini. Untuk demo,
Supabase Auth perlu konfigurasi anonymous sign-in atau fallback Auth yang
sesuai. README mendokumentasikan `npm run dev` lalu membuka
`http://localhost:3000`.

Perintah pemeriksaan yang tersedia:

```powershell
npm test
npx tsc --noEmit
npm run lint
npm run build
npm audit
npm run evaluate:parser
npm run e2e
```

E2E production menulis data dan harus diarahkan hanya ke QA/disposable project
yang disetujui. `npm run e2e` dapat bergantung pada konfigurasi server/backend
yang sedang berjalan; jangan berasumsi test otomatis memakai Supabase lokal.
Tinjau script runner sebelum menjalankan test yang mengubah data.

## 12. Status workspace yang dibaca (18 Desember 2026)

Ini adalah snapshot pemeriksaan, bukan klaim bahwa seluruh perubahan telah
di-commit atau di-deploy:

- Branch terlihat `main`, HEAD `96a239b` (`FIX MIC`).
- Worktree memiliki banyak perubahan staged, unstaged, rename migration, file
  baru, serta perubahan terkait pagination, parser, laporan, offline cashier,
  dan finansial. Artinya jangan menganggap tree bersih atau bahwa isi working
  tree sama dengan HEAD.
- Source route transaksi, pembayaran, dan void saat ini memanggil RPC
  `create_transaction_atomic`, `record_debt_payment_atomic`, dan
  `void_transaction_atomic`.
- Migration yang mendefinisikan RPC finansial ada pada working tree, tetapi
  status file migration berubah/baru dan perlu direkonsiliasi sebelum dianggap
  siap deploy. Route close-day masih melakukan beberapa query lalu insert,
  berbeda dari RPC finansial tersebut.
- `docs/PROJECT-EXPLANATION.md`, README, laporan audit, dan demo runbook tidak
  seluruhnya sejalan. Sebagian dokumen mengandung snapshot MongoDB lama atau
  klaim finansial sebelumnya; ikuti source aktif terbaru dan migration lokal,
  lalu tandai mana yang belum diverifikasi hosted.
- Hasil audit lama bertanggal 15 Desember 2026 tidak otomatis memvalidasi
  perubahan 18 Desember yang sedang ada. Pada sesi penyusunan brief ini, tidak
  dijalankan ulang build, test, npm audit, migration, atau E2E pada database
  hosted.
- Tidak ada operasi deployment, migrasi hosted, atau transaksi pada toko nyata
  yang dilakukan untuk menyusun brief ini.

## 13. Batas dan pertanyaan teknis yang perlu dijaga

1. **Migration parity:** apakah migration yang ada di repo sama dengan schema
   hosted? Verifikasi secara read-only/QA dulu. Jangan `db push`, `db reset`,
   `db pull --remote`, atau menerapkan migration ke data hosted tanpa review,
   rencana rollback, backup, dan persetujuan eksplisit.
2. **Atomic financial writes:** RPC transaksi, cicilan, dan void ada di source;
   pastikan migration yang benar ter-commit, grants tepat, dan test PostgreSQL
   benar-benar menjalankan fungsi tersebut. Jangan menyimpulkan hanya dari
   wrapper route.
3. **Close-day race/snapshot:** saat ini route tidak memanggil atomic RPC.
   Analisis konsistensi transaksi/ledger yang datang ketika close sedang dibuat.
4. **Parser scale/quality:** semua produk dan pelanggan masih dimuat melalui
   fetch paginated untuk fuzzy matching; ukur query, payload, latency, dan
   kualitas typo/alias/nama ambigu sebelum menerapkan candidate cap.
5. **Account/schema recovery:** profile role/shop dan owner_id harus konsisten.
   Jangan mengubah akun hosted tanpa pemilik data menyetujui prosedur pemulihan.
6. **AI privacy and speech:** pastikan data apa yang dikirim ke Gemini dan
   provider speech pada browser; dapatkan keputusan privasi/panitia sebelum
   memakai data asli.
7. **Offline guarantee:** antrean localStorage bukan durability guarantee.
   Uji crash, storage penuh, dua tab, session expiry, dan jaringan hilang setelah
   server commit.
8. **Operational readiness:** SMTP/email verification, redirect allowlist,
   CAPTCHA/leaked-password protection, backups/restore, monitoring, Vercel
   configuration, domain, dan runbook belum dibuktikan hanya oleh source.
9. **Human validation:** lima pemilik warung, mic/perangkat Android, kondisi
   bising, keyboard manual lengkap, dan zoom 200% perlu dilakukan manusia.
10. **Competition policy:** konfirmasi aturan TechComFest 2027 mengenai bantuan
    AI, layanan Gemini, atribusi, dan pengungkapan sebelum demo.

## 14. Instruksi untuk Claude saat membantu proyek

Gunakan brief ini sebagai konteks, bukan sebagai bukti source yang tidak
dilihat. Saat pengguna memberikan potongan source, log, atau snapshot:

- bedakan fakta kode, dokumentasi, inferensi, dan asumsi;
- sebut versi/snapshot yang menjadi dasar analisis;
- gunakan label **TERBUKTI**, **GAGAL**, atau **BELUM DIUJI** dengan perintah
  dan hasil yang sebenarnya;
- jangan klaim test/build/migration/deploy berhasil jika tidak dijalankan;
- pertahankan perubahan staged/unstaged yang bukan bagian tugas; jangan reset,
  checkout, atau hapus perubahan pengguna;
- untuk perubahan keuangan, tulis tes regresi yang mereproduksi bug, perbaiki
  akar masalah, dan verifikasi concurrency, idempotency, rollback, dan
  tenant-isolation;
- jangan mengakses atau mengubah Supabase hosted, memakai layanan berbayar,
  mengirim data pribadi ke AI, atau menjalankan E2E mutatif tanpa otorisasi;
- jika perlu bukti source tambahan, minta hanya file/log yang relevan atau
  minta pengguna menempelkan output yang sudah disanitasi—jangan meminta
  credentials/secrets;
- jangan menyebut produk “siap production/lomba” sebelum migration hosted,
  QA deployment, keamanan, backup, E2E, perangkat nyata, dan validasi manusia
  diselesaikan;
- jika suatu temuan bergantung pada source yang tidak tersedia, nyatakan
  ketidakpastian daripada mengarang implementasi.

## 15. Referensi dalam repo

- `README.md`: setup, environment, deployment, dan batas demo.
- `docs/PROJECT-EXPLANATION.md`: arsitektur, tetapi sebagian bagian perlu
  diselaraskan dengan source dan migration yang lebih baru.
- `docs/demo-script.md`: rehearsal, demo 3 menit dan walkthrough, fallback,
  checklist, serta batas klaim; fixture dan langkah demo tetap perlu diverifikasi
  terhadap handler demo saat ini.
- `app/api`: implementasi route aktif.
- `lib/auth.ts`, `lib/owner-mode.ts`, `lib/security.ts`: session, owner mode,
  dan validasi/keamanan.
- `lib/parser.ts`, `lib/normalizer.ts`, `lib/fuzzy.ts`: parsing dan matching.
- `lib/offline-queue.ts`: queue transaksi/pembayaran browser.
- `supabase/migrations`: schema, grants, RLS, indexes, RPC functions.
- `tests/`, `tests/e2e/`: unit/integration/browser tests dan fixtures.
