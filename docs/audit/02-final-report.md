# Laporan Audit KaKap

Tanggal verifikasi: 2026-12-15
Branch: `audit/catalog-pagination-v4`
Status: **belum dinyatakan siap lomba** — pengujian manusia, perangkat nyata, dan deployment masih terbuka.

## Ringkasan

Audit meliputi alur transaksi dan kasbon, isolasi tenant, autentikasi, parser, antrean offline, export CSV, UI utama, dan dokumentasi kesiapan lomba. Temuan yang direproduksi dengan tes diperbaiki secara terarah. Pengujian finansial memakai MongoDB replica set in-memory; tidak ada database pengguna, MongoDB Atlas, atau layanan AI berbayar yang digunakan.

## Bukti verifikasi terbaru

| Pemeriksaan | Hasil |
|---|---|
| `npm test -- --test-concurrency=1` | TERBUKTI — 56/56 unit dan integrasi |
| `npx tsc --noEmit` | TERBUKTI — lulus |
| `npm run lint` | TERBUKTI — lulus |
| `npm run build` | TERBUKTI — build production lulus |
| `npm audit` | TERBUKTI — 0 vulnerability |
| `npm run evaluate:parser` | TERBUKTI — intent 100/100 pada corpus pengembangan; entitas 24/24 pada set pengembangan kecil; blind 24/30 |
| `npm run e2e` | TERBUKTI — 37/37 pada build production dan MongoDB replica set in-memory |
| Clean clone: `npm ci`, test, typecheck, lint, build, E2E | TERBUKTI — install bersih berhasil; 56/56 unit/integrasi dan 37/37 E2E lulus, typecheck/lint/build berhasil |
| Lighthouse mobile production | TERBUKTI — semua 8 rute di bawah memenuhi Performance ≥90, Accessibility ≥95, Best Practices ≥95 |
| Viewport Playwright | TERBUKTI — 8 rute pada lebar 320, 360, 390, 640, 768, 1280, dan 1920 px tidak overflow horizontal |

Clean install mencatat peer-dependency warning karena beberapa plugin ESLint transitive belum mencantumkan ESLint 10 pada peer range. Dokumentasi Next.js lokal menyebut `eslint-config-next@16.4+` mendukung ESLint 10; lint dan build clean clone lulus. Setelah audit, opsi Mongoose `new: true/false` pada route API diganti menjadi `returnDocument: "after"/"before"`; test, build, dan 37/37 E2E production tetap lulus.

### Skor Lighthouse Performance / Accessibility / Best Practices

| Rute | Skor |
|---|---|
| `/` | 99 / 100 / 100 |
| `/login` | 100 / 100 / 100 |
| `/kasir` | 94 / 100 / 100 |
| `/kasbon` | 99 / 100 / 100 |
| `/katalog` | 100 / 100 / 100 |
| `/laporan` | 99 / 100 / 100 |
| `/pengaturan` | 100 / 100 / 100 |
| `/toko/warung-bu-sari` | 99 / 100 / 100 |

Pengukuran memakai Chromium mobile emulasi; rute privat memakai sesi demo pemilik terisolasi. Skor bukan hasil perangkat Android nyata atau uji zoom browser 200%.

## Temuan yang diperbaiki

- **Parsing slang nominal:** reproduksi merah menunjukkan `jual nasi goreng goceng` menghasilkan qty 5.000. Parser fallback kini membedakan nilai slang dari jumlah; jumlah eksplisit sesudah slang juga diuji.
- **Ekspor CSV:** ekspor lama hanya memuat 10 transaksi terbaru dan tidak menetralkan formula spreadsheet. Ekspor baru mengalirkan seluruh transaksi tanggal Jakarta yang dipilih, menyertakan status void, memeriksa sesi dan Mode Pemilik, membatasi kueri pada tenant, serta menetralkan formula dari teks tidak tepercaya.
- **Kontras kasbon:** Lighthouse menemukan teks putih pada tombol WhatsApp memiliki rasio kontras 3.65:1. Tombol aksi terkait kini memakai warna teal yang memenuhi ambang; skor Accessibility kasbon menjadi 100.
- **Ukuran aksi utama:** CTA landing, Proses, dan Simpan kasir minimum 56 px; mic memenuhi 80 px bila Web Speech tersedia. Ukuran aktual diuji otomatis di Chromium.
- **Dokumentasi:** jawaban juri berisi 25 pertanyaan dengan batas klaim; checklist lima pemilik menyediakan tugas dan kolom hasil kosong; design system mencatat pasangan warna dan rasio kontras.

