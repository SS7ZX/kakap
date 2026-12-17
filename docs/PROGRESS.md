# Progress KaKap V3

Tanggal: 2026-12-15

## Basis

- Branch: `audit/catalog-pagination-v4`
- Commit awal: `72ab8f4`
- Status awal: working tree bersih

## Bagian B — Pemetaan dan baseline
TERBUKTI sebatas: source terinventaris, Next.js docs lokal dibaca, branch baru dibuat, `npm ci` berhasil setelah menghentikan dev server lama.
Typecheck/build/lint dari perubahan P0/P1 sedang berjalan dan telah lulus pada build sebelumnya.

## Bagian C — Audit dan hardening
Review independen ditemukan dan ditangani:
- Restock kini memerlukan mode pemilik.
- Laporan mendiskualifikasi transaksi voided.
- Reset demo mengganti hanya tenant terisolasi milik sesi pemanggil dan tetap memerlukan mode pemilik; template bersama tidak direset pengunjung.
- Fallback standalone Mongo dilarang.
- Pembayaran kasbon wajib idempotencyKey.
- Stock sale memakai conditional `$inc` dengan filter `stock >= qty`.
- Void mengklaim transaksi atomik dan mengembalikan HPP restock sebelumnya.
- Restock/pembayaran menggunakan integer Rupiah dan qty 2 desimal.
- Validasi tanggal kalender dan zona Jakarta ditambahkan.

Masih BELUM DIUJI: matriks IDOR exhaustif pada semua route API, MongoDB standalone nyata, dan mic fisik. Uji dua tenant untuk resource utama dan 20 request paralel sudah ada.

## Bagian D — Fitur bernilai
Ditambahkan: tutup hari, uang cepat kasbon/tunai, antrean offline pembayaran, dan tawaran simpan koreksi nama sebagai alias. PWA kini memiliki manifest standalone, ikon 192/512/maskable, serta shell offline publik; transaksi pribadi tidak disimpan dalam cache.

## Bagian E — Rombak UI/UX
Landing disesuaikan menjadi hero tiga baris plus struk, strip langkah, dan aksi utama.
Navigasi bawah Jual, Kasbon, Stok, Laporan ditambahkan.
Modal memakai dialog/escape; grid item responsif; uang cepat ditambahkan.
Screenshot V3 disimpan pada docs/audit.

## Bagian F — Verifikasi
- 22 test lulus.
- Corpus 100/100 lulus.
- 6 Playwright mobile lulus.
- Lighthouse landing production terbaru: Performance 99, Accessibility 100, Best Practices 100; hasil hanya mewakili landing page.
- Build/lint/type/audit lulus.

## Bagian G — Putaran independen
Diproses melalui review keamanan, data, dan UX. P0/P1 utama ditangani; pengujian manusia tetap terbuka.

## Deep audit follow-up

Perubahan dan bukti terbaru pada branch ini:

- Saldo kasbon untuk customer lama yang belum mempunyai `debtBalance` diinisialisasi dari ledger dalam transaksi MongoDB. Pembayaran mengurangi saldo dengan filter atomik `debtBalance >= nominal`; koreksi kasbon tidak mengurangi saldo di bawah nol.
- Replay kunci idempotensi transaksi, pembayaran, dan tutup-hari mengembalikan hasil tersimpan; penggunaan ulang kunci pembayaran dengan isi berbeda ditolak.
- Tutup-hari membaca transaksi dan ledger dalam satu snapshot transaksi. Penerimaan awal DP tetap dihitung walaupun transaksi kemudian voided; utang baru dari transaksi voided dan entri koreksi void tidak dihitung sebagai pembayaran kas.
- Hasil parser kasir tidak mengirimkan HPP/stok ke pengguna non-owner. Peringatan barang katalog yang keliru pada penjualan multi-barang diperbaiki.
- Semua endpoint yang sudah membatasi request kini memakai bucket MongoDB atomik dengan indeks unik dan TTL, sehingga kuota berlaku lintas proses; identifier disimpan sebagai SHA-256 dan respons 429 memberi `Retry-After`.
- Pemilik baru dapat menetapkan PIN pertama hanya untuk toko miliknya; update bersyarat mencegah dua request setup saling menimpa dan sesi owner aktif setelah PIN berhasil disimpan.
- CSP production tidak lagi mengizinkan `unsafe-eval`, memblokir object embedding, dan tetap mengirim header `nosniff`, frame denial, serta referrer policy.
- Playwright menambahkan uji 20 request HTTP paralel untuk sale, restock, dan pembayaran dengan idempotency key yang sama, serta dua pembayaran berbeda yang bersaing atas saldo terbatas.

