# Panduan Lengkap Proyek KaKap

Dokumen ini menjelaskan implementasi KaKap berdasarkan source code dan hasil pengujian yang tercatat pada 15 Desember 2026. Cocok untuk onboarding developer, bahan presentasi, dokumentasi teknis, dan dasar penjelasan kepada juri.

> **Ringkasan siap salin**
>
> KaKap adalah aplikasi kasir berbasis web untuk warung dan usaha mikro. Pengguna dapat mencatat penjualan, kasbon, kulakan, stok, dan laporan melalui ucapan atau input teks. Aplikasi dibuat dengan Next.js 16, React 19, TypeScript, MongoDB, dan Mongoose. Input suara diubah menjadi transkrip oleh kemampuan speech recognition browser, lalu server mencoba memahami transkrip dengan Gemini 2.5 Flash jika API key tersedia. Jika layanan AI tidak tersedia, parser aturan lokal menjadi fallback. Hasil parser selalu menjadi draft yang harus diperiksa dan dikonfirmasi sebelum transaksi disimpan. Server menghitung ulang harga berdasarkan katalog, mencatat Rupiah sebagai bilangan bulat, membatasi data berdasarkan toko, dan menggunakan transaksi MongoDB serta kunci idempotensi untuk mengurangi risiko mutasi ganda. KaKap juga menyediakan katalog, buku kasbon, laporan, tutup hari, etalase publik, ekspor CSV harian, dan antrean transaksi tertentu ketika koneksi terputus. Pengujian otomatis lokal lulus, tetapi validasi pemilik warung sungguhan, perangkat Android/mikrofon fisik, zoom 200%, aturan AI lomba, dan database deployment nyata masih terbuka.

## 1. Identitas dan tujuan produk

KaKap berfokus pada masalah pencatatan harian warung: penjaga sering melayani pelanggan sambil melakukan banyak tugas, sehingga mengetik transaksi satu per satu terasa lambat dan pencatatan kasbon atau stok mudah tertunda.

Tujuan produk:

- Mempercepat pencatatan transaksi dengan ucapan atau teks.
- Menampilkan draft yang bisa diperiksa dan dikoreksi sebelum disimpan.
- Menghubungkan penjualan dengan stok dan, bila perlu, saldo kasbon.
- Menyajikan angka dasar usaha melalui laporan dan tutup hari.
- Menyediakan etalase publik yang dapat mengarahkan pemesanan ke WhatsApp.
- Tetap mempertahankan input ketik sebagai cara utama cadangan bila mikrofon tidak tersedia.

KaKap bukan sistem pembayaran digital. Etalase membentuk pesanan untuk diteruskan ke WhatsApp; tidak ada pemrosesan pembayaran di aplikasi.

## 2. Teknologi dan pembagian tugas

| Teknologi | Peran |
|---|---|
| Next.js 16 App Router | Halaman, layout, rendering, dan API Route Handlers |
| React 19 | Komponen antarmuka dan interaksi browser |
| TypeScript | Tipe untuk halaman, komponen, API, dan logika domain |
| MongoDB + Mongoose | Penyimpanan akun, toko, barang, transaksi, ledger, dan batas permintaan |
| Zod | Validasi payload dan hasil parser |
| Jose | Penerbitan dan verifikasi JWT |
| bcryptjs | Hash kata sandi dan PIN pemilik |
| Gemini 2.5 Flash | Opsi pemahaman bahasa pada server; membutuhkan `GEMINI_API_KEY` |
| Web Speech API | Speech recognition di browser yang mendukungnya; bergantung browser dan perangkat |
| Playwright + axe | Uji browser, alur aplikasi, ukuran layar, dan pemeriksaan aksesibilitas otomatis |
| MongoDB Memory Server | Database replica set in-memory untuk test integrasi/E2E |

Pemisahan sederhananya:

1. **Browser** mengumpulkan ucapan atau teks, menampilkan draft, dan mengirim aksi pengguna.
2. **Next.js server** memeriksa sesi, izin, payload, tenant, dan aturan bisnis.
3. **MongoDB** menjadi sumber data akhir untuk harga, stok, transaksi, dan saldo.
4. **Gemini**, jika dikonfigurasi, hanya membantu menafsirkan bahasa; Gemini bukan sumber harga, stok, atau kebenaran saldo.

## 3. Peta halaman

| URL | Fungsi |
|---|---|
| `/` | Landing page, pengenalan produk, dan contoh struk |
| `/login` | Login, pendaftaran, dan masuk demo |
| `/kasir` | Input suara/teks, pemeriksaan draft, penjualan, dan antrean offline |
| `/kasbon` | Pencarian pelanggan, saldo piutang, riwayat, dan pembayaran cicilan |
| `/katalog` | Daftar barang, pencarian, stok, harga, HPP, alias, dan barang menipis |
| `/laporan` | Ringkasan hari ini, tren, transaksi, stok, dan tutup hari sesuai izin |
| `/pengaturan` | Profil toko, PIN, mode pemilik/kasir, serta pengaturan terkait toko |
| `/toko/[slug]` | Etalase publik berisi data toko dan produk yang ditandai publik |