## Cakupan keamanan dan integritas yang sudah diuji

- Uji JWT bertanda tangan invalid menolak 19 request terlindungi.
- Uji tenant silang HTTP mencakup katalog, pelanggan/ledger/pembayaran, transaksi/void, laporan, profil toko, PIN, parser, tutup hari, dan CSV. Ini belum pembuktian formal semua route dan semua variasi input.
- Transaksi, restock, pembayaran, serta void menggunakan operasi atomik/replica transaction sesuai alur; uji paralel 20 request idempoten menghasilkan satu efek.
- Property test menguji saldo utang pada 500 urutan mutasi integer; E2E acak memeriksa invariant stok.
- Pembatasan ukuran body JSON, rate limit persisten, lockout PIN/login, header keamanan, dan pemisahan tenant demo diuji otomatis.
- Gemini tidak diuji dengan layanan hidup. Tes stub memeriksa data dan prompt yang dikirim; field nomor telepon, HPP, serta stok tidak ditambahkan sebagai konteks terpisah. Nilai sensitif yang dimasukkan ke dalam transkrip dapat ikut terkirim.

## Hal yang belum terbukti

- Lima pemilik warung sungguhan belum menjalankan skenario; tabel observasi sengaja dibiarkan kosong.
- Chrome Android, mic fisik di ruang bising, perangkat HP nyata, zoom browser 200%, dan navigasi keyboard manual penuh belum diuji.
- MongoDB Atlas/replica set deployment, migrasi indeks pada data lama nyata, serta gangguan jaringan/storage pada perangkat nyata belum diuji.
- Aturan resmi TechComFest 2027 mengenai bantuan AI/API harus dikonfirmasi ke panitia.
- Blind parser tetap 24/30 dan tidak dipakai menyetel aturan; enam mismatch perlu evaluasi produk/validasi manusia.
- CSV saat ini mencadangkan transaksi untuk satu tanggal terpilih; **bukan backup penuh** katalog, profil, pelanggan, dan ledger.
- Lighthouse mengukur delapan rute utama; browser, jaringan, dan perangkat lain dapat menghasilkan skor berbeda.
- Peringatan Mongoose untuk opsi legacy `new` ditangani dengan `returnDocument`; regresi transaksi, void, pembayaran, dan API tetap lulus pada suite test dan E2E.
- Pembacaan source untuk panduan proyek menemukan tiga batas yang belum memiliki regresi terarah: parser memuat seluruh produk/pelanggan toko untuk pencocokan lokal; route transaksi mengembalikan transaksi lama ketika kunci idempotensi dipakai ulang tanpa membandingkan isi payload; dan tidak terlihat validasi maksimum atas total hasil penjumlahan seluruh item. Ini perlu diputuskan dan diuji sebelum memperluas klaim performa atau menerima nilai transaksi ekstrem.
- Naskah demo kini memiliki rehearsal terisolasi, alur langsung, fallback, dan reset tenant demo. Naskah adalah panduan operator, bukan bukti observasi pengguna; studi lima pemilik tetap belum dilakukan.

## Keputusan rilis

Gunakan hasil ini sebagai bukti pengujian lokal, bukan sertifikasi produksi atau klaim bahwa audit semua kemungkinan selesai. Jangan deploy ke data nyata sebelum operator memverifikasi konfigurasi MongoDB replica set, secret production, backup database, dan hasil uji manusia/perangkat yang masih kosong.