### Verifikasi terbaru

| Perintah / pemeriksaan | Hasil |
|---|---|
| `npm test` | TERBUKTI — 38/38 unit dan integrasi lulus, termasuk quota rate-limit atomik di MongoDB in-memory |
| `npx tsc --noEmit` | TERBUKTI — lulus |
| `npm run lint` | TERBUKTI — lulus |
| `npm run build` | TERBUKTI — build produksi lulus |
| `npm audit` | TERBUKTI — 0 vulnerability |
| `npm run evaluate:parser` | TERBUKTI — corpus utama 100/100; blind 24/30 |
| `npm run e2e:production` + `npm run e2e` | TERBUKTI — 27/27 browser test lulus terhadap build produksi dan MongoDB in-memory. Mencakup ikon/manifest/cache PWA, header CSP production, 18 metode pada seluruh kelompok API terlindungi yang menolak JWT bertanda tangan invalid dengan HTTP 401, setup PIN pemilik baru, isolasi dua tenant pada profil toko, katalog, pelanggan, ledger/pembayaran, tutup hari, parser, transaksi/void, dan laporan; tanpa pelanggaran axe pada 8 rute utama, form daftar, laporan pemilik dan dialog PIN; pagination katalog/kasbon, pencarian alias, penyembunyian HPP Mode Kasir, sinkronisasi pembayaran offline dan alasan gagal, transaksi jual yang antre saat offline dan mengurangi stok sekali saat koneksi pulih, retensi draft saat simulasi quota storage penuh, 8 rute pada 320/360/390/640/768/1280/1920 px tanpa overflow horizontal, lock lintas-tab, uji paralel sale/restock/payment, lockout login/PIN dan `Retry-After`, fokus keyboard dialog, Escape, pemulihan fokus, dan reduced motion. |
| `npx lighthouse http://localhost:3003 --chrome-flags='--headless' --form-factor=mobile --only-categories=performance,accessibility,best-practices` | TERBUKTI — final PWA build, landing production: Performance 99, Accessibility 100, Best Practices 100; memenuhi ambang lomba, tetapi skor ini hanya mengukur landing dan tidak mewakili semua rute/perangkat. |
| `git diff --check` | TERBUKTI — tidak ada whitespace error |

### Koreksi arus kas, void, dan laporan

- Akar masalah performa daftar kasbon: endpoint lama memuat semua pelanggan, lalu menjalankan dua query ledger per pelanggan tanpa batas riwayat. Sekarang daftar memakai pagination (25 default, maksimum 100), pencarian nama/filter status, agregasi saldo di database, dan hanya 5 mutasi terbaru per pelanggan; API detail ledger juga paginated.
- Regresi E2E membuktikan pagination, saldo, filter, halaman kedua pada UI, dan riwayat ledger; benchmark in-memory 500 pelanggan/20.000 mutasi ledger mengukur fetch 25 pelanggan dalam 399 ms secara terisolasi dan 685–746 ms saat test suite paralel. Ini bukan benchmark Atlas/produksi.
- Katalog kini mengambil 25 barang per halaman (maksimum API 100), mendukung pencarian nama/alias dengan jeda 250 ms dan filter di database; ringkasan total barang, stok menipis, dan nilai modal dihitung di MongoDB, bukan dari halaman yang sedang tampil.
- Laporan harian tidak lagi memuat semua dokumen produk ke Node.js: MongoDB menghitung jumlah produk/stok menipis dan memilih barang stok menipis, sementara nama barang lambat diambil maksimal tiga.
- Uji viewport produksi menemukan dan memperbaiki overflow di headline landing mobile, input kasir berlebar intrinsik, kontrol pagination kasbon, dan navigasi desktop yang muncul terlalu awal pada 768 px. Matriks 8 rute × 7 lebar (320, 360, 390, 640, 768, 1280, 1920 px) kini lulus tanpa overflow; 640 px adalah proxy reflow, bukan verifikasi browser zoom 200%.
- Bentuk lama `GET /api/products` tanpa parameter tetap tersedia untuk pemanggil VoiceCashier, sementara katalog memakai endpoint paginated. Dalam Mode Kasir API tidak mengirim HPP/nilai modal dan UI hanya menampilkan data baca.
- Fixture MongoDB in-memory berisi 1.000 produk membuktikan hasil 25 per halaman, 40 halaman, 100 stok menipis, ringkasan modal Rp450.000, filter stok, serta pencarian alias. Helper memerlukan 10–25 ms dalam beberapa run test; ini bukan benchmark Atlas atau pengukuran HTTP end-to-end.
- Laporan 20.000 transaksi kini menggunakan agregasi MongoDB; helper metrik memerlukan 255–519 ms pada test in-memory (variasi dipengaruhi beban suite paralel), lalu endpoint hanya mengambil maksimal 10 transaksi terbaru untuk rincian.
- Tutup hari membedakan uang masuk, utang baru, utang dibayar, dan kulakan keluar; pembatalan sale/restock dicatat sebagai arus balik.
- Void kulakan menolak pengurangan stok yang akan membuat stok negatif. HPP lama tidak menimpa biaya yang ditetapkan transaksi kulakan yang lebih baru.
- Void sale-credit ditolak jika pelanggan sudah memiliki cicilan yang belum dapat dialokasikan ke transaksi asal. Ini mencegah saldo pelanggan dan transaksi menjadi tidak konsisten.
- Laporan harian tidak menghitung transaksi void sebagai penjualan/utang baru; koreksi void tidak dianggap sebagai uang cicilan. Saldo historis diringkas oleh agregasi DB yang mengecualikan utang transaksi void.
- Laporan memakai tanggal Asia/Jakarta untuk bucket tren dan membulatkan nilai per baris sesuai Rupiah integer.
- Tanggal kalender tidak valid pada endpoint laporan harian dan tutup hari ditolak dengan HTTP 400 (diverifikasi E2E).
- Kunci Mode Kasir disinkronkan lintas-tab melalui `BroadcastChannel`; tab lain menutup laporan pemilik dan memuat ulang setelah mode dikunci/dibuka. Browser tanpa dukungan channel menampilkan peringatan untuk menutup tab KaKap lain.
- Dialog PIN pemilik mengembalikan fokus ke pemicu, fokus awal ke kolom PIN, menjebak Tab/Shift+Tab di dialog, dan menutup lewat Escape; E2E keyboard dan axe untuk dialog lulus.
- Grafik laporan dan indikator target kasir meniadakan transisi CSS saat `prefers-reduced-motion: reduce`; E2E memeriksa computed style dan lulus.
- PWA install metadata dan ketiga ikon PNG diverifikasi dimensi sebenarnya; service worker menyimpan landing publik, manifest, dan ikon untuk offline shell. Pengujian belum memasang aplikasi pada perangkat Android nyata.

