# V3 Final Verification

| ID | Area | Severity | Status | Bukti |
|---|---|---|---|---|
| V3-01 | Restock harus mode pemilik | P0 | TERBUKTI | API memeriksa owner mode; test P0 lulus |
| V3-02 | Report tidak menghitung void | P0 | TERBUKTI | Transaction queries memakai voidedAt false; test lulus |
| V3-03 | Fallback standalone | P0 | TERBUKTI | Helper tidak memakai work(null); build production dan test lulus |
| V3-04 | Isolasi dan reset demo publik | P0 | TERUJI | Setiap sesi mendapat tenant tersendiri; reset hanya mengganti tenant sesi yang terotorisasi; E2E dua browser lulus |
| V3-05 | Pembayaran kasbon butuh idempotencyKey | P0 | TERBUKTI | Zod mewajibkan key; voice dan kasbon memakai key |
| V3-06 | Korupsi stock bersamaan | P0 | TERBUKTI | Sale memakai filter stock >= qty dan $inc |
| V3-07 | Void atomik | P0 | TERBUKTI | findOneAndUpdate mengklaim void sebelum reversal |
| V3-08 | HPP restock lama | P0 | TERBUKTI | previousCost disimpan pada item transaction dan dipulihkan saat void |
| V3-09 | Rupiah/desimal | P0 | TERBUKTI | Zod mewajibkan Rupiah integer dan qty 2 desimal |
| V3-10 | Tanggal Jakarta | P1 | TERBUKTI | Format dan kalender real diverifikasi |
| V3-11 | Offline payment | P1 | TERBUKTI | Queue per toko ditambahkan untuk pembayaran |
| V3-12 | Dialog dan navigasi | P1 | TERBUKTI | role dialog, escape, aria-current ditambahkan |
| V3-13 | UI/landing | P1 | TERBUKTI | Matriks 8 rute × 7 lebar (320, 360, 390, 640, 768, 1280, 1920 px) tidak overflow horizontal |
| V3-14 | Corpus | P1 | TERBUKTI | 100/100 tuning; blind 24/30 |

## Temuan keamanan audit awal (sudah ditangani)

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | app/api/transactions/route.ts | 64 | Restock tidak memerlukan mode pemilik | 9/10 |
| 2 | 🟡 MEDIUM | app/api/reports/daily/route.ts | 35-58 | Voided transaction masih dihitung | 9/10 |
| 3 | 🟡 MEDIUM | app/api/demo/reset/route.ts | 7 | Demo publik bisa merusak tenant bersama | 9/10 |

## Verifikasi

- 35 test unit/integrasi lulus pada verifikasi lanjutan.
- 100 corpus utama lulus; 30 blind uji terpisah menghasilkan 24/30.
- Suite Playwright production lulus 22/22, termasuk PWA manifest/ikon/cache shell, security-header CSP production, isolasi tenant, setup PIN pemilik baru, regresi lockout login/PIN, keyboard dialog PIN, axe pada dialog, dan reduced motion.
- Lighthouse production mobile pada final PWA build landing page: Performance 99, Accessibility 100, Best Practices 100. Rute lainnya belum diukur dengan Lighthouse.
- TypeScript, lint, build, dan npm audit lulus.

## BELUM DIUJI

- Matriks IDOR exhaustif untuk seluruh route API. E2E sudah menguji akses silang pada produk, pelanggan/ledger/pembayaran, transaksi/void, dan laporan.
- Mongo standalone nyata.
- Mic fisik Android di ruang bising.
- Lima pemilik warung yang benar-benar memakai aplikasi.
- Migrasi index pada database lama nyata.

## Deep audit follow-up

Pemeriksaan lanjutan memperbaiki inisialisasi saldo pelanggan lama dari ledger, pembayaran saldo bersyarat-atomik, replay idempotensi untuk transaksi/pembayaran/tutup hari, serta peringatan parser palsu pada penjualan multi-barang. Tutup-hari membaca transaksi dan ledger dalam satu transaksi snapshot. Perubahan berikutnya menambahkan arus balik kas untuk void, proteksi HPP/stok, agregasi saldo piutang yang mengecualikan void, pembaruan laporan tanggal WIB, dan sinkronisasi kunci pemilik lintas-tab.

### Bukti follow-up