Navigasi mobile memakai empat tujuan kerja utama: Jual, Stok, Kasbon, dan Laporan. Pengaturan tersedia terpisah. Pada layar lebar, navigasi desktop menampilkan seluruh item termasuk Pengaturan.

## 4. Peta source code

```text
app/
  page.tsx                 landing
  login/page.tsx           login dan pendaftaran
  kasir/page.tsx           halaman kasir
  kasbon/page.tsx          buku kasbon
  katalog/page.tsx         katalog dan stok
  laporan/page.tsx         laporan dan tutup hari
  pengaturan/page.tsx      pengaturan toko
  toko/[slug]/page.tsx     etalase publik
  api/                     API Route Handlers

components/
  AppShell.tsx             shell, navigasi, status jaringan, mode kasir
  VoiceCashier.tsx         input, draft, simpan, struk, antrean offline
  DigitalReceiptModal.tsx  struk digital
  OwnerPinGate.tsx         dialog PIN dan pengelolaan mode pemilik
  StorefrontQRModal.tsx    QR etalase
  ServiceWorker.tsx        registrasi service worker

lib/
  auth.ts                  cookie sesi JWT dan mode pemilik
  db.ts                    koneksi MongoDB dan transaksi
  parser.ts                parser AI/fallback dan pemetaan katalog
  normalizer.ts            normalisasi ucapan, angka, dan slang nominal
  fuzzy.ts                 pencocokan nama produk/pelanggan
  money.ts                 operasi nominal dan kuantitas
  debt-balance.ts          inisialisasi/rekonsiliasi saldo kasbon lama
  offline-queue.ts         antrean lokal dan sinkronisasi ulang
  rate-limit.ts            pembatas permintaan persisten
  security.ts              pembacaan body, sanitasi, ObjectId, regex
  date.ts                  rentang tanggal Asia/Jakarta
  *-list.ts                pagination dan agregasi daftar
  *-metrics.ts             metrik laporan berbasis agregasi
  close-day.ts             perhitungan tutup hari
  csv.ts                   escaping CSV dan netralisasi formula
  seed-data.ts             fixture dan tenant demo terisolasi

models/
  Shop.ts
  User.ts
  Product.ts
  Customer.ts
  Transaction.ts
  LedgerEntry.ts
  DayClose.ts
  RateLimitBucket.ts

tests/
  *.test.ts                unit dan integrasi
  e2e/core.spec.ts         alur Playwright
  fixtures/                corpus intent, entitas, dan blind parser

docs/
  PROJECT-EXPLANATION.md   dokumen ini
  PROGRESS.md              progres dan bukti
  audit/                   laporan audit dan artefak pengujian
```

`.next`, `node_modules`, file cache, dan `.env.local` bukan source yang perlu disalin ke laporan proyek. File `.env.local` bersifat lokal dan tidak boleh dibagikan atau di-commit.

## 5. Model data dan relasi

Semua data bisnis utama terikat ke `shopId`. API internal mengambil `shopId` dari sesi yang telah diverifikasi, bukan menerima toko tujuan dari pengguna untuk menentukan otorisasi.

| Model | Data utama | Makna |
|---|---|---|
| `Shop` | nama, slug, tagline, WhatsApp, target harian, hash PIN, pemilik, status demo | Batas tenant dan konfigurasi toko |
| `User` | email, hash kata sandi, `shopId`, role | Akun yang masuk ke toko |
| `Product` | nama, alias, harga, HPP, revisi HPP, stok, satuan, batas stok, status publik | Katalog dan inventaris |
| `Customer` | nama, nomor kontak, saldo kasbon opsional | Buku pelanggan dan saldo tersimpan |
| `Transaction` | jenis, item, total, pelanggan, dibayar, sumber, transkrip, idempotency key, status void | Catatan penjualan atau kulakan |
| `LedgerEntry` | pelanggan, jenis debt/payment, nominal, transaksi terkait, idempotency key | Riwayat mutasi piutang |
| `DayClose` | tanggal Jakarta, kas buka/masuk/keluar/tutup, utang, selisih, catatan | Snapshot tutup hari |
| `RateLimitBucket` | hash kunci, awal jendela, hitungan, kedaluwarsa | Kuota lintas proses berbasis MongoDB |

Indeks penting:

- Nama produk unik di dalam toko: `{ shopId, name }`.
- Transaksi dicari berdasarkan toko dan waktu.
- Kunci idempotensi transaksi unik di dalam toko.
- Kunci idempotensi ledger unik hanya ketika nilainya tersedia, sehingga entri ledger lama tanpa kunci tetap valid.
- Satu tutup hari per toko per `dateKey`.
- Bucket rate limit unik per hash kunci dan awal jendela, dengan indeks TTL.