### Belum terbukti / batas yang tersisa

- Blind set tidak diubah untuk mengejar skornya; 6/30 hasil masih salah dan perlu keputusan produk/validasi manusia.
- Login, PIN, demo, pendaftaran, dan parser memakai limiter berbagi MongoDB. Batas: 15 login/email per 15 menit + 300 global/menit; 12 PIN/toko per 15 menit; 30 demo/menit; 10 pendaftaran/email per menit + 100 global/jam; 40 parse/toko per menit. Tidak ada throttling berbasis IP karena header proxy tidak dipercaya; bucket fixed-window menghitung permintaan sukses maupun gagal.
- E2E dua tenant membuktikan ID resource toko A tidak dapat dibaca/diubah/dihapus atau dipakai membayar/membatalkan dari toko B pada alur utama; saldo dan stok tenant A tetap. Belum merupakan matriks test seluruh route API.
- Cakupan silang tenant tambahan menguji pembuatan produk/pelanggan dengan `shopId` toko lawan (hasil harus tetap tersimpan pada toko pemanggil), verifikasi PIN dengan ID toko lawan, profil toko, tutup-hari tanpa arus kas toko A, dan parser yang tidak mengembalikan ID produk lawan; data toko A diverifikasi tidak berubah. Route publik auth/storefront dan beberapa operasi setup tetap memerlukan review terpisah; ini belum merupakan pembuktian formal semua kemungkinan IDOR.
- JWT dengan signature palsu kini diuji terhadap 18 metode pada endpoint terlindungi (baca/tulis katalog, pelanggan, ledger, transaksi/void, pembayaran, laporan/tutup hari, profil toko, PIN, mode pemilik, parser, dan sesi); semuanya memberi HTTP 401. Endpoint publik auth/storefront dan reset demo memiliki kebijakan akses terpisah; reset hanya bekerja untuk sesi demo terisolasi yang sudah lolos mode pemilik.
- Belum diuji terhadap MongoDB non-lokal, migrasi/index pada data lama nyata, matriks IDOR seluruh route API, gangguan jaringan nyata, atau kondisi storage penuh pada perangkat fisik; quota localStorage disimulasikan di browser.
- Arus balik void memakai nominal pembayaran yang tercatat; aplikasi tidak dapat membuktikan uang benar-benar dikembalikan secara fisik. Data restock lama tanpa `paidAmount` diperkirakan dari total dan ditandai perlu rekonsiliasi.
- Untuk penjualan kasbon dengan cicilan sebelumnya, alokasi pembayaran ke transaksi tertentu belum tersedia; void otomatis ditolak dan koreksi perlu rekonsiliasi manual.
- Axe kini tidak menemukan pelanggaran pada delapan rute utama, form daftar, laporan pemilik, dan dialog PIN. Keyboard manual penuh, zoom browser 200% nyata, serta audit visual penuh tetap belum diuji; respons pada lebar 640 px hanya proxy reflow. Reduced motion sudah diuji otomatis pada elemen yang bertransisi.
- Benchmark HTTP end-to-end/Atlas untuk 1.000 produk dan 20.000 transaksi, Lighthouse rute selain landing, perangkat mic di ruang bising, serta uji lima pemilik warung belum dijalankan. Benchmark katalog dan laporan di atas memakai helper langsung pada MongoDB in-memory, bukan Atlas/produksi. Uji ledger 500 pelanggan/20.000 mutasi hanya mencakup endpoint kasbon pada MongoDB in-memory.
- Offline mode saat ini membuktikan landing/shell publik dan antrean pembayaran yang ada; transaksi jual/kulakan penuh ketika jaringan mati belum dibuktikan end-to-end.
- Kegagalan sinkronisasi antrean offline menampilkan alasan server/jaringan dan mempertahankan item untuk dicoba ulang. Item yang ditolak validasi 400/422 dapat dibuka sebagai draf, diperbaiki, lalu disimpan ulang dengan kunci idempotensi yang sama; error lain tetap dapat dicoba ulang atau dihapus setelah konfirmasi.
- Data antrean offline kini divalidasi saat dibaca, ditambah, dan sebelum sinkronisasi; JSON rusak, struktur invalid, dan record toko lain ditolak tanpa menimpa data mentah. Kasir menampilkan peringatan dan mempertahankan draf. Unit dan E2E membuktikan antrean rusak tidak tertimpa saat penyimpanan transaksi offline gagal.
- Hasil flush antrean kini digabungkan dengan antrean terbaru di localStorage, bukan menimpa snapshot lama; tes konkurensi menambahkan transaksi dan pembayaran saat fetch tertunda lalu membuktikan keduanya tetap antre.
- E2E memutus respons browser setelah server berhasil commit penjualan, lalu mengulanginya melalui antrean offline; kunci idempotensi tetap sama dan stok berkurang tepat satu kali.
- E2E juga memutus respons pembayaran kasbon setelah server commit, lalu mengulang melalui antrean offline dengan kunci idempotensi yang sama; saldo pelanggan hanya berkurang sekali.
- Audit demo publik menemukan seluruh pengunjung memakai satu shopId dan PIN demo tetap; satu pengunjung dapat mengubah data yang dilihat pengunjung lain. Login demo kini membuat tenant privat dengan salinan katalog, pelanggan, riwayat, dan ledger yang ID relasinya dipetakan ulang; token demo lama tanpa claim instance ditolak. Uji dua browser membuktikan penjualan sesi pertama tidak mengubah stok sesi kedua.
- Login email/password untuk akun fixture demo ditolak dengan instruksi memakai tombol demo, agar jalur login biasa tidak menerbitkan token ke tenant template bersama.
- Reset demo membuat tenant pengganti dari template, menghapus tenant lama sesi pemanggil saja, dan mempertahankan otorisasi pemilik untuk alur reset. Uji browser membuktikan stok kembali ke nilai template, shopId sesi berubah, dan sesi demo kedua tetap terpisah.
- Tenant demo yang berumur lebih dari 8 hari dibersihkan beserta data toko ketika login demo berikutnya berjalan; jumlah tenant aktif dibatasi 100 dan endpoint demo dibatasi 30 permintaan per menit. Pembersihan bukan TTL mandiri: tanpa login demo baru, tenant kedaluwarsa tetap tersimpan sampai login berikutnya.
- Endpoint `GET /api/health` memeriksa koneksi MongoDB dengan ping dan hanya mengembalikan status generik `ok`/`unavailable`; tes E2E memastikan respons siap tidak membocorkan konfigurasi.
- Uji stok 80 langkah menemukan penolakan qty valid `0,58`: pemeriksaan presisi membandingkan `qty * 100` persis sehingga representasi floating-point tertentu gagal. Validator kini memakai toleransi floating-point terbatas pada skala sen; unit menguji pecahan valid/ekstra dan E2E acak memeriksa saldo stok setelah sale, restock, serta void di setiap langkah.
- Uji merah pada API produk menemukan `POST` dan `PATCH` menerima harga/HPP pecahan (contoh Rp500,5) dan menyimpannya. Skema create/update kini mensyaratkan Rupiah integer; E2E membuktikan harga dan HPP pecahan ditolak tanpa mengubah nilai produk integer yang sudah tersimpan.
- Gemini hidup tidak diuji agar tidak memakai layanan berbayar atau mengirim data uji keluar. Tes unit dengan `fetch` stub membuktikan system prompt tetap statis dan transkrip/nama produk/nama pelanggan dikirim sebagai JSON pada pesan user; input instruksi berbahaya tidak muncul pada system prompt.

