# PROGRESS — KaKap V2

## 2026-12-15

### Fase A

- A1 Ledger: TERBUKTI GAGAL lalu diperbaiki. Test sebelum perbaikan menghasilkan E11000 karena sparse index mengindeks `null`. Index sekarang memakai `partialFilterExpression`.
- A2 Model dan route: TERBUKTI benar; `LedgerEntry`, `Transaction`, dan route produk berisi perubahan yang dimaksud.
- A3 Migrasi index: skrip dry-run/aplikasi ditambahkan pada `scripts/migrate-ledger-index.ts`.
- A4 Git: tidak ada secret hasil pemindaian pada commit/riwayat. `.env.example` satu-satunya env yang pernah ter-track.
- A5 Otorisasi: Login/register/demo tidak lagi mengaktifkan mode pemilik; hanya PIN verify yang membuka cookie pemilik.
- A6 Service worker: TERBUKTI pada build produksi. Di viewport 360, controller aktif, cache `kara-shell-v2`, dan reload `/` berhasil saat offline.
- A7 DB/secret: production gagal start dengan pesan jelas bila `MONGODB_URI` atau `JWT_SECRET` kosong.

### Baseline

- `npm ci`: TERBUKTI.
- `npm test`: 13 test lulus.
- `npm run lint`: TERBUKTI.
- `npm run build`: TERBUKTI.
- `npm audit`: 0 kerentanan.
- `npx tsc --noEmit`: TERBUKTI setelah build refresh.
- Production server port 3002: TERBUKTI.

### Berikutnya

- Menjalankan screenshot 390, 768, 1280, dan 1920.
- Menyelesaikan matrix API IDOR.
- Menjalankan E2E yang bergantung pada database demo.

### Fase C/D lanjutan

- Void/pembatalan transaksi ditambahkan sebagai entry pembalik.
- API pelanggan, ledger, dan pembayaran kasbon kini memerlukan mode pemilik.
- Mutasi lintas Origin ditolak oleh proxy.
- Produk dan item transaksi dibatasi nominal maksimum dan qty/item maksimum.

### Corpus parser

- Evaluator: 60/60 intent benar pada parser aturan, akurasi 100%.
- Test otomatis ditambahkan memakai katalog dan pelanggan yang sama dengan seed demo.

### Fase E2E dan Lighthouse

- Playwright production mobile: 4 test lulus.
- Axe landing: tidak ada serious/critical yang terdeteksi.
- Lighthouse: Performance 99, Accessibility 98, Best Practices 100.