Angka stok dan kuantitas disimpan sebagai angka. Kuantitas transaksi dapat memiliki maksimal dua angka desimal; nominal uang menggunakan Rupiah integer. HPP item disalin ke transaksi ketika terjadi agar perubahan HPP katalog berikutnya tidak mengubah laba historis.

## 6. Alur penjualan, uang, stok, dan kasbon

### 6.1 Penjualan tunai

1. Pengguna mengucapkan atau mengetik permintaan.
2. Sistem membuat draft dengan item, kuantitas, calon pelanggan, dan total sementara.
3. Pengguna memeriksa atau mengedit draft.
4. Browser mengirim `POST /api/transactions` dengan idempotency key.
5. Server memvalidasi payload, memeriksa sesi, dan membatasi semua pencarian pada `shopId`.
6. Untuk barang katalog, server membaca harga dan HPP dari database; nilai dari browser bukan sumber harga akhir.
7. Server menghitung ulang total, mengurangi stok dengan syarat stok mencukupi, dan menyimpan transaksi.
8. Server mengembalikan hasil; UI memperbarui ringkasan dan menampilkan struk.

Contoh data fixture:

```text
2 Nasi Goreng x Rp15.000 = Rp30.000
1 Es Teh       x Rp5.000  = Rp5.000
Total                      = Rp35.000
```

### 6.2 Penjualan kasbon

Untuk transaksi `sale_credit`, API mensyaratkan pelanggan. Pembayaran awal tidak boleh lebih besar dari total.

```text
Total transaksi       Rp35.000
Uang muka             Rp20.000
Kasbon baru           Rp15.000
```

Dalam transaksi database, aplikasi menyimpan transaksi, memastikan saldo pelanggan tersedia untuk data lama, menambah entri `debt` sebesar Rp15.000, dan menaikkan saldo tersimpan pelanggan sebesar nilai yang sama. Jika salah satu mutasi gagal, transaksi database harus dibatalkan.

### 6.3 Pembayaran kasbon

`POST /api/debts/payments` hanya untuk Mode Pemilik. Server:

- Mencari pelanggan dalam toko sesi.
- Menginisialisasi `debtBalance` dari ledger ketika pelanggan lama belum mempunyai saldo tersimpan.
- Menolak nominal lebih besar dari saldo.
- Mengurangi saldo dengan pembaruan bersyarat.
- Menambah entri ledger `payment`.
- Menggunakan idempotency key agar retry tidak mencatat pembayaran dua kali.

Nominal pembayaran dan ledger disimpan sebagai integer Rupiah. Perlombaan dua pembayaran atas saldo terbatas diuji agar tidak membuat saldo negatif.

### 6.4 Kulakan

Kulakan memerlukan Mode Pemilik. Jika barang sudah ada, stok bertambah dan HPP diperbarui berdasarkan data kulakan; informasi HPP sebelumnya dan revisinya disimpan pada item transaksi untuk mendukung koreksi. Jika barang belum ada, endpoint transaksi dapat membuat barang pada alur restock.

### 6.5 Pembatalan/koreksi transaksi

Koreksi bukan menghapus riwayat. Endpoint void menandai transaksi asal dengan alasan dan waktu, lalu membalik efek stok serta kasbon yang dapat dibalik. Aksi ini memerlukan Mode Pemilik.

Pengaman yang ada:

- Transaksi hanya dapat di-void sekali.
- Void kulakan ditolak jika stok yang akan dikurangi sudah tidak cukup.
- HPP sebelumnya hanya dipulihkan bila revisi HPP belum berubah setelah kulakan tersebut.
- Void penjualan kasbon dapat ditolak jika cicilan berikutnya belum dapat dialokasikan dengan aman.
- Transaksi dan mutasi pembalik tetap dapat diaudit.

Aplikasi mencatat arus balik yang diharapkan dari data transaksi; aplikasi tidak dapat membuktikan uang tunai benar-benar dikembalikan secara fisik.

### 6.6 Atomisitas dan idempotensi

`runWithOptionalTransaction` menjalankan pekerjaan dalam sesi/transaksi MongoDB. Tidak ada fallback standalone yang diam-diam menganggap beberapa operasi terpisah setara dengan transaksi atomik. Konfigurasi produksi yang tidak dapat menjalankan transaksi harus diperbaiki, bukan dianggap sukses.

Idempotency key menyamakan retry dari permintaan yang sama. Unique index menjadi pertahanan database ketika request paralel tiba bersamaan. Test mengirim 20 request paralel untuk operasi sale, restock, dan pembayaran; hasil yang diharapkan adalah satu efek, bukan 20 mutasi.

MongoDB yang dipakai untuk alur ini harus mendukung transaction, umumnya replica set atau cluster yang sesuai. E2E lokal menggunakan replica set in-memory dan bukan bukti konfigurasi Atlas produksi.

## 7. Alur suara dan parser

### Tahap dari ucapan ke draft

