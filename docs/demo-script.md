# Demo Kara 3 Menit

## Persiapan

1. Pastikan server berjalan pada database uji lokal.
2. Buka `http://localhost:3000`.
3. Pastikan akun demo telah di-seed.
4. Siapkan teks cadangan jika mikrofon gagal.
5. Siapkan halaman kasir, kasbon, katalog, dan etalase.

## Menit 0:00-0:30: Masalah Harian

“Pemilik warung sibuk melayani, sehingga pencatatan dengan mengetik satu per satu bisa lambat dan kasbon mudah salah.”

Buka beranda dan tunjukkan contoh percakapan.

## Menit 0:30-1:15: Penjualan Suara

1. Tekan Coba Demo.
2. Buka Kasir.
3. Ucapkan atau ketik:

```text
Jual dua nasi goreng dan satu es teh
```

4. Tunjukkan total Rp35.000.
5. Periksa kartu konfirmasi.
6. Simpan.
7. Tunjukkan stok berkurang dan struk.

## Menit 1:15-2:00: Kasbon

Ucapkan atau ketik:

```text
Jual dua nasi goreng satu es teh, bayar dua puluh ribu sisanya Pak Budi utang
```

Tunjukkan:

- Total Rp35.000.
- Dibayar Rp20.000.
- Sisa kasbon Rp15.000.
- Buku kasbon Pak Budi.

## Menit 2:00-2:30: Etalase dan WhatsApp

1. Buka Katalog.
2. Tunjukkan produk yang tampil di etalase.
3. Buka `/toko/warung-bu-sari`.
4. Tunjukkan keranjang dan pesan WhatsApp.

## Menit 2:30-3:00: Offline dan Laporan

1. Jelaskan bahwa antrean offline tersimpan per toko.
2. Tunjukkan status online/offline.
3. Buka Laporan.
4. Tunjukkan omzet, untung kasar, kasbon, dan stok menipis.

## Rencana Cadangan

Jika mikrofon gagal:

- Gunakan kolom ketik.
- Bicarakan bahwa input suara bersifat opsional.

Jika internet atau Gemini gagal:

- Gunakan parser aturan cadangan.
- Tetap tampilkan kartu konfirmasi.

Jika database demo gagal:

- Tunjukkan beranda dan dokumentasi.
- Jangan menyatakan transaksi berhasil jika server tidak menyimpan data.
