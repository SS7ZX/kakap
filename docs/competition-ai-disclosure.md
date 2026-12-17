# Pengakuan Bantuan AI dan Verifikasi Lomba

Dokumen ini bukan nasihat hukum. Peserta wajib membaca aturan lomba resmi yang dipublikasikan penyelenggara.

## Penggunaan AI dalam Proyek

KaKap menggunakan:

- Gemini 2.5 Flash untuk menafsirkan ucapan menjadi struktur transaksi.
- Fallback parser lokal untuk keadaan API key kosong, timeout, kuota habis, atau respons tidak valid.
- Hasil parser tetap harus diperiksa pengguna sebelum menyimpan data.

## Pengakuan yang Dapat Digunakan

Gunakan kalimat berikut bila penyelenggara meminta pengakuan bantuan AI:

> KaKap dikembangkan dengan bantuan alat rekayasa dan pemeriksaan berbasis AI. AI digunakan untuk bantuan implementasi, pengujian, dan pemeriksaan, sementara keputusan produk, konfigurasi, data uji, serta verifikasi akhir tetap dilakukan oleh tim peserta.

## Transparansi Suara

Ucapkan kepada juri:

- Input yang diketik dan hasil pengenalan suara browser sama-sama dikirim ke endpoint parser KaKap.
- Jika `GEMINI_API_KEY` aktif, parser mengirim teks ternormalisasi dan hingga 60 nama produk serta 60 nama pelanggan ke Gemini 2.5 Flash. Ini berlaku juga untuk input ketik.
- Field nomor telepon pelanggan, HPP, stok, dan saldo kasbon tidak ditambahkan sebagai konteks terpisah ke payload Gemini. Namun, isi transkrip dikirim sebagai teks; nomor atau data pribadi yang diketik/diucapkan di dalamnya dapat ikut terkirim. Jangan masukkan data pribadi ke teks transaksi.
- Pengenalan suara dapat memproses audio melalui layanan pihak ketiga yang dipilih browser/perangkat sebelum hasil teks dikirim ke KaKap.
- Mengosongkan `GEMINI_API_KEY` memakai parser aturan lokal dan mencegah pengiriman ke Gemini, tetapi tidak mengubah layanan pengenalan suara browser. Gunakan input ketik untuk menghindari pemrosesan mikrofon tersebut.

## Verifikasi Sebelum Presentasi

- Tulis AI key hanya di `.env.local`, jangan commit.
- Jalankan mode produksi dengan `JWT_SECRET` kuat.
- Jangan menggandakan `.env.local` ke dokumen atau screenshot.
- Uji aturan lomba tentang data, API, dan penggunaan model.
