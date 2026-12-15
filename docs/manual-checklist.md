# Checklist Uji Manual

## Suara di HP Fisik

- [ ] Aplikasi dibuka dengan Chrome Android.
- [ ] Izin mikrofon diberikan.
- [ ] Mikrofon berhasil mendengar ucapan normal.
- [ ] Mikrofon ditolak dan pesan jelas muncul.
- [ ] Browser tanpa Web Speech menampilkan input ketik.
- [ ] Ruang berisik tetap memberikan kartu konfirmasi.
- [ ] Suara diam atau terlalu pelan tidak menghasilkan penyimpanan diam-diam.
- [ ] Audio tidak dikirim ke layanan pihak ketiga tanpa penjelasan UI.

## Alur Warung

- [ ] Daftar toko baru.
- [ ] Login pemilik.
- [ ] Aktifkan dan tutup Mode Kasir.
- [ ] Verifikasi PIN 1234 pada demo.
- [ ] Salah PIN ditolak.
- [ ] Ubah PIN lama diperlukan.
- [ ] Jual tunai dan periksa stok.
- [ ] Jual kasbon penuh.
- [ ] Jual kasbon dengan DP.
- [ ] Bayar cicilan.
- [ ] Pembayaran melebihi utang ditolak.
- [ ] Kulakan menambah stok.
- [ ] Kulakan memperbarui HPP.
- [ ] Void transaksi mengembalikan stok dan kasbon melalui pembalik.

## Offline

- [ ] Antrean transaksi terlihat saat offline.
- [ ] Logout dan login toko lain tidak mengirim antrean lintas toko.
- [ ] Sinkron ulang tidak membuat transaksi ganda.
- [ ] localStorage penuh tidak menghapus transaksi diam-diam.
- [ ] Dua tab sinkron tidak menghasilkan duplikat.
- [ ] Item 4xx dapat diperbaiki atau dibatalkan.

## Etalase dan WhatsApp

- [ ] QR membuka slug toko benar.
- [ ] Produk tersembunyi tidak tampil.
- [ ] Nomor WhatsApp toko dapat dibaca.
- [ ] Pesanan membentuk teks WhatsApp yang valid.
- [ ] Nomor pelanggan asli disimpan hanya bila pengelola secara sadar mengisinya.

## CSV

- [ ] Mode Kasir tidak dapat mengunduh ekspor pemilik.
- [ ] Mode Pemilik dapat mengunduh CSV untuk tanggal yang dipilih.
- [ ] Ekspor memuat lebih dari 10 transaksi pada hari yang sama.
- [ ] Transaksi void tetap terlihat dengan status dan alasan pembatalan.
- [ ] Teks barang/pelanggan yang diawali `=`, `+`, `-`, atau `@` tidak dieksekusi sebagai formula spreadsheet.
- [ ] CSV tidak dianggap sebagai backup penuh database.

## Studi Lima Pemilik Warung

Jalankan skenario ini dengan lima pemilik warung sungguhan. Jangan mengisi hasil sebelum sesi observasi.

Tugas:

1. Catat penjualan tunai dua barang.
2. Koreksi jumlah atau nama barang yang salah sebelum menyimpan.
3. Catat kasbon dengan uang muka, lalu catat pembayaran cicilan.
4. Temukan stok menipis dan catat kulakan.
5. Buka laporan hari ini dan unduh CSV transaksi.

| Peserta | Tugas | Waktu | Kesalahan / bantuan | Komentar peserta |
|---|---|---|---|---|
| 1 | 1 |  |  |  |
| 1 | 2 |  |  |  |
| 1 | 3 |  |  |  |
| 1 | 4 |  |  |  |
| 1 | 5 |  |  |  |
| 2 | 1 |  |  |  |
| 2 | 2 |  |  |  |
| 2 | 3 |  |  |  |
| 2 | 4 |  |  |  |
| 2 | 5 |  |  |  |
| 3 | 1 |  |  |  |
| 3 | 2 |  |  |  |
| 3 | 3 |  |  |  |
| 3 | 4 |  |  |  |
| 3 | 5 |  |  |  |
| 4 | 1 |  |  |  |
| 4 | 2 |  |  |  |
| 4 | 3 |  |  |  |
| 4 | 4 |  |  |  |
| 4 | 5 |  |  |  |
| 5 | 1 |  |  |  |
| 5 | 2 |  |  |  |
| 5 | 3 |  |  |  |
| 5 | 4 |  |  |  |
| 5 | 5 |  |  |  |

## Lomba

- [ ] Baca aturan lomba resmi yang berlaku.
- [ ] Pastikan penggunaan Gemini/API dan bantuan AI diperbolehkan.
- [ ] Sebutkan bahwa aplikasi membutuhkan internet untuk layanan server dan Gemini.
- [ ] Jangan memutar rekaman atau data pengguna nyata tanpa izin.
- [ ] Siapkan teks cadangan jika mic tidak tersedia.
- [ ] Siapkan cadangan server/database jika internet lomba tidak stabil.
