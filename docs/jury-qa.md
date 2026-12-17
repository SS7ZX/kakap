# Pertanyaan Juri dan Jawaban KaKap

## 1. Masalah apa yang diselesaikan KaKap?

KaKap membantu warung mencatat penjualan, kasbon, kulakan, dan stok saat penjaga sedang melayani. Suara mempercepat input, tetapi input ketik tetap tersedia.

## 2. Mengapa memakai suara?

Pengguna dapat menyebut barang dan jumlah tanpa mengisi beberapa kolom. Suara bukan satu-satunya cara: pengguna selalu dapat mengetik atau mengoreksi draf.

## 3. Apa yang terjadi jika ucapan salah ditafsirkan?

Hasil ditampilkan sebagai draf/konfirmasi dan tidak disimpan otomatis. Pengguna dapat mengoreksi sebelum menyimpan. Kami tidak mengklaim parser selalu benar.

## 4. Apakah mikrofon wajib?

Tidak. Input ketik selalu tersedia. Ketersediaan dan akurasi Web Speech API bergantung pada browser, izin mikrofon, perangkat, lingkungan, dan koneksi.

## 5. Mengapa menggunakan Gemini dan apa fallback-nya?

Gemini membantu memahami variasi bahasa. Jika tidak tersedia, parser aturan lokal mencoba mengolah input; hasil tetap perlu diperiksa sebelum disimpan.

## 6. Data apa yang dikirim ke Gemini?

Parser mengirim teks input dan konteks nama produk/pelanggan yang dibutuhkan. Field nomor telepon, HPP, stok, dan saldo tidak ditambahkan sebagai konteks terpisah. Namun, data sensitif yang diketik/diucapkan di dalam teks input dapat ikut terkirim; jangan masukkan data pribadi ke ucapan.

## 7. Apakah penggunaan AI sesuai aturan lomba?

Belum dapat diklaim sebelum panitia mengonfirmasi aturan resmi edisi lomba ini. Tim harus memeriksa aturan dan mengungkapkan penggunaan AI/API secara jujur.

## 8. Seberapa akurat parser suara?

Corpus intent pengembangan mendapat 100/100; set entitas pengembangan 24/24. Blind intent set terpisah mendapat 24/30. Set pengembangan kecil bukan bukti akurasi di warung atau produksi.

## 9. Bagaimana total transaksi dihitung?

Server menghitung ulang harga × jumlah dari data yang divalidasi dan menyimpan Rupiah sebagai integer. Batas nominal per nilai API adalah Rp100.000.000; nilai lebih besar belum didukung.

## 10. Bagaimana mencegah stok negatif saat ada penjualan bersamaan?

Pengurangan stok memakai pembaruan bersyarat di database (`stock >= qty`) dan perubahan transaksi finansial memakai transaksi MongoDB. Pengujian memakai replica set in-memory, bukan Atlas produksi.

## 11. Bagaimana saldo kasbon dijaga konsisten?

Saldo direkonsiliasi dari ledger untuk data lama, lalu perubahan pembayaran bersyarat agar saldo tidak turun di bawah nol. Property test memeriksa 500 urutan mutasi integer; itu bukan bukti atas migrasi data produksi.

## 12. Bisakah transaksi dibatalkan?

Ya. Pembatalan menambahkan mutasi pembalik dan mempertahankan transaksi asal untuk audit. Aplikasi tidak dapat membuktikan uang tunai benar-benar dikembalikan. Pembatalan kasbon setelah cicilan yang belum dapat dialokasikan ditolak.

## 13. Bagaimana tanggal dan pergantian hari ditangani?

Hari laporan memakai batas tanggal Asia/Jakarta; format dan tanggal kalender invalid diuji. Perangkat nyata dan data produksi belum diuji.

## 14. Apa yang bisa dilakukan saat internet mati?

