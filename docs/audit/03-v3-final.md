# V3 Final Verification

| ID | Area | Severity | Status | Bukti |
|---|---|---|---|---|
| V3-01 | Restock harus mode pemilik | P0 | TERBUKTI | API memeriksa owner mode; test P0 lulus |
| V3-02 | Report tidak menghitung void | P0 | TERBUKTI | Transaction queries memakai voidedAt false; test lulus |
| V3-03 | Fallback standalone | P0 | TERBUKTI | Helper tidak memakai work(null); build production dan test lulus |
| V3-04 | Reset demo publik | P0 | TERBUKTI | Default 403; reset hanya dengan DEMO_RESET_ENABLED=true |
| V3-05 | Pembayaran kasbon butuh idempotencyKey | P0 | TERBUKTI | Zod mewajibkan key; voice dan kasbon memakai key |
| V3-06 | Korupsi stock bersamaan | P0 | TERBUKTI | Sale memakai filter stock >= qty dan $inc |
| V3-07 | Void atomik | P0 | TERBUKTI | findOneAndUpdate mengklaim void sebelum reversal |
| V3-08 | HPP restock lama | P0 | TERBUKTI | previousCost disimpan pada item transaction dan dipulihkan saat void |
| V3-09 | Rupiah/desimal | P0 | TERBUKTI | Zod mewajibkan Rupiah integer dan qty 2 desimal |
| V3-10 | Tanggal Jakarta | P1 | TERBUKTI | Format dan kalender real diverifikasi |
| V3-11 | Offline payment | P1 | TERBUKTI | Queue per toko ditambahkan untuk pembayaran |
| V3-12 | Dialog dan navigasi | P1 | TERBUKTI | role dialog, escape, aria-current ditambahkan |
| V3-13 | UI/landing | P1 | TERBUKTI | Matriks 8 rute × 6 lebar (320, 360, 390, 768, 1280, 1920 px) tidak overflow horizontal |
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
- 14 test Playwright production lulus; termasuk axe tanpa temuan pada rute utama/pendaftaran/laporan pemilik, pagination katalog/kasbon, Mode Kasir, dan matriks tanpa overflow.
- Lighthouse terakhir yang tercatat pada audit V3: Performance 100, Accessibility 98, Best Practices 100. Belum diukur ulang setelah perubahan lanjutan.
- TypeScript, lint, build, dan npm audit lulus.

## BELUM DIUJI

- Dua toko melalui HTTP eksternal.
- Mongo standalone nyata.
- Mic fisik Android di ruang bising.
- Lima pemilik warung yang benar-benar memakai aplikasi.
- Migrasi index pada database lama nyata.

## Deep audit follow-up

Pemeriksaan lanjutan memperbaiki inisialisasi saldo pelanggan lama dari ledger, pembayaran saldo bersyarat-atomik, replay idempotensi untuk transaksi/pembayaran/tutup hari, serta peringatan parser palsu pada penjualan multi-barang. Tutup-hari membaca transaksi dan ledger dalam satu transaksi snapshot. Perubahan berikutnya menambahkan arus balik kas untuk void, proteksi HPP/stok, agregasi saldo piutang yang mengecualikan void, pembaruan laporan tanggal WIB, dan sinkronisasi kunci pemilik lintas-tab.

### Bukti follow-up

- `npm test`: 35/35 lulus, termasuk MongoDB in-memory replica set, saldo legacy, agregasi ledger void, serta pagination dan ringkasan 1.000 produk.
- `npx tsc --noEmit`, `npm run lint`, dan `npm run build`: lulus.
- `npm audit`: 0 vulnerability.
- `npm run evaluate:parser`: 100/100 corpus utama; blind 24/30 (6 mismatch belum dituning).
- E2E pada production build dan MongoDB in-memory: 14/14 lulus. Termasuk axe tanpa temuan pada 8 rute utama plus form daftar dan laporan pemilik, pagination kasbon/katalog, pencarian alias, penyembunyian HPP Mode Kasir, uji 8 rute pada lebar 320–1920 px, laporan kasbon void, detail laporan tertutup di tab lain setelah mode dikunci, uji paralel 20 request untuk sale/restock/payment, serta persaingan pembayaran atas saldo terbatas.
- Benchmark MongoDB in-memory (bukan Atlas): 500 pelanggan/20.000 mutasi ledger, fetch halaman 25 pelanggan beserta saldo dan 5 mutasi terbaru terukur 399 ms saat test terisolasi (685–746 ms dalam test suite paralel).
- Fixture 1.000 produk menguji pagination 25/barang, filter stok, pencarian alias, total/low-stock/nilai modal, serta agregasi produk laporan; helper katalog sekitar 10–25 ms pada MongoDB in-memory. Metrik laporan 20.000 transaksi teragregasi sekitar 254–519 ms dalam uji in-memory yang bervariasi bebannya.
- `git diff --check`: lulus.
- Axe tidak menemukan pelanggaran pada rute/keadaan yang diuji; keyboard manual, zoom browser 200%, reduced motion, dan pemeriksaan visual penuh belum dilakukan. Matriks overflow hanya membuktikan lebar rute, bukan keseluruhan WCAG.

### Residual terbuka

Rate limiting masih per-proses; belum ada lockout persisten lintas instance. Arus balik void memakai pembayaran tercatat dan tidak memverifikasi pengembalian uang secara fisik; data restock legacy tanpa `paidAmount` perlu rekonsiliasi. Pembayaran cicilan belum dialokasikan ke transaksi kasbon tertentu, sehingga void sale-credit setelah cicilan ditolak. Belum ada uji database produksi/migrasi, tenant HTTP terisolasi, gangguan storage/jaringan penuh, benchmark HTTP/Atlas skala besar, Lighthouse terkini, mic fisik, atau studi lima pemilik warung.