### Regresi antrean offline dan respons katalog

- Tombol manual "Sinkronkan" kini mengirim antrean transaksi dan antrean pembayaran. Playwright membuat utang pada MongoDB in-memory, menaruh pembayaran di antrean toko yang benar, menekan tombol, lalu membuktikan antrean menghilang dan saldo piutang turun dari Rp1.500 menjadi Rp1.400.
- Uji jual offline menemukan parser aturan menggandakan qty Nasi Goreng jika fallback barang itu dijalankan sebelum kecocokan katalog, bergantung urutan katalog alfabetis. Reproduksi merah membuktikan 1 unit menjadi 2; fallback dan barang tak dikenal kini dijalankan setelah pencarian seluruh katalog. Unit dan E2E membuktikan qty satu mengurangi stok tepat satu kali setelah reconnect.
- Uji viewport penuh menemukan kartu katalog melebar pada 640 px dan 768 px: grid dua kolom terlalu sempit untuk baris kontrol stok. Tata letak satu baris kini baru diterapkan mulai breakpoint 1024 px; pengujian ulang seluruh rute dan lebar 320–1920 px lulus.
- Antrean offline menyimpan pesan penolakan server atau masalah jaringan pada masing-masing item. UI menampilkan alasan, menyediakan coba ulang, dan mensyaratkan konfirmasi sebelum menghapus item; E2E membuktikan pembatalan konfirmasi mempertahankan antrean dan persetujuan menghapusnya.
- Jika antrean tidak dapat ditulis karena `QuotaExceededError`, kasir menyatakan transaksi belum tersimpan dan mempertahankan draft agar dapat dicoba lagi; browser E2E mensimulasikan quota yang penuh.
- Verifikasi terbaru: `npm test -- --test-concurrency=1` 45/45, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm audit` (0 kerentanan), `npm run evaluate:parser` (100/100 corpus; blind 24/30), dan `npm run e2e` 34/34 lulus. E2E memakai build produksi dan MongoDB replica set in-memory yang baru untuk tiap run agar rate-limit state tidak terbawa; mencakup endpoint readiness, isolasi tenant demo, reset sesi demo, 80 mutasi stok acak, dan retry pembayaran kasbon setelah respons commit hilang.

### Batas ukuran body API

- Semua 13 pembacaan JSON pada route API kini menggunakan `readJsonBody`; pemindaian `app/api` tidak menemukan pemanggilan `req.json()` tersisa.
- Helper membatasi byte aktual yang dibaca (default 64 KiB), menolak `Content-Length` invalid/terlalu besar dan JSON malformed, serta memberi HTTP 413 saat payload melewati batas dan 400 untuk body invalid. Route parser, PIN, mode pemilik, koreksi, dan tutup-hari memakai batas lebih kecil sesuai bentuk input.
- Helper juga menolak struktur JSON dengan nesting lebih dari 64 tingkat agar payload kecil tetapi sangat dalam tidak memicu stack overflow pada sanitasi rekursif.
- Unit membuktikan payload valid, payload stream oversized tanpa mengandalkan header, `Content-Length` oversized, JSON malformed, dan JSON terlalu dalam. E2E production membuktikan `POST /api/transactions` menolak body 70 KiB dengan HTTP 413.
- Verifikasi untuk perubahan ini: `npm test -- --test-concurrency=1` 50/50; `npx tsc --noEmit`; `npm run lint`; `npm run build`; `npm run e2e` 35/35 pada build production dan MongoDB replica set in-memory. E2E final dijalankan setelah health check server menyatakan siap.

### Parser: jumlah pecahan dan metrik ekstraksi

- Uji merah pada ucapan kulakan menemukan normalisasi `dua setengah kilo` menghasilkan qty 2, bukan 2,5; `seperempat` dan `tiga perempat` juga tidak menjadi jumlah numerik. Normalizer kini menangani 0,25/0,75, parser mempertahankan decimal quantity saat membaca angka sebelum/sesudah nama produk, dan deteksi restock menerima ukuran pecahan.
- Kasus regresi menguji qty 2,5 / 0,25 / 0,75 serta nominal kulakan; perubahan ini tidak mengubah hasil intent corpus utama.
- `npm run evaluate:parser`: set utama 100/100 intent (100%); 20 contoh berlabel entitas memperoleh 20/20 kecocokan produk, qty, nominal, dan pelanggan. Angka entitas adalah set pengembangan kecil, bukan hasil validasi independen atau klaim akurasi produksi.

### Parser: slang nominal bukan jumlah barang

- Uji merah pada fixture berlabel menemukan akar bug: normalizer mengubah `goceng` menjadi `5000`, lalu parser fallback menafsirkannya sebagai qty produk. Contoh `jual nasi goreng goceng` menghasilkan qty 5.000 sebelum perbaikan.
- Normalizer kini mengekspos ekstraksi nilai slang nominal yang dipakai bersama parser. Jalur produksi fallback meneruskan transkrip mentah; nilai yang bersumber dari slang (`cepek`, `gopek`, `goceng`, `ceban`, `gocap`, `seceng`) tidak dipakai sebagai qty, sementara angka qty eksplisit tetap dipertahankan.
- Empat kasus regresi (`jual nasi goreng goceng`, `gocap nasi goreng`, `jual gorengan cepek`, serta qty eksplisit setelah slang pada `goceng nasi goreng 2`) ditambahkan ke set pengembangan entitas. Set blind tidak diubah atau dipakai menyetel aturan.
- Verifikasi perubahan ini: `npm test -- --test-concurrency=1` 54/54; `npx tsc --noEmit`; `npm run lint`; `npm run build`; `npm run evaluate:parser` — corpus intent 100/100, entitas 24/24, blind 24/30 (enam mismatch tetap terbuka); `npm run e2e` 36/36 pada build production dan MongoDB replica set in-memory. `git diff --check` lulus.
- Catatan: runner production mengeluarkan peringatan deprecasi Mongoose `new` pada `findOneAndUpdate`; tidak terkait perubahan parser dan belum ditangani. Server audit sementara dihentikan setelah browser suite selesai.

### Ekspor CSV laporan

- Audit menemukan CSV sebelumnya hanya dibangun dari `recentTransactions` yang dibatasi 10 baris, sehingga transaksi harian lain tidak ikut terunduh. Selain itu, pembungkus tanda kutip saja tidak mencegah spreadsheet mengeksekusi teks nama barang/pelanggan sebagai formula.
- Ekspor kini memakai endpoint pemilik terpisah yang memvalidasi tanggal Asia/Jakarta, membatasi kueri ke toko sesi, dan menulis seluruh transaksi tanggal tersebut melalui cursor streaming. CSV menyertakan status dan alasan void, memakai cache `no-store`, serta escape formula dari teks tidak tepercaya. UI menunjukkan state menyiapkan/berhasil/gagal dan hanya menampilkan tombol pada Mode Pemilik.
- Uji E2E membuat 11 transaksi ketika endpoint laporan biasa tetap mengembalikan 10 transaksi terbaru; ekspor mencakup kesebelasnya, menetralkan formula nama produk, menolak tanggal invalid, mengembalikan 403 saat Mode Pemilik terkunci, mengisolasi tenant, dan berhasil memicu unduhan browser.
- Verifikasi setelah perubahan: `npm test -- --test-concurrency=1` 56/56; `npx tsc --noEmit`; `npm run lint`; `npm run build`; `npm run e2e` 37/37 pada build production dan MongoDB replica set in-memory; `npm audit` 0 vulnerability. Corpus parser intent 100/100, entitas 24/24; blind 24/30 dan tetap tidak diubah.

### Dokumen kesiapan lomba

- `docs/jury-qa.md` memuat 25 pertanyaan dengan jawaban yang membatasi klaim sesuai bukti, termasuk bahwa CSV harian bukan backup penuh dan aturan bantuan AI panitia belum diverifikasi.
- `docs/manual-checklist.md` memuat validasi CSV formula-safety serta tabel kosong untuk lima pemilik warung dengan tugas, waktu, kesalahan/bantuan, dan komentar; tidak ada hasil manusia yang direka.
- `docs/design-system.md` kini memakai token warna, target sentuh, dan spacing yang diminta. Rasio kontras dihitung; pasangan amber text `#92400E` pada amber fill `#F59E0B` hanya 3.30:1 dan dinyatakan tidak boleh dipakai untuk teks normal. Audit kontras semua state komponen pada perangkat nyata masih terbuka.
- CTA landing, tombol Proses, dan aksi Simpan kasir kini minimum 56 px; E2E mengukur tinggi CTA, tombol Proses, Simpan, serta mikrofon (minimal 80 px bila Web Speech tersedia) dan lulus pada Chromium mobile.

