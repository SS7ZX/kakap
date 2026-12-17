# Temuan Audit KaKap

Dokumen ini berisi temuan yang akan dibuktikan atau dibantah dari kode dan hasil eksekusi.

## Status Fase A — Bukti Terkini

| ID | Temuan | Severity | Status | Bukti |
|---|---|---|---|---|
| A1 | Sparse ledger index membentur dua entri tanpa idempotencyKey | P0 | TERBUKTI lalu DIPERBAIKI | Test ledger lulus setelah partial index |
| A2 | Patch model/route tidak tersimpan | P1 | GAGAL | Isi Transaction, LedgerEntry, dan route produk terbukti ada |
| A3 | Index lama unik global | P0 | BELUM DIUJI PADA DATABASE SKEMA LAMA | Skrip migrasi dry-run/aplikasi ditambahkan |
| A4 | Secret atau author rusak di riwayat | P0/P2 | TERBUKTI AMAN untuk pola yang dipindai | Hanya `.env.example` pernah ter-track |
| A5 | Login mengaktifkan mode pemilik | P1 | TERBUKTI lalu DIPERBAIKI | Test owner mode lulus |
| A6 | Service worker dan reload offline | P1 | TERBUKTI | Build port 3002, cache v2, offline reload `/` lulus |
| A7 | Secret/DB fallback | P0 | TERBUKTI | `npm start` gagal dengan pesan env belum lengkap |

## Klaim Publik vs Bukti

| Klaim | Bukti kode | Status |
|---|---|---|
| Bicara atau ketik mencatat penjualan | `/api/parse`, `VoiceCashier`, `/api/transactions` | TERBUKTI SEBAGIAN; test browser belum selesai |
| Konfirmasi wajib sebelum perubahan data | Kartu draft dan POST transaksi terpisah | TERBUKTI SECARA KODE |
| Offline tetap mencatat transaksi | `localStorage` dan antrean sinkron per toko | TERBUKTI SEBAGIAN; sinkron browser belum diuji |
| Tidak tercatat dua kali | Compound unique index dan `idempotencyKey` | TERBUKTI PADA MODEL; API paralel belum diuji |
| Etalase QR tanpa komisi | Tidak ada modul pembayaran atau komisi; pesan WhatsApp | TERBUKTI SECARA ARSITEKTUR |
| Struk WhatsApp | `DigitalReceiptModal` membuat URL WhatsApp | TERBUKTI SECARA KODE |
| Nomor tidak dikirim ke Gemini | Parser menerima nama katalog/pelanggan | TERBUKTI SECARA KODE |
| Mode kasir melindungi pengaturan | Cookie mode pemilik server dan PIN | TERBUKTI SECARA KODE; E2E PIN belum diuji |
| Laporan untung dan 30 hari | `/api/reports/daily` | TERBUKTI SEBAGIAN; rumus perlu data manual |
| Reload aplikasi saat offline | Service worker pada build production | BELUM DIUJI |

## P0

### P0-01: Idempotensi belum dijamin pada lapisan database

- Lokasi: `app/api/transactions/route.ts`
- Lokasi skema: `models/Transaction.ts`
- Cara reproduksi: kirim 10 permintaan `POST /api/transactions` identik secara paralel dengan kunci yang sama.
- Hipotesis: semua permintaan dapat lolos pengecekan `findOne` sebelum satu dokumen tersimpan, lalu satu atau beberapa mutasi stok dijalankan.
- Dampak: stok dan kasbon dapat berubah berganda atau transaksi duplikat.
- Status: **TERBATASI DIBUKTIKAN** — index unik gabungan sudah ditambahkan dan diuji pada MongoDB in-memory; 10 permintaan paralel penuh API masih BELUM DIUJI.
- Severity: P0

### P0-02: Fallback standalone dapat menghasilkan penyimpanan parsial

- Lokasi: `lib/db.ts`
- Lokasi pemanggil: `app/api/transactions/route.ts`
- Cara reproduksi: jalankan penyimpanan dengan MongoDB standalone dan gagalkan proses setelah stok diperbarui tetapi sebelum transaksi atau ledger selesai.
- Hipotesis: standalone membatalkan kemampuan transaction dan menjalankan operasi tanpa rollback.
- Dampak: stok berkurang tanpa transaksi, atau transaksi ada tanpa ledger kasbon.
- Status: **BELUM DIBUKTIKAN** — tidak ada MongoDB standalone lokal, Docker daemon tidak aktif, dan `.env.local` tidak memiliki URI uji yang aman.
- Severity: P0

### P0-03: Perhitungan mutasi kasbon dapat menerima saldo negatif atau pembayaran berlebih

- Lokasi: `app/api/debts/payments/route.ts`
- Lokasi lampiran: `app/api/transactions/route.ts`
- Cara reproduksi: kirim pembayaran negatif, nol, melebihi saldo, atau dua pembayaran paralel.
- Hipotesis: pembayaran hanya divalidasi positif pada Zod tanpa memeriksa saldo saat transaksi.
- Dampak: saldo kasbon menjadi negatif atau pembeli dianggap membayar lebih dari utangnya.
- Status: **DITAMBAL** — Zod menolak angka non-finite/negatif/berlebih dan API memeriksa saldo sebelum mencatat pembayaran.
- Severity: P0