- `npm test`: 38/38 lulus, termasuk MongoDB in-memory replica set, saldo legacy, agregasi ledger void, pagination dan ringkasan 1.000 produk, serta limit bucket atomik.
- `npx tsc --noEmit`, `npm run lint`, dan `npm run build`: lulus.
- `npm audit`: 0 vulnerability.
- `npm run evaluate:parser`: 100/100 corpus utama; blind 24/30 (6 mismatch belum dituning).
- E2E pada production build dan MongoDB in-memory: 22/22 lulus dalam satu run penuh. Cakupan termasuk manifest/icon/cache PWA, header CSP production, setup PIN pemilik baru, isolasi tenant lintas resource produk/pelanggan/ledger/pembayaran/transaksi/void/laporan, axe pada 8 rute utama, form daftar, laporan pemilik, dan dialog PIN; pagination kasbon/katalog, pencarian alias, penyembunyian HPP Mode Kasir, matriks overflow 8 rute × 7 lebar 320–1920 px, laporan kasbon void, detail laporan tertutup di tab lain setelah mode dikunci, uji paralel 20 request untuk sale/restock/payment, persaingan pembayaran atas saldo terbatas, lockout login/PIN dengan header `Retry-After`, fokus dialog/escape/pemulihan fokus, dan reduced motion.
- Rate limit login/PIN/demo/pendaftaran/parser memakai bucket MongoDB dengan upsert atomik, unique index dan TTL; 20 operasi konkuren menghasilkan tepat 12 kuota yang diizinkan, dan tes reconnect membuktikan kuota tersimpan di database. Batas: login 15/email per 15 menit plus 300 global per menit; PIN 12/toko per 15 menit; demo 30/menit; pendaftaran 10/email per menit plus 100 global per jam; parser 40/toko per menit. Fixed-window menghitung semua permintaan, termasuk yang sukses; proxy/IP throttling belum tersedia karena header tidak dipercaya.
- CSP production tidak memakai `unsafe-eval`, mengatur `object-src 'none'`, dan E2E memverifikasi kebijakan serta header keamanan utama.
- PWA manifest menyajikan PNG 192×192, 512×512, dan maskable 512×512; service worker cache shell hanya berisi halaman publik, manifest, dan ikon. Android nyata belum diuji dan transaksi offline penuh belum dibuktikan.
- Lighthouse production mobile landing page pada final PWA build: Performance 99, Accessibility 100, Best Practices 100. Ini membuktikan target pada landing saja; belum mewakili semua layar.
- Benchmark MongoDB in-memory (bukan Atlas): 500 pelanggan/20.000 mutasi ledger, fetch halaman 25 pelanggan beserta saldo dan 5 mutasi terbaru terukur 399 ms saat test terisolasi (685–746 ms dalam test suite paralel).
- Fixture 1.000 produk menguji pagination 25/barang, filter stok, pencarian alias, total/low-stock/nilai modal, serta agregasi produk laporan; helper katalog sekitar 10–25 ms pada MongoDB in-memory. Metrik laporan 20.000 transaksi teragregasi sekitar 254–519 ms dalam uji in-memory yang bervariasi bebannya.
- `git diff --check`: lulus.
- Axe tidak menemukan pelanggaran pada rute/keadaan yang diuji. Otomasi keyboard sudah menguji fokus awal, perangkap Tab/Shift+Tab, Escape, dan pemulihan fokus pada dialog PIN; keyboard manual penuh, zoom browser 200% nyata, serta pemeriksaan visual penuh belum dilakukan. Lebar 640 px diuji sebagai proxy reflow, bukan simulasi browser zoom. Reduced motion lulus pada chart laporan dan indikator target kasir.

### Residual terbuka

Rate limiter berbagi MongoDB untuk semua route yang sebelumnya telah menerapkan throttling; route API lain belum memiliki throttle sendiri, dan identitas IP sengaja tidak diambil dari header tak tepercaya. Isolasi lintas tenant diuji untuk resource inti, tetapi belum menjadi matriks bagi semua route. Arus balik void memakai pembayaran tercatat dan tidak memverifikasi pengembalian uang secara fisik; data restock legacy tanpa `paidAmount` perlu rekonsiliasi. Pembayaran cicilan belum dialokasikan ke transaksi kasbon tertentu, sehingga void sale-credit setelah cicilan ditolak. Belum ada uji database produksi/migrasi, gangguan storage/jaringan penuh, benchmark HTTP/Atlas skala besar, Lighthouse rute selain landing, mic fisik, atau studi lima pemilik warung.