Transaksi penjualan yang sudah menjadi draf konfirmasi dapat masuk antrean per toko dan dicoba lagi saat tersambung; idempotensi mencegah efek ganda pada kasus yang diuji. Login, laporan, dan pemrosesan parser server tetap memerlukan layanan. Offline penuh belum dijanjikan.

## 15. Apakah pengunjung demo bisa mengubah data pengunjung lain?

Setiap login demo membuat salinan tenant terisolasi, dan E2E dua browser memeriksa perubahan serta reset tidak menyeberang tenant. Ini tidak menggantikan pemantauan kapasitas atau pengujian produksi.

## 16. Apakah seluruh API sudah diuji untuk IDOR?

Belum ada pembuktian formal semua kemungkinan route. Uji HTTP dua tenant mencakup katalog, pelanggan/ledger/pembayaran, transaksi/void, laporan, profil, PIN, parser, dan tutup hari; route publik memiliki kebijakan terpisah.

## 17. Bagaimana autentikasi dan Mode Pemilik dilindungi?

Sesi memakai JWT bertanda tangan di cookie `httpOnly`, `SameSite=Lax`, dan `Secure` pada produksi. Mode Pemilik memerlukan PIN dan cookie bertanda tangan yang terikat ke `shopId`. Rate limit persisten diuji pada MongoDB in-memory; belum ada penetration test independen.

## 18. Apakah data pelanggan dikirim ke AI atau dibagikan antar toko?

Field nomor telepon pelanggan tidak ditambahkan sebagai konteks terpisah ke Gemini, tetapi angka yang diketik/diucapkan dalam transkrip dapat ikut terkirim. Kueri dan mutasi API inti dibatasi pada `shopId` sesi. Akses fisik database dan kebijakan retensi deployment tetap menjadi tanggung jawab operator.

## 19. Bagaimana menangani injeksi atau teks berbahaya?

API memakai batas body, sanitasi, dan validasi skema. UI merender teks melalui React; ekspor CSV juga menetralkan formula spreadsheet pada string. Ini bukan jaminan bebas dari semua jenis serangan.

## 20. Apakah angka untung mengubah transaksi lama?

Tidak. Item transaksi menyimpan HPP saat transaksi dibuat sehingga perubahan modal katalog berikutnya tidak menulis ulang laba historis.

## 21. Apa isi file CSV dan apakah itu backup penuh?

CSV berisi semua transaksi pada tanggal Asia/Jakarta yang dipilih, termasuk status/alasan void. CSV ini bukan backup penuh: katalog, profil, pelanggan, dan seluruh ledger tidak diekspor sebagai paket pemulihan database.

## 22. Apakah performa sudah diuji pada skala produksi?

Pagination dan agregasi diuji dengan fixture in-memory 1.000 produk, 500 pelanggan, dan 20.000 transaksi/mutasi. Itu bukan benchmark HTTP/Atlas dan tidak menjamin kapasitas produksi.

## 23. Apakah KaKap memenuhi aksesibilitas dan performa lomba?

Axe dan Lighthouse mobile production diuji pada landing, login, kasir, kasbon, katalog, laporan, pengaturan, dan etalase. Skor tiap rute memenuhi ambang 90/95/95; skor kasir terendah adalah 94/100/100. Zoom browser 200% nyata dan perangkat fisik tetap belum diuji.

## 24. Apakah aplikasi sudah dicoba lima pemilik warung?

Belum. Dokumen checklist menyediakan tugas dan kolom kosong untuk waktu, kesalahan, dan komentar. Hasil harus dikumpulkan dari peserta sungguhan, bukan direka oleh tim.

## 25. Apa yang masih perlu dibuktikan sebelum rilis?

MongoDB Atlas/replica set produksi dan migrasi indeks pada data lama, perangkat Android/mic fisik, lima uji pemilik warung, aturan AI lomba, Lighthouse rute selain landing, zoom 200%, dan kesiapan backup database masih terbuka.