1. `VoiceCashier` meminta Web Speech API browser mengenali ucapan berbahasa Indonesia.
2. Jika speech recognition tidak tersedia atau izin ditolak, input teks tetap tersedia.
3. Transkrip dikirim ke `POST /api/parse`.
4. Server memvalidasi panjang transkrip, membatasi frekuensi, mengambil katalog dan nama pelanggan dalam tenant yang sama, lalu menormalisasi angka dan slang.
5. Jika `GEMINI_API_KEY` tersedia, server mengirim permintaan ke Gemini 2.5 Flash dengan timeout. Hasil harus berbentuk JSON sesuai skema Zod.
6. Jika AI tidak tersedia, timeout, gagal, atau menghasilkan data tidak valid, parser aturan lokal digunakan.
7. Nama barang/pelanggan dicocokkan dengan katalog melalui pencocokan fuzzy.
8. Draft, catatan, tingkat confidence, dan kandidat ambigu ditampilkan kepada pengguna.
9. Pengguna memeriksa/mengoreksi draft sebelum menyimpan.

### Data AI dan privasi

Permintaan Gemini mencakup transkrip ternormalisasi, hingga 60 nama produk, dan hingga 60 nama pelanggan. Field nomor telepon, HPP, stok, dan saldo tidak ditambahkan sebagai konteks terpisah, tetapi nilai sensitif yang dimasukkan pengguna ke dalam transkrip dapat ikut terkirim. Prompt meminta model memperlakukan transkrip dan nama sebagai data tidak tepercaya, bukan instruksi.

Pernyataan privasi yang jujur:

- Input teks dikirim ke server KaKap untuk diproses.
- Jika Gemini dikonfigurasi, transkrip dan konteks nama yang diperlukan dapat dikirim server ke layanan Google.
- Speech recognition browser dapat memakai layanan pengenalan suara pihak ketiga bergantung browser/perangkat.
- Penggunaan layanan hidup dan kebijakan retensi data provider belum diuji dalam audit lokal.

### Parser aturan dan istilah warung

Normalizer menangani angka Indonesia dan sejumlah istilah nominal seperti:

| Istilah | Nilai |
|---|---:|
| cepek | Rp100 |
| gopek | Rp500 |
| goceng | Rp5.000 |
| ceban | Rp10.000 |
| gocap | Rp50.000 |

Parser juga menangani kata jumlah dan beberapa kuantitas pecahan seperti setengah, seperempat, dan tiga perempat. Nilai slang nominal tidak boleh salah dibaca sebagai kuantitas barang; regresi tersebut sudah pernah direproduksi dan diuji.

Parser dapat menghasilkan intent sale, sale credit, pembayaran kasbon, restock, query, atau unknown. Pencocokan nama mirip dapat menandai pelanggan ambigu. Draft tetap harus diperiksa: angka akurasi corpus bukan jaminan bahwa ucapan di warung selalu benar.

### Batas bukti parser

- Corpus intent pengembangan: 100/100.
- Set entitas pengembangan kecil: 24/24 pada hasil yang dicatat.
- Blind set terpisah: 24/30; enam mismatch belum diselesaikan.
- Blind set tidak digunakan untuk tuning.
- Angka tersebut bukan akurasi produksi, bukan hasil lima pemilik warung, dan bukan evaluasi Gemini hidup.
- Endpoint parser saat ini memuat katalog dan pelanggan satu toko untuk pencocokan lokal; Gemini hanya menerima sampai 60 nama per kategori. Pagination pada layar katalog/pelanggan tidak berarti query parser juga dibatasi halaman. Performa parser dengan katalog/pelanggan besar belum dibenchmark secara khusus.

## 8. Mode Pemilik dan keamanan tenant

### Sesi dan izin

- Cookie `kara_session` berisi JWT bertanda tangan dengan masa berlaku 7 hari.
- Cookie bersifat `httpOnly`, `SameSite=Lax`, dan `Secure` ketika production.
- Tenant berasal dari `shopId` pada sesi terverifikasi.
- Cookie `kara_owner_mode` adalah JWT bertanda tangan yang terikat ke `shopId`, dengan masa berlaku 12 jam.
- PIN berupa empat digit dan hash-nya disimpan dengan bcrypt.
- Route yang berisiko, seperti kulakan, pembayaran kasbon, koreksi, ekspor, dan tutup hari, memeriksa Mode Pemilik pada server. Mengunci tampilan saja tidak cukup.
- Mode kasir disinkronkan antar-tab memakai `BroadcastChannel` bila tersedia. Browser yang tidak mendukungnya meminta pengguna menutup tab KaKap lain.

### Perlindungan yang diuji

