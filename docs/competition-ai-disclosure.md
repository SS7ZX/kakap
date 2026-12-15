# Pengakuan Bantuan AI dan Verifikasi Lomba

Dokumen ini bukan nasihat hukum. Peserta wajib membaca aturan lomba resmi yang dipublikasikan penyelenggara.

## Penggunaan AI dalam Proyek

Kara menggunakan:

- Gemini 2.5 Flash untuk menafsirkan ucapan menjadi struktur transaksi.
- Fallback parser lokal untuk keadaan API key kosong, timeout, kuota habis, atau respons tidak valid.
- Hasil parser tetap harus diperiksa pengguna sebelum menyimpan data.

## Pengakuan yang Dapat Digunakan

Gunakan kalimat berikut bila penyelenggara meminta pengakuan bantuan AI:

> Kara dikembangkan dengan bantuan alat rekayasa dan pemeriksaan berbasis AI. AI digunakan untuk bantuan implementasi, pengujian, dan pemeriksaan, sementara keputusan produk, konfigurasi, data uji, serta verifikasi akhir tetap dilakukan oleh tim peserta.

## Transparansi Suara

Ucapkan kepada juri:

- Input teks tidak dikirim ke Gemini.
- Input suara yang diproses browser dapat menggunakan layanan pengenalan suara pihak ketiga tergantung browser dan perangkat.
- Payload Gemini dibatasi pada teks ternormalisasi, nama produk, dan nama pelanggan.
- Nomor telepon tidak dikirim ke Gemini.

## Verifikasi Sebelum Presentasi

- Tulis AI key hanya di `.env.local`, jangan commit.
- Jalankan mode produksi dengan `JWT_SECRET` kuat.
- Jangan menggandakan `.env.local` ke dokumen atau screenshot.
- Uji aturan lomba tentang data, API, dan penggunaan model.
