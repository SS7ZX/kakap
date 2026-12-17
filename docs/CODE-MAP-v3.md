# Peta Kode KaKap V3

## Halaman

- `/`: landing dan simulasi struk.
- `/login`: login, daftar, demo.
- `/kasir`: Jual, kasir lengkap/teks, konfirmasi, offline.
- `/katalog`: Stok dan HPP.
- `/kasbon`: pelanggan, piutang, cicilan.
- `/laporan`: omzet, laba, tren, tutup hari.
- `/pengaturan`: profil toko, PIN, reset/keluar.
- `/toko/[slug]`: storefront publik.

## API Utama

- `auth/*`: sesi JWT dan logout.
- `owner-mode`: lock/unlock mode pemilik.
- `parse`: tafsir teks atau suara.
- `transactions`: jual, kasbon, restock.
- `transactions/[id]/void`: koreksi pembalik.
- `debts/payments`: cicilan kasbon.
- `products`: katalog.
- `customers`: buku pelanggan.
- `reports/daily`: laporan keuangan.
- `reports/close-day`: tutup hari.
- `storefront/[slug]`: katalog publik.

## Model

- `Shop`: toko, slug, target, PIN.
- `User`: pemilik akun.
- `Product`: barang, harga, HPP, stok.
- `Customer`: pelanggan.
- `Transaction`: transaksi dan item.
- `LedgerEntry`: mutasi kasbon.
- `DayClose`: snapshot tutup hari.

## Alur Uang

1. Draft dibentuk oleh parser.
2. Draft dikonfirmasi manusia.
3. API menghitung ulang harga katalog/total.
4. Stock dipindahkan secara atomik pada replica set.
5. Transaksi dan ledger kasbon ditulis dalam satu transaction.
6. Void mengklaim transaksi lalu membalik stock dan cost.

## Alur Offline

- Transaksi dan pembayaran disimpan per toko di `localStorage`.
- Kunci idempotensi mencegah sinkron ganda.
- Browser mencoba sinkron saat kembali online.
