# Laporan Akhir Audit Kara

## Pembaruan Verifikasi Ulang V2

Hasil verifikasi ulang pada 2026-12-15:

- 13 test unit/integrasi lulus.
- 20 permintaan identik paralel menghasilkan satu transaksi pada database in-memory.
- Replica-set in-memory membuktikan rollback stok dan ledger.
- Dua ledger kasbon tanpa kunci idempoten lulus pada toko yang sama.
- Login/register/demo tidak lagi membuka mode pemilik otomatis.
- Build produksi uji mulai di port 3002.
- Service worker aktif dan reload `/` lulus saat offline pada Chromium.
- `npm start` menolak konfigurasi production tanpa `MONGODB_URI` dan `JWT_SECRET`.
- 360 px dan 390 px lulus pemeriksaan tanpa overflow.
- 768 px, 1280 px, dan 1920 px lulus pemeriksaan tanpa overflow.
- Parser aturan 60/60 corpus lulus pada katalog demo.
- Playwright produksi: 4 test mobile lulus.
- Lighthouse mobile: Performance 99; Accessibility 98; Best Practices 100.

Tanggal: 2026-12-15

Branch: `upgrade/full-audit`

## Ringkasan Eksekusi

| Pemeriksaan | Status |
|---|---|
| `npm install` | TERBUKTI |
| `npm test` | TERBUKTI — 9 test lulus |
| `npx tsc --noEmit` | TERBUKTI |
| `npm run lint` | TERBUKTI |
| `npm run build` | TERBUKTI |
| `npm audit` | TERBUKTI — 0 kerentanan |
| MongoDB in-memory integration | TERBUKTI |
| Browser landing page | TERBUKTI SEBAGIAN |
| P0 API integration paralel | BELUM DIUJI |
| Uji dua toko via HTTP | BELUM DIUJI |
| Lighthouse mobile | BELUM DIUJI |
| 360/390/768/1280/1920 E2E | BELUM DIUJI PENUH |

## Perubahan Utama

### Keamanan dan sesi

- JWT production tidak memakai fallback.
- Cookie mode pemilik ditambahkan dan disahkan server.
- Mode kasir menghapus cookie mode pemilik.
- API katalog, laporan, pengaturan, perubahan PIN, dan reset demo dibatasi oleh mode pemilik.
- Logout menghapus cookie sesi dan cookie mode pemilik.

### Integritas transaksi

- Ditambah index unik gabungan `shopId + idempotencyKey`.
- Ditambah batas qty, harga, pembayaran, dan angka finite.
- Produk tidak dikenal ditolak untuk penjualan.
- Penurunan stok menolak stok kurang.
- Pembayaran kasbon ditolak jika melebihi saldo.
- Pembayaran kasbon mendukung idempotensi.

### Offline

- Antrean dipisahkan dengan `shopId`.
- Payload antrean menyimpan `shopId`.
- Service worker produksi menyimpan shell dasar.

### Zona waktu

- Rentang hari laporan dan query hari ini menggunakan Asia/Jakarta.
- Unit test rentang WIB 00.00-23.59.999 lulus.

### Privasi pelanggan

- Model pelanggan mendukung `phone` dan tetap kompatibel dengan `phoneMasked` lama.
- Nomor pelanggan tidak dikirim ke Gemini.
- Sumber WhatsApp hanya memakai nomor pelanggan milik toko.

### UI publik

- Judul dan CTA landing disederhanakan.
- Nama section ditautkan dari navbar.
- Simulasi menampilkan total Rp35.000.
- Tombol Ubah dan Simpan contoh ditambahkan.
- Klaim offline, gratis, dan privasi diperjelas.
- Jargon teknis pada bagian keamanan dihapus.

## Bukti Test

Test yang lulus:

- Normalisasi angka Indonesia.
- Normalisasi slang pasar.
- Parser aturan penjualan.
- Parser kasbon sebagian.
- Parser kulakan.
- Parser pembayaran kasbon.
- Rentang waktu Jakarta.
- Corpus minimal 60 ucapan.
- Index idempotensi unik dalam MongoDB in-memory.

## P0 yang Masih Terbuka

Tidak ada bukti P0 terbuka yang diselesaikan pada P0:

- Rollback MongoDB standalone belum dibuktikan; tidak ada MongoDB lokal dan Docker daemon tidak aktif.
- Uji 10 permintaan API paralel belum dijalankan melalui HTTP.
- Uji dua toko secara HTTP belum dijalankan.

Status ini bukan klaim bahwa P0 tersebut sudah lolos. P0 masih memerlukan lingkungan database uji aktif.

## P1 yang Masih Terbuka

- Demo tetap berbagi satu toko data; sandbox per sesi belum dibangun.
- Reload dan sinkron offline belum diuji penuh pada browser.
- Ketepatan mic pada Chrome/Android belum diuji.
- Lighthouse belum dijalankan.
- 360, 390, 768, 1280, dan 1920 px belum diuji penuh lewat viewport browser.

## Rekomendasi Sebelum Deployment

1. Berikan `MONGODB_URI` lokal uji.
2. Jalankan 10 permintaan paralel.
3. Uji stok, kasbon, dan rollback dengan replica set serta standalone.
4. Uji dua toko untuk semua endpoint.
5. Jalankan Lighthouse dan audit WCAG.
6. Mulai mode production hanya dengan `JWT_SECRET` kuat.