### Lighthouse mobile seluruh rute utama

- Audit Lighthouse awal pada `/kasbon` mendapat Accessibility 96 karena tombol WhatsApp memakai teks putih pada emerald-600 (kontras 3.65:1). Tombol WhatsApp kasbon, etalase, dan struk kini menggunakan teal aksi yang memenuhi kontras; revisi production memperoleh Accessibility 100 pada seluruh rute berikut.
- Skor Lighthouse Performance / Accessibility / Best Practices: `/` 99/100/100; `/login` 100/100/100; `/kasir` 94/100/100; `/kasbon` 99/100/100; `/katalog` 100/100/100; `/laporan` 99/100/100; `/pengaturan` 100/100/100; `/toko/warung-bu-sari` 99/100/100.
- Pengukuran memakai build production, Chromium mobile emulasi, sesi demo pemilik terisolasi untuk halaman privat, dan MongoDB replica set in-memory. Ini bukan uji perangkat Android nyata atau uji zoom browser 200%.
- Blind set tetap 24/30 intent. Aturannya tidak dituning menggunakan blind set; set blind saat ini hanya memiliki label intent, sehingga metrik produk/qty/nominal/pelanggan belum tersedia untuk data blind. Enam mismatch tetap dicatat sebagai risiko.
- Verifikasi terbaru setelah perubahan parser: `npm test -- --test-concurrency=1` 52/52; `npx tsc --noEmit`; `npm run lint`; `npm run build`; `npm run evaluate:parser`; `npm run e2e` 35/35 pada build production dan MongoDB replica set in-memory.

