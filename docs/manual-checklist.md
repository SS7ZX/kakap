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

## Lomba

- [ ] Baca aturan lomba resmi yang berlaku.
- [ ] Pastikan penggunaan Gemini/API dan bantuan AI diperbolehkan.
- [ ] Sebutkan bahwa aplikasi membutuhkan internet untuk layanan server dan Gemini.
- [ ] Jangan memutar rekaman atau data pengguna nyata tanpa izin.
- [ ] Siapkan teks cadangan jika mic tidak tersedia.
- [ ] Siapkan cadangan server/database jika internet lomba tidak stabil.