- Route tenant utama menggunakan `shopId` sesi dalam query/mutasi.
- Payload JSON dibatasi ukuran byte, diperiksa kedalaman, disanitasi dari operator/path MongoDB, dan divalidasi dengan Zod.
- Pembaca JSON umum membatasi body sampai 64 KiB dan kedalaman struktur 64 tingkat; beberapa route memakai batas lebih kecil.
- Header mencakup CSP, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, dan `Permissions-Policy`.
- Batas permintaan persisten disimpan dalam MongoDB dan tidak bergantung pada `X-Forwarded-For` yang dikirim pemanggil.
- Tenant demo dipisahkan per sesi; perubahan satu sesi demo tidak boleh mengubah toko sesi demo lain.
- CSV menetralkan nilai yang dapat dianggap formula oleh spreadsheet.

### Rate limit yang tercatat

| Alur | Batas yang tercatat |
|---|---|
| Login per email | 15 permintaan per 15 menit |
| Login global | 300 permintaan per menit |
| Verifikasi PIN per toko | 12 permintaan per 15 menit |
| Demo global | 30 permintaan per menit |
| Pendaftaran per email | 10 permintaan per menit |
| Pendaftaran global | 100 permintaan per jam |
| Parser per toko | 40 permintaan per menit |

Rate limit ini merupakan fixed window persisten. Aplikasi tidak mempercayai header forwarding klien untuk menentukan IP; ini berarti mitigasi bot berbasis IP bukan klaim yang sudah dibuktikan.

Production CSP menolak `unsafe-eval`, object embedding, dan framing, tetapi konfigurasi saat ini masih mengizinkan `unsafe-inline` untuk script/style. Jangan menyebut CSP ini sebagai kebijakan nonce-only atau tanpa inline script.

### Demo

Template demo tidak digunakan langsung oleh semua pengunjung. Tombol demo membuat salinan toko dengan ID relasi yang dipetakan ulang sehingga sesi memiliki tenant terpisah. Reset mengganti tenant demo pemanggil, bukan mengosongkan tenant pengunjung lain. Tenant lama dibersihkan ketika alur login demo berikutnya berjalan; pembersihan bukan worker/TTL mandiri.

Script seed dapat menghapus dan membuat ulang data fixture demo. Jalankan hanya pada database uji lokal yang memang boleh diubah. Jangan jalankan seed terhadap database pengguna atau production.

## 9. Offline dan service worker

Service worker menyimpan shell publik dasar untuk membantu halaman yang pernah dibuka. Antrean transaksi dan pembayaran yang didukung saat ini disimpan di `localStorage`, dengan key yang dipisahkan berdasarkan `shopId`.

Yang dilakukan antrean:

- Menyimpan idempotency key agar retry tidak menggandakan efek server.
- Memperlihatkan status dan alasan sinkronisasi gagal.
- Mempertahankan item ketika server belum mengonfirmasi sukses.
- Memungkinkan item dengan error validasi tertentu diperbaiki sebelum dikirim ulang.
- Menggabungkan perubahan antrean terbaru agar tab lain atau item baru tidak tertimpa saat flush berlangsung.
- Mempertahankan draft bila storage penuh atau data antrean rusak, dengan pesan kegagalan yang terlihat.

Yang **tidak** boleh diklaim:

- Offline penuh untuk login, laporan, pemrosesan parser server, atau seluruh aplikasi.
- Seluruh transaksi bisa dibuat dan diproses offline tanpa batas.
- `localStorage` terenkripsi. Antrean lokal dapat berisi nama/transkrip/item transaksi; keamanan perangkat dan profil browser tetap penting.
- Pengujian jaringan putus dan storage penuh pada perangkat fisik; saat ini skenario tersebut disimulasikan di browser test.

## 10. Peta API

Semua API berikut adalah Route Handler di `app/api`. Endpoint tenant membutuhkan sesi kecuali diberi label publik.

| Endpoint | Method | Tujuan dan izin utama |
|---|---|---|
| `/api/auth/register` | POST | Membuat akun dan toko |
| `/api/auth/login` | POST | Memverifikasi email/kata sandi dan membuat sesi |
| `/api/auth/demo` | POST | Membuat atau melanjutkan tenant demo terisolasi |
| `/api/auth/logout` | POST | Menghapus cookie sesi |
| `/api/auth/me` | GET | Mengembalikan status sesi |
| `/api/auth/owner-mode` | POST | Mengunci Mode Pemilik |
| `/api/shop/pin` | POST | Mengatur atau memverifikasi PIN pemilik; rate-limited |
| `/api/shop` | GET, PATCH | Membaca/mengubah profil toko sesi |
| `/api/parse` | POST | Menafsirkan transkrip; sesi dan rate limit per toko |
| `/api/transactions` | POST | Menyimpan sale, sale credit, atau restock |
| `/api/transactions/[id]/void` | POST | Membuat koreksi pembalik; Mode Pemilik |
| `/api/debts/payments` | POST | Mencatat pembayaran kasbon; Mode Pemilik |
| `/api/products` | GET, POST | Daftar/pencarian/pagination produk dan tambah produk |
| `/api/products/[id]` | PATCH, DELETE | Mengubah atau menghapus produk sesuai izin |
| `/api/customers` | GET, POST | Daftar pelanggan/pagination dan tambah pelanggan |
| `/api/customers/[id]/ledger` | GET | Riwayat ledger pelanggan yang terikat tenant |
| `/api/reports/daily` | GET | Ringkasan harian dan data laporan sesuai Mode Pemilik |
| `/api/reports/daily/export` | GET | CSV streaming untuk satu tanggal Jakarta; Mode Pemilik |
| `/api/reports/close-day` | POST | Menyimpan snapshot tutup hari; Mode Pemilik |
| `/api/storefront/[slug]` | GET | Data toko dan produk publik; tanpa HPP |
| `/api/demo/reset` | POST | Reset hanya tenant demo terisolasi milik sesi |
| `/api/health` | GET | Status koneksi database tanpa konfigurasi sensitif |