### Perbaikan transaksi offline yang ditolak

- Respons sinkronisasi menyimpan HTTP status bersama alasan kegagalan. Untuk penolakan validasi HTTP 400/422, kasir kini dapat membuka data antrean sebagai draf, mengedit detail di kartu konfirmasi, lalu menyimpan ulang. Status lain tetap ditangani dengan sinkronisasi ulang atau pembuangan eksplisit.
- Perubahan memakai idempotency key dan timestamp antrean yang sama, mempertahankan item lokal sampai server berhasil menerima koreksi, lalu menghapus salinan antrean. Jika item berubah di tab lain, update ditolak agar perubahan terbaru tidak tertimpa.
- Uji E2E production memasukkan transaksi invalid (nama barang kosong), memeriksa alasan Bahasa Indonesia, memperbaiki nama menjadi barang katalog, dan membuktikan server menerima transaksi serta antrean hilang setelah sukses. Unit menguji koreksi transaksi dan pembayaran.
- Verifikasi terbaru untuk semua perubahan berjalan: `npm test -- --test-concurrency=1` 54/54; `npx tsc --noEmit`; `npm run lint`; `npm run build`; `npm run evaluate:parser` (100/100 intent; entity development set 20/20 per bidang; blind 24/30); `npm run e2e` 36/36 pada build production dan MongoDB replica set in-memory.

