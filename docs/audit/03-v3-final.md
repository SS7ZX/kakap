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
| V3-13 | UI/landing | P1 | TERBUKTI | Screenshot V3 diperiksa pada 1024 px dan layout 360px tidak overflow |
| V3-14 | Corpus | P1 | TERBUKTI | 100/100 tuning; blind 24/30 |

## Security Summary

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | app/api/transactions/route.ts | 64 | Restock tidak memerlukan mode pemilik | 9/10 |
| 2 | 🟡 MEDIUM | app/api/reports/daily/route.ts | 35-58 | Voided transaction masih dihitung | 9/10 |
| 3 | 🟡 MEDIUM | app/api/demo/reset/route.ts | 7 | Demo publik bisa merusak tenant bersama | 9/10 |

## Verifikasi

- 22 test unit/integrasi lulus.
- 100 corpus utama lulus; 30 blind uji terpisah menghasilkan 24/30.
- 6 test Playwright production mobile lulus.
- Lighthouse: Performance 100, Accessibility 98, Best Practices 100.
- TypeScript, lint, build, dan npm audit lulus.

## BELUM DIUJI

- Dua toko melalui HTTP eksternal.
- Mongo standalone nyata.
- Mic fisik Android di ruang bising.
- Lima pemilik warung yang benar-benar memakai aplikasi.
- Migrasi index pada database lama nyata.

## Deep audit follow-up

Pemeriksaan lanjutan memperbaiki inisialisasi saldo pelanggan lama dari ledger, pembayaran saldo bersyarat-atomik, replay idempotensi untuk transaksi/pembayaran/tutup hari, serta peringatan parser palsu pada penjualan multi-barang. Tutup-hari membaca transaksi dan ledger dalam satu transaksi snapshot.

### Bukti follow-up

- `npm test`: 27/27 lulus, termasuk MongoDB in-memory replica set dan saldo legacy.
- `npx tsc --noEmit`, `npm run lint`, dan `npm run build`: lulus.
- `npm audit`: 0 vulnerability.
- `npm run evaluate:parser`: 100/100 corpus utama; blind 24/30 (6 mismatch belum dituning).
- E2E pada production build dan MongoDB in-memory: 7/7 lulus. Uji paralel 20 request memverifikasi satu efek untuk sale, restock, dan payment; dua pembayaran berlainan yang bersaing juga hanya satu yang dapat memakai saldo terbatas.
- Aksesibilitas E2E tetap terbatas ke landing dan hanya memeriksa dampak axe serius/kritis.

### Residual terbuka

Rate limiting masih per-proses; belum ada lockout persisten lintas instance. Arus kas refund saat void belum direpresentasikan sebagai mutasi terpisah, dan pembayaran cicilan belum dialokasikan ke transaksi kasbon tertentu. Belum ada uji database produksi/migrasi, tenant HTTP terisolasi, gangguan storage/jaringan penuh, benchmark data skala besar, Lighthouse terkini, mic fisik, atau studi lima pemilik warung.