### P0-04: Otorisasi PIN hanya bersifat UI pada pemahaman awal

- Lokasi: `components/AppShell.tsx`
- Lokasi gate: `components/OwnerPinGate.tsx`
- Cara reproduksi: aktifkan mode kasir lalu panggil langsung API laporan, shop, pin, produk, atau demo reset.
- Hipotesis: API hanya memeriksa sesi login, bukan otorisasi PIN server.
- Dampak: staf dapat mengubah konfigurasi atau PIN meski UI disembunyikan.
- Status: **DITAMBAL** — API mode pemilik memerlukan cookie JWT khusus; tombol lock menghapus cookie dan PIN verify menetapkannya kembali.
- Severity: P0

### P0-05: Antrean offline tidak terbukti terpisah per toko

- Lokasi: `lib/offline-queue.ts`
- Cara reproduksi: antre transaksi untuk toko A, logout, login toko B, lalu nyalakan jaringan.
- Hipotesis: satu antrean global `kara_offline_tx_queue_v1` dapat dikirim dengan sesi toko B.
- Dampak: transaksi toko A dapat masuk ke toko B.
- Status: **DITAMBAL** — antrean kini memakai kunci `kara_offline_tx_queue_v1_<shopId>` dan payload menyimpan `shopId`.
- Severity: P0

### P0-06: Secret JWT memiliki fallback dev yang dapat dipakai production

- Lokasi: `lib/auth.ts`
- Cara reproduksi: hapus `JWT_SECRET` lalu jalankan mode production.
- Hipotesis: aplikasi memakai secret fallback tersembunyi alih-alih gagal start.
- Dampak: sesi dapat ditetapkan atau diverifikasi menggunakan secret yang dapat ditebak.
- Status: **DITAMBAH PERLINDUNGAN** — fallback dihapus pada production; start akan menghasilkan error bila secret kosong atau memakai contoh.
- Severity: P0

## P1

### P1-01: Tidak ada bukti service worker

- Lokasi: `public/manifest.json`
- Cara reproduksi: buka aplikasi, matikan jaringan, reload halaman.
- Hipotesis: reload offline gagal karena manifest tidak menciptakan layanan service worker.
- Dampak: aplikasi tidak dapat dibuka kembali saat offline.
- Status: **DITAMBAH** — service worker produksi dan cache shell dasar ditambahkan.
- Severity: P1

### P1-02: Hasil parser dengan confidence rendah dapat tetap diubah menjadi data

- Lokasi: `lib/parser.ts`
- Lokasi UI: `components/VoiceCashier.tsx`
- Cara reproduksi: ucapkan kalimat tidak relevan atau barang mirip.
- Hipotesis: UI tidak selalu meminta pilihan eksplisit untuk barang/pelanggan ambigu.
- Dampak: transaksi salah dapat tersimpan.
- Status: **BELUM DIBUKTIKAN**
- Severity: P1

### P1-03: Tanggal dan zona waktu belum terlihat konsisten

- Lokasi: `app/api/reports/daily/route.ts`
- Cara reproduksi: buat transaksi pada 00.30 dan 23.30 WIB.
- Hipotesis: rentang hari dihitung dari zona server UTC dan bukan Asia/Jakarta.
- Dampak: omzet serta laporan hari dapat bergeser satu hari.
- Status: **DITAMBAH PERLINDUNGAN** — rentang laporan dan query hari ini menggunakan zona Asia/Jakarta.
- Severity: P1

### P1-04: Klaim landing page belum seluruhnya mempunyai bukti

- Lokasi: `app/page.tsx`
- Cara reproduksi: cocokkan klaim publik dengan route dan komponen yang melaksanakannya.
- Hipotesis: klaim seperti struk WhatsApp, offline, dan tanpa komisi belum sepenuhnya akurat.
- Dampak: klaim kompetisi dapat menyesatkan.
- Status: **BELUM DIBUKTIKAN**
- Severity: P1

### P1-05: Demo reset dapat mengganggu sesi demo bersama

- Lokasi: `app/api/demo/reset/route.ts`
- Lokasi seed: `lib/seed-data.ts`
- Cara reproduksi: reset demo sambil sesi demo lain aktif.
- Hipotesis: semua pengguna demo berbagi satu toko dan satu data.
- Dampak: satu pengunjung dapat menghapus atau mengubah data pengunjung lain.
- Status: **DITANGANI DAN DIVERIFIKASI**
- Severity: P1
- Perbaikan: setiap login demo membuat tenant terpisah; token sesi lama tanpa identitas instance ditolak. Reset membuat tenant pengganti untuk pemilik sesi, bukan mereset template bersama.
- Bukti: E2E `public demo sessions have isolated shop data` mengubah stok pada satu browser, memverifikasi browser kedua tidak berubah, lalu mereset sesi pertama tanpa mengubah tenant kedua.