### Clean clone dan pembaruan akhir

- Dari clone bersih: `npm ci` berhasil; 56/56 unit/integrasi, TypeScript, lint, build produksi, serta 37/37 E2E production lulus. Pengujian finansial tetap memakai MongoDB replica set in-memory, bukan database pengguna/Atlas.
- Clean install mencatat peer-dependency warning karena beberapa plugin ESLint transitive belum mencantumkan ESLint 10 pada peer range; dokumentasi Next.js lokal menyebut `eslint-config-next@16.4+` mendukung ESLint 10. Lint dan build pada versi terpasang berhasil.
- E2E production yang sama dijalankan kembali setelah mengganti opsi Mongoose `new: true/false` dengan `returnDocument: "after"/"before"` pada API. 37/37 lulus dan tidak ada lagi opsi legacy tersebut pada route API.
- Verifikasi pada worktree setelah perubahan Mongoose: `npm test -- --test-concurrency=1` 56/56, `npx tsc --noEmit`, `npm run lint`, `npm run build`, dan `npm run e2e` 37/37 lulus.

### Panduan penjelasan proyek

- Dibuat `docs/PROJECT-EXPLANATION.md` sebagai penjelasan copy-paste untuk produk, peta source, model data, alur uang/kasbon/stok, suara, tenant, offline, endpoint, design system, setup, hasil test, batas audit, dan `tsconfig.json`; README menautkannya.
- Diagram UML diperbaiki agar menyebut ekspor CSV harian (bukan PDF) dan commit/rollback transaksi (bukan fallback MongoDB standalone).
- Pembacaan source mencatat tiga area yang perlu keputusan dan test terarah sebelum klaim lebih jauh: parser memuat seluruh katalog/pelanggan untuk pencocokan lokal; penggunaan ulang idempotency key transaksi tidak membandingkan payload baru dengan yang tersimpan; dan belum terlihat batas agregat total transaksi.
- `docs/demo-script.md` dilengkapi menjadi runbook rehearsal aman, naskah 3 menit dan walkthrough 8–12 menit, langkah kasir/kasbon/cicilan/kulakan/katalog/etalase/laporan/CSV/cetak/tutup hari, alur void/offline opsional, cabang kegagalan, reset demo, checklist operator, dan klaim yang aman; README menautkannya.

