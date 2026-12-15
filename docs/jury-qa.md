# Pertanyaan Juri dan Jawaban Kara

## Apakah pengguna harus mengetik nama barang dan jumlah secara tepat?

Tidak sepenuhnya. Parser mengenali nama barang, alias katalog, angka kata, angka digit, dan istilah pasar. Hasil tetap ditampilkan pada kartu konfirmasi agar pengguna dapat mengedit sebelum disimpan.

## Jika internet mati, apakah aplikasi tetap dapat digunakan?

Untuk penggunaan terbatas, ya. Transaksi yang sudah dikonfirmasi dapat dimasukkan ke antrean `localStorage` dan dikirim kembali saat online. Parsing server, login, dan laporan tetap membutuhkan koneksi atau kemampuan parser lokal yang tersedia. Reload offline hanya dijamin pada shell yang telah tersedia di cache.

## Bagaimana keamanan data toko?

Setiap sesi JWT membawa `shopId`. Kueri dan mutasi API dibatasi ke toko tersebut. Mode pemilik memerlukan cookie otorisasi server dan PIN. Nomor pelanggan tidak dikirim ke Gemini.

## Apakah Gemini mendapat seluruh transaksi atau data pelanggan?

Tidak. Gemini menerima teks ucapan ternormalisasi, nama produk, dan nama pelanggan yang dibutuhkan untuk tafsiran. Nomor telepon, HPP, stok, transaksi, dan data sensitif lintas toko tidak dikirim.

## Bagaimana mencegah pencatatan ganda?

Transaksi dan pembayaran menggunakan kunci idempotensi. Penyimpanan transaksi juga dibuat dengan index unik gabungan `shopId` dan `idempotensi`.

## Apakah semua hitungan sudah dibuktikan?

Sebagian sudah dibuktikan dengan test unit, replica set in-memory, Playwright, dan Lighthouse. Uji dua toko melalui HTTP, migrasi database lama nyata, mic perangkat fisik, dan warung nyata masih perlu dilakukan manual.

## Bagaimana untung dihitung?

Untung kasar perkiraan dihitung dari selisih harga jual dan harga modal pada item transaksi. HPP dari transaksi lama disimpan pada item sehingga perubahan katalog tidak mengubah transaksi lama.

## Apakah rupiah menggunakan integer?

Input menggunakan angka JavaScript dan disimpan sebagai Number di MongoDB. Proyek belum memiliki migrasi desimal khusus. Nilai Rupiah yang masuk dibatasi dan transaksi wajib diperiksa manual.

## Bisakah mode kasir mengubah pengaturan dengan API langsung?

API sensitif seperti katalog, laporan, shop, PIN, dan reset demo memeriksa cookie mode pemilik selain cookie sesi. Reset demo hanya mengganti tenant terisolasi milik sesi tersebut; E2E dua browser memverifikasi perubahan stok dan reset tidak menyeberang tenant.

## Apa yang masih perlu diselesaikan?

- Uji transaksi MongoDB paralel dan rollback.
- Uji dua toko.
- Uji browser pada ukuran HP.
- Uji demo tanpa internet.
- Uji dua toko secara HTTP.