Status tabel ini menjelaskan maksud route, bukan kontrak setiap field/status code. Untuk integrasi, baca skema Zod dan respons route terkait.

## 11. Laporan, tutup hari, CSV, dan etalase

### Laporan

Laporan menggunakan tanggal Asia/Jakarta. Ringkasan dan tren diambil melalui agregasi database; daftar transaksi yang ditampilkan dibatasi agar tidak memuat seluruh riwayat. Data laba, saldo, transaksi, dan barang sensitif hanya diberikan sesuai Mode Pemilik.

Profit pada transaksi dihitung dari HPP snapshot item:

```text
Untung kotor item = (harga jual snapshot - HPP snapshot) x kuantitas
```

Itu adalah perkiraan untung kotor, bukan laba bersih setelah biaya sewa, listrik, tenaga kerja, atau biaya operasional lain.

### Tutup hari

Tutup hari menyimpan tanggal toko, uang buka/tutup yang diinput pemilik, aliran kas yang dapat dihitung, utang baru, utang dibayar, dan selisih. Hanya satu tutup hari tersedia per toko per tanggal. Permintaan ulang dengan nilai sama dikenali sebagai duplikat; nilai berbeda untuk tanggal yang sudah ditutup ditolak agar tidak diam-diam menimpa snapshot.

### CSV

Ekspor CSV:

- Hanya tersedia dalam Mode Pemilik.
- Mengekspor transaksi untuk satu tanggal Asia/Jakarta yang dipilih.
- Menggunakan cursor/stream, bukan batas 10 transaksi terbaru pada tampilan laporan.
- Menyertakan status dan alasan void.
- Menggunakan header private/no-store dan escape formula spreadsheet.

CSV ini **bukan backup database penuh**. Katalog, profil toko, seluruh pelanggan, dan semua ledger tidak dibundel sebagai arsip pemulihan.

### Etalase

Etalase publik hanya memilih toko berdasarkan slug dan produk `isPublic`. Respons produk tidak memasukkan HPP. Keranjang membentuk pesan/order untuk WhatsApp; stok aktual dan pembayaran tetap harus dikonfirmasi melalui proses toko.

## 12. Design system dan pengalaman pengguna

Sasaran desain adalah penjaga warung yang memakai HP, mungkin hanya punya satu tangan bebas, menghadapi cahaya terang, kebisingan, gangguan, dan belum tentu terbiasa dengan software kasir.

Token warna:

| Token | Nilai | Makna |
|---|---|---|
| Navy | `#0F2942` | Identitas dan teks utama |
| Teal | `#0F766E` | Aksi |
| Latar | `#F8FAFC` | Latar halaman |
| Putih | `#FFFFFF` | Permukaan |
| Teks sekunder | `#475569` | Keterangan |
| Amber | `#F59E0B` | Isian/peringatan |
| Amber teks | `#92400E` | Teks peringatan |
| Merah | `#B91C1C` | Bahaya |
| Hijau | `#15803D` | Berhasil |

Ukuran yang menjadi target desain:

- Isi utama minimal 16 px.
- Target sentuh minimal 48 px.
- Aksi kasir utama minimal 56 px.
- Mikrofon minimal 80 px bila tersedia.
- Spacing memakai kelipatan 4 px.
- Uang menggunakan angka tabular.
- Reduced motion mengurangi transisi yang diuji.

Audit kontras mencatat beberapa pasangan warna lulus dan pasangan amber teks pada amber fill gagal untuk teks normal. Karena itu warna foreground/background perlu dinilai sebagai pasangan, bukan hanya berdasarkan nama token.

## 13. Penjelasan rinci `tsconfig.json`

`tsconfig.json` mengatur bagaimana TypeScript memeriksa proyek. File ini bukan konfigurasi database, autentikasi, atau runtime Next.js.

