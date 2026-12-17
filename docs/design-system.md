# Sistem Desain KaKap

## Prinsip

- Mobile-first untuk pemilik warung yang melayani sambil memegang satu HP.
- Informasi paling sering dipakai muncul paling tinggi.
- Copy singkat, konkret, dan dalam Bahasa Indonesia sehari-hari.
- Tidak menggunakan gradient dekoratif, glassmorphism, blob, atau emoji sebagai ikon.
- Tombol utama memakai warna yang sudah diuji kontras.

## Token Warna

| Token | Nilai | Penggunaan |
|---|---|---|
| Navy | `#0F2942` | Judul dan teks utama |
| Teal aksi | `#0F766E` | Tombol dan aksi utama |
| Latar | `#F8FAFC` | Latar aplikasi |
| Permukaan | `#FFFFFF` | Form dan konten |
| Teks sekunder | `#475569` | Keterangan dan metadata |
| Amber isian | `#F59E0B` | Isian/peringatan |
| Amber teks | `#92400E` | Teks peringatan |
| Bahaya | `#B91C1C` | Error dan tindakan destruktif |
| Sukses | `#15803D` | Status berhasil |

### Kontras warna

Rasio berikut dihitung dengan rumus WCAG relative luminance. Teks normal memerlukan minimum 4.5:1; teks besar minimum 3:1.

| Pasangan teks / latar | Rasio | Status |
|---|---:|---|
| Putih / Navy `#0F2942` | 14.83:1 | Lulus |
| Putih / Teal aksi `#0F766E` | 5.47:1 | Lulus |
| Teks sekunder `#475569` / putih | 7.58:1 | Lulus |
| Navy `#0F2942` / latar `#F8FAFC` | 14.17:1 | Lulus |
| Amber teks `#92400E` / amber isian `#F59E0B` | 3.30:1 | Gagal untuk teks normal; jangan dipasangkan |
| Navy `#0F2942` / amber isian `#F59E0B` | 6.90:1 | Lulus |
| Amber teks `#92400E` / putih | 7.09:1 | Lulus |
| Bahaya `#B91C1C` / putih | 6.47:1 | Lulus |
| Sukses `#15803D` / putih | 5.02:1 | Lulus |

Pilih pasangan foreground/background yang lulus; nama token saja tidak menjamin kontras. Verifikasi tetap diperlukan pada setiap state komponen yang benar-benar dirender.

## Tipografi

- Heading: Bricolage Grotesque.
- Isi: Plus Jakarta Sans.
- Teks utama minimum 16 px pada layar HP.
- Judul bagian mobile 24 px.
- Angka uang menggunakan `tabular-nums`.

## Spacing

Skala: 4, 8, 12, 16, 24, 32, 48 px.

- Padding halaman mobile: 16 px.
- Jarak antar blok: 24 px.
- Jarak antar kartu: 12 px.

## Radius

- Kartu: 16 px.
- Tombol: 12 px.
- Badge/status: 999 px hanya untuk status singkat.

## Target Sentuh

- Target sentuh minimum 48 px.
- Tombol utama kasir minimum 56 px.
- Tombol mikrofon minimum 80 px.
- Navigasi bawah minimum 48 px.
- Spacing memakai kelipatan 4 px.

## Komponen

### Tombol utama

- Latar `#0F766E`.
- Teks putih.
- Tinggi minimum 48 px.
- Focus ring 3 px dengan warna amber atau teal.

### Badge

- Tidak menyerupai tombol.
- Ikon tidak lebih besar dari teks.
- Gunakan `shrink-0` pada ikon.

### Kartu

- Gunakan kartu hanya untuk satu unit tugas atau status.
- Hindari seluruh halaman menjadi kumpulan kartu seragam.

### Status transaksi

- Siap.
- Mendengarkan.
- Memproses.
- Periksa.
- Tersimpan.
- Gagal.

### Kondisi layar

Setiap layar utama menyediakan kondisi:

- Loading.
- Kosong.
- Error.
- Offline.
- Sukses.