### Hardening integritas transaksi — 2026-12-15

- Branch kerja: `audit/transaction-integrity-v5`, berbasis commit `81856ff`.
- Reproduksi merah membuktikan dua masalah sebelum perbaikan: key idempotensi yang sama dengan payload transaksi berbeda diterima sebagai replay (HTTP 200), dan kulakan agregat Rp150.000.000 berhasil tersimpan.
- API transaksi kini menyimpan SHA-256 fingerprint dari payload yang sudah divalidasi. Replay payload identik tetap idempoten; penggunaan key yang sama untuk payload berbeda ditolak dengan HTTP 409, termasuk pada race insert yang bertemu unique index.
- Total agregat transaksi dihitung dari harga katalog di server dan dibatasi maksimum Rp100.000.000. Validasi berlangsung di dalam transaksi MongoDB agar perubahan stok/produk ikut rollback; nilai juga wajib safe integer Rupiah.
- Dua regresi E2E baru membuktikan retry identik hanya mengurangi stok sekali, payload collision ditolak, dan produk hasil kulakan berlebih tidak tersisa. Kedua tes gagal sebelum perbaikan dan lulus sesudahnya.
- **Kompatibilitas legacy:** transaksi yang sudah ada sebelum field fingerprint diperkenalkan tidak dapat dibuktikan identik. Retry dengan key lama tersebut kini ditolak 409 secara konservatif; jangan lakukan migrasi atau backfill fingerprint berdasarkan tebakan. Operasional perlu memeriksa riwayat transaksi dan memakai key baru hanya setelah memastikan hasil lama. Belum ada migrasi database yang dijalankan.
- **Parser belum dipotong kandidatnya.** Route parser masih memuat seluruh nama produk/alias dan pelanggan tenant. Pembatasan kandidat tanpa retrieval relevansi dan uji akurasi typo/nama ambigu berisiko membuat parser melewatkan barang yang benar. Pengukuran saat ini yang tersedia hanya 1.000 produk untuk endpoint katalog (helper 12 ms), bukan benchmark endpoint parser atau Atlas; optimasi parser skala besar tetap BELUM TERBUKTI.

#### Verifikasi putaran ini

| Perintah / pemeriksaan | Hasil |
|---|---|
| Tes regresi sebelum perbaikan | TERBUKTI — kedua tes gagal sesuai bug: collision memperoleh 200, total kulakan Rp150 juta tersimpan |
| Tes regresi setelah perbaikan | TERBUKTI — 2/2 lulus |
| `npm test -- --test-concurrency=1` | TERBUKTI — 56/56 unit dan integrasi |
| `npx tsc --noEmit` | TERBUKTI — lulus |
| `npm run lint` | TERBUKTI — lulus |
| `npm run build` | TERBUKTI — build produksi Next.js 16.5.1 lulus |
| `npm run e2e` | TERBUKTI — 39/39 E2E lulus pada build produksi dan MongoDB replica set in-memory; termasuk regresi transaksi, akses lintas tenant, antrean offline, aksesibilitas axe, keamanan header, dan viewport |
| `npm run evaluate:parser` | TERBUKTI — intent 100/100; entitas pada set pengembangan 24/24 untuk produk, qty, nominal, pelanggan; blind 24/30 dengan 6 mismatch tetap terbuka |
| `npm audit` | TERBUKTI — 0 kerentanan |
| `git diff --check` | TERBUKTI — tidak ada whitespace error |

#### Batas pemeriksaan

- Tidak ada transaksi uji yang ditulis ke database pengguna; E2E memakai MongoDB replica set in-memory.
- Belum diuji pada MongoDB/Atlas non-lokal, data transaksi legacy nyata, atau proses deploy/migrasi indeks produksi.
- Hasil audit dependency hanya menyatakan `npm audit` pada lockfile saat pemeriksaan; bukan jaminan keamanan runtime.
- Temuan parser skala besar tetap terbuka dan tidak diklaim selesai; corpus parser tetap 100/100 intent dan blind set terakhir 24/30 sebagaimana tercatat di bagian sebelumnya.