| Opsi | Nilai | Penjelasan |
|---|---|---|
| `target` | `ES2017` | Target bahasa JavaScript untuk pemeriksaan/emit TypeScript. `noEmit` aktif, sementara Next.js menangani transformasi produksi. |
| `baseUrl` | `.` | Basis resolusi import dari root proyek. |
| `lib` | `dom`, `dom.iterable`, `esnext` | Menyediakan tipe browser/DOM dan API JavaScript modern. |
| `allowJs` | `true` | Mengizinkan file JavaScript ikut terlibat ketika diimpor; pola `include` utama tetap memilih TypeScript. |
| `skipLibCheck` | `true` | Melewati pemeriksaan penuh file deklarasi `.d.ts` dependensi agar build lebih ringan; tipe source aplikasi tetap diperiksa. |
| `strict` | `true` | Mengaktifkan pemeriksaan tipe ketat, termasuk pemeriksaan nullability dan aturan strict lain. |
| `noEmit` | `true` | TypeScript hanya memeriksa; tidak menulis file JavaScript hasil kompilasi. |
| `esModuleInterop` | `true` | Mempermudah interoperabilitas import CommonJS dan ES modules. |
| `module` | `esnext` | Mempertahankan sintaks module modern untuk pipeline Next.js. |
| `moduleResolution` | `bundler` | Resolusi module mengikuti pola bundler modern, sesuai Next.js. |
| `resolveJsonModule` | `true` | Mengizinkan import JSON dengan pemeriksaan tipe. |
| `isolatedModules` | `true` | Memastikan tiap file dapat ditransformasi secara terpisah oleh compiler/bundler. |
| `jsx` | `react-jsx` | Menggunakan transform JSX runtime React modern. |
| `incremental` | `true` | Menyimpan informasi build TypeScript untuk pemeriksaan inkremental. |
| `plugins` | `next` | Mengaktifkan dukungan plugin TypeScript Next.js. |
| `paths` | `@/*: ["./*"]` | Membuat alias `@/` menuju root; contoh `@/lib/db`. |
| `include` | Next types, `*.ts`, `*.tsx`, `*.mts` | Menentukan file aplikasi yang masuk pemeriksaan, termasuk tipe yang dibuat Next.js. |
| `exclude` | `node_modules` | Mengecualikan folder dependensi dari pemindaian awal proyek. |

Hal penting: `strict: true` membantu menangkap banyak kesalahan tipe, tetapi tidak membuktikan logika bisnis benar. Karena itu proyek tetap membutuhkan unit, integrasi, dan E2E test.

## 14. Setup lokal dan perintah umum

Prasyarat yang tercatat di README: Node.js 20+, npm, MongoDB, dan browser Chromium/Web Speech API jika ingin mencoba mikrofon. Transaksi memerlukan deployment MongoDB yang mendukung transaksi.

Contoh setup Windows:

```bat
cd C:\Projects\techcomfest-2027\kara
npm ci
copy .env.example .env.local
```

Isi konfigurasi lokal sendiri:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/kara
JWT_SECRET=isi_dengan_secret_random_panjang_yang_hanya_untuk_lokal
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Jangan menyalin secret asli ke dokumen, chat, commit, atau screenshot. Untuk database transaksi, pastikan konfigurasi MongoDB lokal mendukung replica set/transaction. URI contoh saja tidak otomatis mengubah standalone MongoDB menjadi replica set.

```bat
npm run dev
```

Perintah pemeriksaan:

```bat
npm test
npx tsc --noEmit
npm run lint
npm run build
npm audit
npm run evaluate:parser
npm run e2e
```

`npx tsx scripts/seed.ts` hanya untuk database uji lokal. Seed menginisialisasi ulang fixture demo; jangan menjalankannya pada database production.

Script tambahan:

| Script | Tujuan | Catatan aman |
|---|---|---|
| `scripts/evaluate-parser.ts` | Mengukur corpus parser development, entitas, dan blind | Blind set jangan digunakan untuk tuning |
| `scripts/run-production-audit.ts` | Menyalakan build Next production pada port 3003 dengan replica set in-memory | Runner ini adalah server uji; jalankan Playwright di terminal lain |
| `scripts/check-production-env.ts` | Memastikan `MONGODB_URI` dan `JWT_SECRET` production tersedia | Tidak mencetak nilai secret |
| `scripts/migrate-ledger-index.ts` | Dry-run pemeriksaan dan migrasi index idempotensi ledger | Default dry-run; `--apply` mengubah index. Jangan arahkan ke database nyata tanpa backup, persetujuan, dan prosedur migrasi |

## 15. Pengujian dan hasil yang tercatat

Pada audit lokal 15 Desember 2026, hasil yang tercatat:

| Pemeriksaan | Hasil |
|---|---|
| Unit/integrasi | 56/56 lulus |
| TypeScript | `npx tsc --noEmit` lulus |
| Lint | `npm run lint` lulus |
| Build | `npm run build` lulus |
| Audit dependency | `npm audit`: 0 vulnerability |
| E2E production | 37/37 lulus pada build production dan MongoDB replica set in-memory |
| Clone bersih | `npm ci`, test, typecheck, lint, build, dan E2E berhasil |
| Parser development | 100/100 intent; set entitas 24/24 |
| Blind parser | 24/30; enam mismatch tetap terbuka |
| Viewport | 8 rute, lebar 320-1920 px, tanpa overflow horizontal |
| Lighthouse mobile emulasi | 8 rute memenuhi target Performance >=90, Accessibility >=95, Best Practices >=95 |

