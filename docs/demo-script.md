# Panduan Demo End-to-End KaKap

Dokumen ini adalah runbook operator sekaligus naskah presentasi. Ikuti langkah yang cocok untuk durasi acara. Demo harus memperlihatkan sistem yang benar-benar berjalan; jangan mengarang hasil, membuka data pelanggan sungguhan, atau menyebut transaksi tersimpan sebelum aplikasi mengonfirmasi sukses.

### Navigasi cepat

- [Persiapan lokal terisolasi](#3-menjalankan-rehearsal-terisolasi-pada-komputer-lokal)
- [Checklist dan gerbang go/no-go](#4-checklist-sebelum-penonton-masuk)
- [Demo cepat 3 menit](#5-naskah-demo-cepat-3-menit)
- [Walkthrough 8–12 menit](#6-walkthrough-penuh-8-12-menit)
- [Pemulihan jika terjadi masalah](#9-cabang-cadangan-berdasarkan-kegagalan)
- [Klaim dan batas bukti](#12-klaim-yang-aman-dan-tidak-aman)

## 1. Tujuan demo

Dalam demonstrasi, tunjukkan satu alur usaha yang utuh:

1. Masuk ke toko demo yang terisolasi.
2. Buat penjualan dari suara atau teks.
3. Periksa dan konfirmasi draft sebelum simpan.
4. Tunjukkan struk, stok, dan angka kas.
5. Catat penjualan dengan uang muka dan sisa kasbon pelanggan.
6. Catat cicilan kasbon.
7. Catat kulakan dan perubahan stok/HPP.
8. Buka katalog dan etalase publik.
9. Buka laporan, cetak rekap, tutup hari, atau unduh CSV sesuai waktu.
10. Opsional: tunjukkan antrean offline, koreksi/void, dan batas Mode Kasir.

**Pesan inti:** suara mempercepat input, tetapi pengguna tetap memegang kendali. KaKap menampilkan draft, server memvalidasi dan menghitung ulang, lalu pengguna menyimpan secara sadar.

## 2. Batas dan aturan demo yang aman

- Gunakan tenant demo terisolasi, database lokal uji, atau environment staging khusus demo.
- Jangan jalankan seed, reset, atau transaksi pada database pengguna/production.
- Tombol **Masuk sebagai Demo** membuat toko demo terpisah untuk sesi. Slug etalase demo dapat berbeda setiap sesi; jangan mengasumsikan alamat selalu `/toko/warung-bu-sari`.
- PIN bawaan fixture demo adalah `1234`. Gunakan hanya pada akun demo uji; jangan gunakan PIN ini untuk akun warung nyata.
- Template demo memakai data fiktif, termasuk nomor WhatsApp fixture. Jangan mengirim WhatsApp sungguhan atau menghubungi nomor fixture. Tunjukkan teks/halaman tanpa mengirim.
- Jangan menyimpan foto, audio, transkrip, nomor, atau ledger pelanggan sungguhan tanpa izin.
- Jangan menjanjikan parser selalu benar, offline penuh, backup penuh, akurasi produksi, atau keamanan yang belum diuji.
- Teks yang diketik dan hasil pengenalan suara melewati endpoint parser yang sama. Jika `GEMINI_API_KEY` aktif, teks ternormalisasi serta hingga 60 nama produk dan 60 nama pelanggan dapat dikirim ke Gemini. Field nomor telepon tersimpan, HPP, stok, dan saldo tidak ditambahkan sebagai konteks terpisah; tetapi apa pun yang diketik atau diucapkan di dalam transkrip dapat ikut dikirim sebagai teks.
- Jangan memasukkan nomor telepon atau data pribadi ke ucapan/teks transaksi saat Gemini aktif. Jika ragu, kosongkan `GEMINI_API_KEY` pada environment demo dan gunakan fallback lokal.
- Pengenalan suara browser dapat memakai layanan pihak ketiga sebelum teks mencapai KaKap. Mengosongkan `GEMINI_API_KEY` hanya menonaktifkan Gemini; untuk menghindari pengenalan suara browser, gunakan input ketik. Lihat [pengungkapan AI](competition-ai-disclosure.md).
- Jika respons hilang atau timeout setelah menekan simpan, ucapkan “status transaksi belum terkonfirmasi”, bukan “pasti tersimpan” atau “pasti belum tersimpan”. Jangan buat transaksi baru; pulihkan koneksi dan ikuti retry/sinkronisasi bawaan agar kunci idempotensi yang sama dipakai.
- Jika Gemini tidak boleh menerima data saat demo, kosongkan `GEMINI_API_KEY` di environment demo dan pastikan label parser menunjukkan fallback aturan lokal. Jangan mengubah `.env.local` yang sedang dipakai sesi lain.

## 3. Menjalankan rehearsal terisolasi pada komputer lokal

Untuk rehearsal paling aman, gunakan runner E2E produksi yang membuat MongoDB replica set in-memory. Datanya terhapus saat runner dihentikan. Jalankan pada terminal terpisah dan jangan arahkan URI ke Atlas.

Terminal pertama:

```bat
cd C:\Projects\techcomfest-2027\kara
npm ci
npm run build
npm run e2e:production
```

Tunggu sampai server menyatakan siap pada `http://localhost:3003`. Runner ini mempertahankan server hidup agar browser dapat mengaksesnya. Gunakan terminal kedua untuk mengulang tes otomatis:

```bat
cd C:\Projects\techcomfest-2027\kara
npm run e2e
```

Setelah test selesai, buka `http://localhost:3003` untuk rehearsal manual. Hentikan runner dengan `Ctrl+C` setelah selesai. Runner E2E memakai secret sementara untuk uji; jangan menyalin nilainya ke konfigurasi production.

Runner ini menggunakan port `3003`; pastikan port tersebut tidak sedang dipakai server atau proyek lain. Perintah `npm run e2e` mengakses server yang sudah berjalan, jadi jangan jalankan browser test pada URL production atau staging. Pastikan `/api/health` merespons sebelum melanjutkan. Bila memilih server dev, perlakukan seluruh data sebagai dapat berubah dan gunakan database lokal khusus uji.

Jika memilih `npm run dev`, pastikan `.env.local` hanya menunjuk database lokal khusus uji yang memang boleh diubah. MongoDB harus mendukung transaction/replica set untuk alur transaksi. Jangan seed atau reset database yang berisi data nyata.

## 4. Checklist sebelum penonton masuk

### A. 1 hari sampai 30 menit sebelum demo

- [ ] Pastikan aturan TechComFest yang berlaku sudah dibaca; konfirmasi kebijakan bantuan AI, Gemini, penggunaan API, dan pengungkapan provider.
- [ ] Tentukan environment demo dan pastikan bukan database warung/production.
- [ ] Jalankan `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, dan `npm run e2e` pada perubahan yang akan dipresentasikan.
- [ ] Pastikan environment production/staging memiliki secret kuat dan bukan nilai contoh.
- [ ] Pastikan MongoDB deployment mendukung transaksi. Jangan menyimpulkan dari URI saja.
- [ ] Pastikan aplikasi dapat dibuka di perangkat dan browser presentasi.
- [ ] Uji mode mikrofon dan input teks. Web Speech API tidak tersedia di semua browser.
- [ ] Cek izin mikrofon, volume, koneksi, ukuran teks, dan zoom layar.
- [ ] Siapkan browser profile khusus demo; bersihkan tab yang menampilkan informasi pribadi.
- [ ] Siapkan catatan fallback tercetak atau di luar layar.
- [ ] Jika akan demo WhatsApp, siapkan nomor uji milik tim dengan persetujuan. Jangan memakai nomor fixture demo.
- [ ] Jangan menjadwalkan reset demo saat penonton sedang memakai sesi yang sama.

### B. 10 menit sebelum tampil

- [ ] Buka aplikasi dan cek `/api/health` hanya untuk memastikan status tersedia; endpoint sehat tidak membuktikan semua alur bisnis sehat.
- [ ] Masuk melalui tombol demo dan pastikan nama toko berlabel demo.
- [ ] Pastikan berada di tenant demo yang benar. Bila perlu, cek toko melalui Pengaturan atau `/api/auth/me` hanya pada dev/staging.
- [ ] Pastikan awal demo bersih. Di **Pengaturan > Reset Data Demo**, reset hanya tenant demo terisolasi yang sedang digunakan; periksa hasil sukses setelah reset.
- [ ] Jangan klik reset berulang kali atau reset tenant sesi demo orang lain.
- [ ] Jika perlu operasi pemilik, buka Mode Pemilik dengan PIN demo. Pastikan indikator mode berubah dan route pemilik benar-benar dapat digunakan.
- [ ] Buka Kasir dan uji satu ucapan tanpa menyimpan, lalu batalkan draft.
- [ ] Jika memakai mode ketik, tutup permission prompt atau dialog browser yang mengganggu.
- [ ] Jika koneksi rapuh, jangan bergantung pada Gemini/mic; pilih input teks dan jelaskan fallback.
- [ ] Pastikan tombol/area demo tidak tertutup zoom browser atau devtools.

### C. Fixture setelah reset (indikasi untuk verifikasi)

Fixture seed saat ini mencakup barang contoh berikut. Angka ini hanya berlaku jika demo baru saja di-reset ke fixture yang sama:

| Barang | Harga contoh | HPP contoh | Stok awal | Ambang |
|---|---:|---:|---:|---:|
| Nasi Goreng | Rp15.000 | Rp9.000 | 28 porsi | 5 |
| Es Teh | Rp5.000 | Rp1.500 | 50 gelas | 10 |
| Telur Ayam | Rp28.000 | Rp25.000 | 3 kg | 5 |
| Ayam Goreng | Rp14.000 | Rp8.500 | 4 potong | 6 |

Pak Budi pada fixture memiliki saldo awal Rp30.000. Nilai ini sudah diverifikasi pada clone demo melalui test; jangan anggap sebagai saldo semua sesi bila fixture berubah.

Seed juga menghasilkan riwayat transaksi contoh 30 hari. Angka omzet “hari ini” dapat berubah mengikuti tanggal/jam seed dan tidak perlu dihafal. Tunjukkan angka aktual yang tampil pada sesi.

### D. Gerbang go/no-go

**Lanjutkan demo mutasi hanya jika semua ini benar:**

- Environment dan tenant yang tampil memang milik sesi demo yang disiapkan.
- `/api/health` tersedia, login demo berhasil, dan nama toko menandakan demo.
- Draft dapat diproses dan diedit; satu transaksi uji tanpa simpan dapat dibatalkan.
- Operator tahu apakah parser memakai Gemini atau fallback, dan dapat menjelaskan data yang mungkin dikirim.
- Tidak ada data pribadi, antrean offline lama, atau dialog eksternal yang tidak diinginkan.

**Jangan lakukan transaksi langsung** bila tenant/target database tidak pasti, reset gagal, status server tidak dapat dibaca, antrean lama belum direkonsiliasi, atau kebijakan AI lomba belum dikonfirmasi. Ganti ke penjelasan statis atau rekaman/screenshot yang diberi label sebagai contoh, bukan hasil sesi langsung.

### E. Pembagian peran jika ada lebih dari satu presenter

- **Presenter:** menyampaikan narasi dan menyebut batas/hasil hanya yang terlihat.
- **Operator:** mengendalikan browser, memasukkan data fiktif, memeriksa draft, dan tidak menekan simpan tanpa read-back.
- **Pengamat/pencatat waktu:** memberi tanda saat waktu hampir habis dan mencatat kendala tanpa menyimpan token, nomor, transkrip pribadi, atau tangkapan layar sensitif.

Jika hanya satu orang, utamakan urutan operator dan jangan berbicara sambil melewati konfirmasi penting.

### Perubahan yang diharapkan bila naskah cepat dijalankan berurutan

Angka berikut adalah pemeriksaan silang untuk satu tenant baru/reset dengan fixture di atas. Jangan gunakan jika tenant sudah punya transaksi lain, atau setelah langkah dibatalkan/diulang:

| Titik pemeriksaan | Hasil yang diharapkan |
|---|---|
| Setelah penjualan tunai 2 Nasi Goreng + 1 Es Teh | Total Rp35.000; terima Rp50.000; kembalian Rp15.000; stok menjadi 26 porsi dan 49 gelas |
| Setelah kasbon 2 Nasi Goreng + 1 Es Teh, DP Rp20.000 | Total Rp35.000; kasbon baru Rp15.000; stok menjadi 24 porsi dan 48 gelas; saldo Pak Budi menjadi Rp45.000 sebelum cicilan |
| Setelah cicilan Rp10.000 | Saldo Pak Budi menjadi Rp35.000 |
| Setelah kulakan 2 kg telur seharga total Rp60.000 | Stok menjadi 5 kg; HPP katalog menjadi Rp30.000/kg sesuai harga per unit yang diparse |

Jika angka aktual berbeda, **berhenti sebelum langkah berikutnya**. Periksa apakah fixture benar-benar baru, item/jumlah/pembayaran yang tersimpan cocok, atau apakah tenant sudah pernah dipakai. Jangan mengoreksi angka dengan transaksi tambahan demi mencocokkan tabel.

## 5. Naskah demo cepat 3 menit

Alur wajib adalah draft → read-back → konfirmasi pengguna → status server → verifikasi hasil. Jika waktu habis, potong fitur opsional; jangan memotong pemeriksaan sebelum simpan atau verifikasi status.

### 0:00–0:25 — Masalah dan janji produk

**Ucapkan:**

> “Di warung, penjaga sering melayani orang sambil mengingat barang, uang, dan kasbon. KaKap membantu mencatat lebih cepat lewat suara atau ketik. Yang penting, hasil suara tidak langsung masuk pembukuan: selalu ada draft yang bisa diperiksa.”

**Tampilkan:** landing page dan contoh struk. Jangan mulai dengan daftar panjang fitur.

### 0:25–1:20 — Penjualan tunai dan kembalian

1. Pilih **Coba Demo**.
2. Di Kasir, pakai mikrofon bila sudah diuji. Jika tidak, ketik:

```text
Jual dua nasi goreng dan satu es teh
```

3. Tekan **Proses**.
4. Tunjukkan **Konfirmasi Hasil Tafsir**: dua Nasi Goreng, satu Es Teh, total Rp35.000.
5. Baca ulang intent, nama barang, jumlah, harga/total, dan metode pembayaran. Sebutkan bahwa pengguna bisa mengubah barang/jumlah sebelum simpan.
6. Pada uang diterima, pilih Rp50.000 bila tombol nominal cepat tersedia.
7. Tunjukkan kembalian Rp15.000.
8. Tekan **Simpan Transaksi** dan tunggu status sukses serta struk “Transaksi Tersimpan”.

**Ucapkan:**

> “Server tetap mengambil harga dari katalog dan menghitung ulang total. Jika respons simpan tidak terkonfirmasi, kita tidak menebak hasilnya: kita pulihkan koneksi, ikuti retry aman, lalu cocokkan status sebelum melanjutkan.”

### 1:20–2:10 — Kasbon dan cicilan

1. Di Kasir, ketik:

```text
Jual dua nasi goreng satu es teh, bayar dua puluh ribu sisanya Pak Budi utang
```

2. Periksa total Rp35.000, DP Rp20.000, dan sisa kasbon Rp15.000.
3. Periksa nama pelanggan **Pak Budi** sebelum menyimpan.
4. Simpan dan tunjukkan struk kasbon.
5. Buka **Kasbon**, cari Pak Budi, lalu tunjukkan saldo awal + kasbon baru.
6. Pilih **Catat Bayar**, isi cicilan contoh Rp10.000, lalu simpan.
7. Tunjukkan mutasi pembayaran dan saldo baru. Jika fixture baru di-reset, saldo menjadi Rp35.000 (Rp30.000 awal + Rp15.000 kasbon baru − Rp10.000 cicilan).

**Ucapkan:**

> “Kasbon adalah mutasi ledger. Pembayaran lebih besar daripada saldo ditolak server; pengulangan request dengan kunci yang sama tidak boleh membuat cicilan ganda.”

### 2:10–2:35 — Kulakan dan stok

1. Pastikan Mode Pemilik terbuka. Jika diperlukan, verifikasi PIN demo `1234`.
2. Kembali ke Kasir dan ketik:

```text
Beli telur dua kilo enam puluh ribu
```

3. Periksa draft sebagai **Kulakan**: 2 kg dan total Rp60.000.
4. Simpan, lalu buka Katalog.
5. Cari Telur Ayam. Tunjukkan stok awal 3 kg menjadi 5 kg dan HPP menjadi Rp30.000/kg sesuai harga kulakan per unit.

**Ucapkan:** “Satu kuantitas dan HPP yang salah bisa berdampak ke modal; karena itu perubahan kulakan membutuhkan mode pemilik dan konfirmasi.”

### 2:35–3:00 — Laporan dan penutup

1. Buka **Laporan**.
2. Tunjukkan angka aktual: omzet, untung kotor, kasbon, dan stok menipis. Ingatkan untung yang ditampilkan bukan laba bersih.
3. Tunjukkan **Unduh CSV** atau cetak rekap bila waktu cukup.

**Tutup dengan:**

> “KaKap membantu pencatatan, bukan menggantikan pemeriksaan pemilik. Test otomatis lokal kami lulus, tetapi uji lima pemilik warung, perangkat fisik, dan database deployment nyata masih menjadi pekerjaan sebelum klaim siap production.”

## 6. Walkthrough penuh 8-12 menit

Gunakan bila juri meminta alur menyeluruh, bukan hanya pitch singkat.

### Bagian 1 — Login dan batas Mode Pemilik (45 detik)

1. Mulai dari `/login` atau landing.
2. Tekan tombol **Masuk sebagai Demo**; jangan login dengan akun template demo lewat email/password.
3. Pastikan dialihkan ke Kasir dan label demo terlihat.
4. Jelaskan bahwa tiap sesi demo menerima salinan toko dengan `shopId` berbeda.
5. Tunjukkan Mode Pemilik/Kasir. Tunjukkan bahwa kulakan, pembayaran kasbon, koreksi, ekspor, dan tutup hari dibatasi server, bukan sekadar disembunyikan UI.
6. Bila perlu membuka kembali, masukkan PIN demo `1234` pada dialog; jangan menampilkan percobaan PIN salah berkali-kali.

### Bagian 2 — Penjualan, draft, alias, dan struk (90 detik)

Gunakan transaksi tunai di naskah cepat. Jangan menambah operasi jika waktu sempit.

Sebelum simpan, lakukan read-back singkat: **jenis transaksi → barang dan jumlah → total → pembayaran/pelanggan**. Minta operator kedua menyetujui nilai yang akan ditulis bila tim terdiri dari beberapa orang.

Poin yang diterangkan:

- Input teks tersedia bila mikrofon tidak didukung.
- Draft memperlihatkan transkrip, hasil parser, catatan, barang, jumlah, harga, uang diterima, dan kembalian.
- Pengguna boleh membatalkan atau mengedit sebelum simpan.
- Bila nama yang dikenali salah tetapi dipetakan ke barang yang benar, pengguna dapat memilih **Simpan koreksi sebagai alias**. Ini adalah tindakan pemilik dan mengubah katalog; jangan klik kecuali siap menunjukkan perubahan tersebut.
- Setelah simpan berhasil, struk muncul. Tombol WhatsApp membuka alur berbagi; minta izin sebelum mengirim ke nomor sungguhan.

Verifikasi setelah simpan:

- Pesan sukses terlihat.
- Struk sesuai item/total.
- Stok produk turun sesuai qty.
- Riwayat transaksi di laporan mencantumkan transaksi.

### Bagian 3 — Penjualan kredit, pembayaran, dan ledger (90 detik)

Gunakan frase kasbon dari naskah cepat. Setelah transaksi tersimpan:

1. Cari Pak Budi pada Kasbon.
2. Cocokkan saldo dengan nilai yang tampak aktual.
3. Buka riwayat/mutasi.
4. Catat cicilan Rp10.000.
5. Verifikasi nominal payment dan saldo sesudahnya.
6. Secara verbal jelaskan tombol pengingat WhatsApp tersedia, tetapi jangan kirim pesan saat presentasi tanpa persetujuan penerima.

Jika nama pelanggan tidak cocok atau parser menandai nama ambigu, berhenti dan pilih pelanggan yang benar. Jangan menyimpan kasbon kepada pelanggan yang salah demi mengejar waktu.

### Bagian 4 — Kulakan dan HPP (60 detik)

1. Pastikan owner mode aktif.
2. Proses ucapan kulakan telur 2 kg / Rp60.000.
3. Periksa intent kulakan, qty, nilai, total, dan HPP sebelum simpan.
4. Simpan.
5. Periksa stok dan HPP barang pada Katalog.
6. Jelaskan HPP transaksi lama tetap memakai snapshot, walaupun HPP katalog berubah.

### Bagian 5 — Katalog, pencarian, stok menipis (45 detik)

1. Buka Katalog & Stok.
2. Cari alias contoh `telor` atau `nasgor`.
3. Gunakan filter stok menipis.
4. Tunjukkan data stok, harga, HPP, serta etalase publik hanya bila Mode Pemilik aktif.
5. Jangan menghapus atau mengubah barang fixture secara spontan; perubahan itu dapat merusak langkah setelahnya.

### Bagian 6 — Etalase publik dan pesanan (60 detik)

1. Buka Pengaturan dan modal QR etalase, atau gunakan slug toko sesi saat ini.
2. Slug tenant demo biasanya berformat `warung-bu-sari-<id-sesi>`. Gunakan QR/slug dari sesi aktif; jangan pakai slug template bersama.
3. Tunjukkan produk publik, harga, dan status tersedia.
4. Tambahkan produk ke keranjang dan isi nama/catatan fiktif.
5. Tunjukkan total dan tombol **Salin Rincian Pesanan** atau **Kirim Pesanan via WA**.
6. Jangan kirim pesan WhatsApp. Jika tombol membuka aplikasi eksternal, batalkan sebelum mengirim.

Jelaskan bahwa etalase membentuk pesanan WhatsApp, bukan transaksi pembayaran yang otomatis mengurangi stok.

### Bagian 7 — Laporan, CSV, cetak, tutup hari (90 detik)

1. Buka Laporan dalam Mode Pemilik.
2. Tunjukkan tanggal laporan dan angka aktual yang dihitung untuk Asia/Jakarta.
3. Jelaskan angka untung merupakan untung kotor, bukan laba bersih.
4. Klik **Unduh CSV** hanya jika memang ingin membuat file di perangkat demo. CSV memuat transaksi pada satu tanggal, termasuk status void; itu bukan backup penuh.
5. Opsi **Cetak Rekap Arus Kas (PDF)** membuka dialog cetak browser. Jika tidak tersedia printer, pilih simpan sebagai PDF atau batalkan; jangan mengklaim file PDF sudah tersimpan jika belum memilih lokasi.
6. Tutup hari hanya pada sesi demo uji yang sudah di-reset dan bila ada cukup waktu. Isi Uang Awal dan Uang Kas Nyata sesuai angka simulasi yang jelas disebut fiktif.
7. Tekan **Tutup hari ini** dan periksa status. Satu tutup hari per toko/tanggal; request ulang dengan nilai berbeda ditolak.

Jangan mengarang angka kas aktual. Untuk demo tutup hari, katakan bahwa nilai kas nyata adalah nilai yang dimasukkan oleh operator sebagai simulasi.

## 7. Segmen opsional: koreksi/void transaksi (60–90 detik)

Lakukan hanya dalam tenant demo terisolasi dan setelah memastikan barang/uang fiktif.

1. Buka Laporan dan riwayat transaksi hari ini.
2. Pilih transaksi yang baru dibuat dan tekan **Koreksi transaksi**.
3. Masukkan alasan yang benar, misalnya `uji demo salah input`.
4. Baca peringatan bahwa arus kas dicatat sebagai arus balik.
5. Simpan koreksi dan tunggu status sukses.
6. Verifikasi transaksi ditandai void pada CSV/riwayat yang relevan dan stok kembali sesuai aturan.

Jangan void transaksi kasbon yang sudah menerima pembayaran cicilan. Aplikasi dapat menolak karena belum bisa mengalokasikan cicilan ke transaksi asal. Jangan menjanjikan uang fisik otomatis kembali; sistem hanya mencatat koreksi pembukuan.

## 8. Segmen opsional: antrean offline terkontrol (2 menit)

Jangan jadikan ini langkah pertama demo. Gunakan hanya jika koneksi stabil dapat dipulihkan dan browser demo memakai tenant uji.

### Sebelum memulai

- Kasir sudah login dan halaman sudah terbuka.
- Pastikan jaringan yang dimatikan hanya browser demo.
- Jangan reload halaman ketika offline.
- Beri tahu penonton bahwa antrean berarti **belum tersimpan ke server**.

### Langkah

1. Buka DevTools Network dan aktifkan simulasi **Offline** untuk browser demo (atau gunakan kontrol jaringan uji yang disepakati).
2. Pastikan indikator aplikasi menunjukkan Offline.
3. Ketik transaksi fiktif kecil, misalnya `jual satu es teh`.
4. Proses, periksa draft, lalu tekan simpan.
5. Pastikan UI mengatakan transaksi masuk antrean offline/menunggu sinkronisasi; ini bukan konfirmasi transaksi server.
6. Pulihkan jaringan.
7. Tunggu pesan sinkronisasi sukses dan jumlah antrean turun.
8. Buka katalog dan cek stok berkurang tepat satu kali.

### Jika sinkronisasi tidak berhasil

- Jangan menghapus antrean.
- Tunjukkan alasan error yang tampil.
- Coba sinkron lagi hanya setelah jaringan/API pulih.
- Jika validasi 400/422, item dapat diperbaiki dari state gagal sesuai UI.
- Jika storage browser penuh/rusak, jangan hapus data browser saat demo; hentikan segmen dan jelaskan draft belum berhasil disimpan.
- Jika request timeout setelah dikirim, status transaksi bisa belum diketahui. Jangan kirim transaksi baru dengan kunci baru; pulihkan jaringan dan gunakan retry bawaan, lalu cocokkan riwayat/stock setelah sinkronisasi.

Yang boleh diklaim: antrean lokal, pesan error, retry, dan deduplikasi diuji otomatis pada browser test. Yang belum boleh diklaim: offline penuh di perangkat nyata atau bahwa data antrean terenkripsi.

## 9. Cabang cadangan berdasarkan kegagalan

### Mikrofon tidak ada / izin ditolak

Ucapkan:

> “Dukungan mikrofon bergantung browser dan perangkat. Input teks tetap tersedia agar pencatatan tidak terhenti.”

Lanjutkan dengan mengetik frase yang sudah disiapkan. Jangan habiskan waktu presentasi untuk mengubah permission browser.

### Gemini timeout / API key kosong

Ucapkan:

> “Ini memakai parser aturan cadangan. Kami tetap menunjukkan hasil sebagai draft dan meminta pengguna memeriksa sebelum simpan.”

Periksa label sumber parser. Jangan menyebut hasil fallback sebagai hasil Gemini.

### AI memberi hasil ambigu

- Jangan simpan.
- Tunjukkan item/nama pelanggan ambigu.
- Pilih koreksi manual atau batalkan.
- Ini contoh penting bahwa keputusan akhir tetap di pengguna.

### Database atau server tidak tersedia

- Jangan tekan simpan berulang kali secara panik.
- Jangan mengklaim sukses.
- Jika halaman menunjukkan antrean offline, jelaskan item masih menunggu dan belum terkonfirmasi server.
- Jika respons hilang setelah submit, statusnya belum terkonfirmasi; transaksi mungkin sudah commit. Pulihkan koneksi, gunakan retry bawaan dengan kunci yang sama, lalu cek riwayat dan stok sebelum mencoba hal lain.
- Hanya jika aplikasi secara eksplisit menolak transaksi dengan error validasi, sebut bahwa transaksi tersebut tidak diterima dan perbaiki draft sesuai pesan.
- Lanjutkan dengan screenshot lokal yang telah diambil dari fixture, diagram, atau alur ketik tanpa menyatakan mutasi berhasil.
- Jangan menunjukkan screenshot lama seolah-olah data itu baru dibuat di sesi langsung.

### Tenant demo / PIN bermasalah

- Jangan gunakan token, cookie, atau akses sesi pengguna lain.
- Kembali ke login dan buat sesi demo baru.
- Reset hanya tenant sesi sendiri melalui Pengaturan jika backend sehat.
- Bila reset gagal, hentikan demo mutasi dan lanjutkan penjelasan statis.

### WhatsApp tidak terpasang atau tidak ada jaringan

- Pilih **Salin Rincian Pesanan** bila tersedia.
- Tunjukkan isi yang tersalin hanya bila dapat dilakukan tanpa mengungkap nomor nyata.
- Jelaskan WhatsApp adalah kanal eksternal, bukan layanan KaKap.

## 10. Reset dan pembersihan setelah demo

1. Jangan reset sebelum mengunduh bukti yang memang sudah disetujui tim.
2. Bila menggunakan tenant demo, buka Pengaturan > **Reset Data Demo** hanya untuk memulihkan sesi demo terisolasi sendiri.
3. Periksa notifikasi sukses dan data kembali ke fixture.
4. Logout.
5. Hentikan runner in-memory lokal jika digunakan.
6. Pastikan tidak ada item offline yang masih pending/failed. Jangan menghapus antrean yang belum direkonsiliasi.
7. Jangan menyimpan cookies/session browser sebagai artefak.
8. Hapus hanya screenshot/log demo yang mengandung data sensitif dan memang berada dalam cakupan; jangan membersihkan folder kerja secara luas.
9. Bila memakai staging, tentukan retensi dan reset staging bersama operator. Jangan menjalankan reset tanpa konfirmasi pemilik environment.

## 11. Checklist operator saat demo

### Sebelum

- [ ] Environment demo terisolasi dan sehat.
- [ ] Toko berlabel demo dan data fixture dikenali.
- [ ] PIN hanya digunakan pada tenant demo.
- [ ] Mic dan teks sudah diuji.
- [ ] Koneksi dan Gemini/fallback sudah dipastikan.
- [ ] Browser tidak menampilkan rahasia, nomor, cookie, atau terminal berisi env.
- [ ] Tab etalase menggunakan slug tenant demo aktif.
- [ ] Rencana pemulihan dan narasi kegagalan disiapkan.

### Saat demo

- [ ] Sebutkan draft sebelum transaksi disimpan.
- [ ] Baca total, pelanggan, dan pembayaran dengan jelas.
- [ ] Tunggu status server sebelum menyebut berhasil.
- [ ] Bedakan transaksi tersimpan dan transaksi antre offline.
- [ ] Gunakan data fiktif.
- [ ] Minta izin sebelum membuka WhatsApp eksternal.
- [ ] Tunjukkan angka yang benar-benar tampil; jangan hafal angka yang bisa berubah.

### Sesudah

- [ ] Demo ditutup dan logout.
- [ ] Tidak ada data peserta tersimpan di antrean browser.
- [ ] Reset hanya environment demo yang berwenang.
- [ ] Catat masalah nyata secara terpisah; jangan mengubah hasil uji dengan asumsi.

## 12. Klaim yang aman dan tidak aman

### Aman bila sesuai hasil yang tercatat

- “Draft suara dapat diperiksa dan dikoreksi sebelum disimpan.”
- “Server menghitung ulang harga barang katalog.”
- “Uji otomatis lokal untuk alur transaksi dan retry lulus pada MongoDB replica set in-memory.”
- “Parser memiliki fallback aturan lokal.”
- “Set blind parser masih 24/30.”
- “Demo publik menggunakan tenant terpisah yang diuji dengan dua sesi browser.”
- “CSV mengekspor transaksi untuk tanggal terpilih, bukan seluruh database.”
- “Kami belum menyelesaikan uji lima pemilik warung dan perangkat nyata.”

### Jangan diklaim

- “Akurasi parser 100% di dunia nyata.”
- “Data atau transaksi tidak mungkin hilang.”
- “Offline penuh.”
- “Semua kemungkinan IDOR sudah terbukti tertutup.”
- “Sudah production-ready atau tersertifikasi.”
- “AI tidak pernah mengirim data keluar.”
- “KaKap memproses pembayaran WhatsApp.”
- “CSV adalah backup lengkap.”
- “Void membuktikan uang tunai telah benar-benar dikembalikan.”
- “Lima pemilik warung sudah menyetujui,” sebelum studi dilakukan.

## 13. Jawaban singkat saat juri bertanya

**Apa yang paling penting?**

> “KaKap menghubungkan input cepat dengan pembukuan yang tetap harus dikonfirmasi manusia. Kami mengutamakan transaksi yang bisa diperiksa, bukan mengklaim AI selalu benar.”

**Apa yang terjadi jika AI mati?**

> “Parser aturan lokal menjadi fallback untuk kasus yang didukung. Kami memberi label sumber parser dan tetap meminta pemeriksaan draft.”

**Apakah input ketik juga dapat dikirim ke Gemini?**

> “Ya. Saat kunci Gemini aktif, teks ternormalisasi dan nama produk/pelanggan yang diperlukan dapat dikirim lewat parser yang sama, termasuk teks yang diketik. Field nomor telepon tersimpan, HPP, stok, dan saldo tidak ditambahkan sebagai konteks terpisah; tetapi data sensitif yang dimasukkan ke transkrip dapat ikut terkirim. Input suara juga dapat memakai layanan pengenalan browser.”

**Apa batas bukti hari ini?**

> “Pada verifikasi lokal 16 Desember 2026, 56/56 unit/integrasi dan 39/39 E2E pada build production dengan MongoDB replica set in-memory lulus. Database deployment, pengguna nyata, mikrofon fisik, dan aturan AI panitia belum divalidasi.”

**Apakah sudah diuji pengguna?**

> “Belum. Checklist lima pemilik sudah disiapkan tetapi hasil sengaja belum diisi.”

## 14. Tindak lanjut setelah acara

Catat temuan menggunakan fakta, bukan kesan umum saja:

| Waktu | Langkah demo | Yang terlihat | Error/pesan | Tindakan pemulihan | Dampak |
|---|---|---|---|---|---|
|  |  |  |  |  |  |

Jangan mencatat token, cookie, secret, nomor pelanggan, atau transkrip pribadi. Masalah demo bukan otomatis hasil uji pemilik warung; pisahkan keduanya dalam laporan.

## 15. Referensi internal

- Hasil verifikasi dan batas audit: [Laporan audit](audit/02-final-report.md)
- Checklist manual dan studi lima pemilik: [Checklist uji manual](manual-checklist.md)
- Pertanyaan juri: [Tanya jawab juri](jury-qa.md)
- Pengungkapan AI: [Pengungkapan AI](competition-ai-disclosure.md)
- Penjelasan produk/arsitektur: [Penjelasan proyek](PROJECT-EXPLANATION.md)