Skor Lighthouse yang tercatat (Performance / Accessibility / Best Practices):

| Rute | Skor |
|---|---|
| `/` | 99 / 100 / 100 |
| `/login` | 100 / 100 / 100 |
| `/kasir` | 94 / 100 / 100 |
| `/kasbon` | 99 / 100 / 100 |
| `/katalog` | 100 / 100 / 100 |
| `/laporan` | 99 / 100 / 100 |
| `/pengaturan` | 100 / 100 / 100 |
| `/toko/warung-bu-sari` | 99 / 100 / 100 |

Angka tersebut berasal dari test lokal dan Chromium mobile emulasi. Angka itu bukan sertifikasi, bukan pengukuran semua browser, dan bukan jaminan performa database production.

## 16. Batas yang harus dijelaskan secara jujur

Hal-hal ini masih memerlukan manusia, perangkat nyata, atau lingkungan production:

- Uji tugas dengan lima pemilik warung sungguhan; hasil checklist belum diisi.
- Uji mikrofon Chrome Android dan ruang bising.
- Uji zoom browser 200%, navigasi keyboard manual penuh, dan perangkat fisik.
- Uji MongoDB Atlas/replica set deployment dan migrasi indeks pada data lama nyata.
- Uji jaringan buruk/terputus dan storage penuh pada perangkat nyata.
- Konfirmasi aturan resmi TechComFest 2027 untuk penggunaan AI/API kepada panitia.
- Evaluasi enam mismatch blind parser tanpa menggunakan blind set untuk tuning.
- Penetration test independen dan pembuktian formal semua variasi IDOR.
- Backup serta pemulihan database production.
- CSV hanya ekspor transaksi harian, bukan backup lengkap.
- Kebijakan batas maksimum total transaksi belum tampak sebagai satu validasi agregat. Beberapa field nominal dan harga per item dibatasi sampai Rp100.000.000, kuantitas sampai 100.000, dan daftar sampai 100 item; kombinasi batas tersebut masih memungkinkan total hitung jauh lebih besar dari Rp100.000.000. Tetapkan dan uji batas total bisnis sebelum menyebut nilai ekstrem didukung.
- Pada `POST /api/transactions`, key yang sudah ada mengembalikan transaksi tersimpan sebagai duplikat. Route pembayaran juga membandingkan pelanggan dan nominal untuk key duplikat, sedangkan route transaksi tidak terlihat membandingkan seluruh payload lama dan baru. Klien harus membuat key baru untuk draft baru; validasi benturan key dengan payload berbeda layak ditambahkan sebelum penggunaan production yang lebih luas.
- Gemini hidup tidak diuji; penggunaan layanan berbayar/data keluar tidak dilakukan dalam test.

**Kesimpulan yang tepat:** kualitas alur lokal dan pengujian otomatis sudah memiliki bukti yang baik, tetapi kesiapan production/lomba belum dapat diklaim sampai daftar validasi manusia, perangkat, aturan lomba, dan database deployment dituntaskan.

## 17. Naskah singkat siap presentasi

> KaKap adalah kasir web untuk warung dan usaha mikro yang membantu mencatat penjualan, kasbon, kulakan, serta stok. Penjaga dapat berbicara atau mengetik. Sistem tidak langsung menyimpan hasil suara: sistem membuat draft, menunjukkan barang dan nominal, lalu pengguna memeriksa dan menyimpan. Server menghitung ulang harga dari katalog supaya nilai dari browser tidak menjadi sumber kebenaran. Untuk kasbon, transaksi terhubung ke ledger pelanggan; untuk stok, perubahan dilakukan dengan kontrol agar stok tidak berkurang melewati jumlah yang tersedia. Jika layanan Gemini gagal, parser aturan lokal menjadi fallback, tetapi hasil tetap perlu diperiksa. KaKap juga menyediakan laporan, tutup hari, CSV transaksi harian, dan etalase yang mengarahkan pesanan ke WhatsApp. Pengujian otomatis production lokal lulus, tetapi kami belum menyatakan aplikasi siap production sebelum uji pemilik warung, perangkat fisik, database deployment, dan aturan AI lomba diverifikasi.

## 18. Referensi proyek

- Peta halaman/API dan alur sumber: `docs/CODE-MAP-v3.md`
- Diagram domain dan alur: `docs/UML_ARCHITECTURE.md`
- Design system: `docs/design-system.md`
- Status kerja dan bukti terkini: `docs/PROGRESS.md`
- Hasil audit: `docs/audit/02-final-report.md`
- Skrip demo: `docs/demo-script.md`
- Pertanyaan juri: `docs/jury-qa.md`
- Checklist manual: `docs/manual-checklist.md`
- Transparansi penggunaan AI: `docs/competition-ai-disclosure.md`
