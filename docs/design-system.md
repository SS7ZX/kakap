# Sistem Desain Kara

## Prinsip

- Mobile-first untuk pemilik warung yang melayani sambil memegang satu HP.
- Informasi paling sering dipakai muncul paling tinggi.
- Copy singkat, konkret, dan dalam Bahasa Indonesia sehari-hari.
- Tidak menggunakan gradient dekoratif, glassmorphism, blob, atau emoji sebagai ikon.
- Tombol utama memakai warna yang sudah diuji kontras.

## Token Warna

| Token | Nilai | Penggunaan |
|---|---|---|
| Navy | `#0F2942` | Header, judul, latar utama |
| Navy terang | `#163554` | Kartu informasi gelap |
| Teal | `#0F766E` | Teks dan tombol utama |
| Teal muda | `#F0FDFA` | Latar aktif |
| Amber | `#F59E0B` | Peringatan dan status penting |
| Slate 50 | `#F8FAFC` | Latar aplikasi |
| Slate 600 | `#475569` | Teks sekunder |
| Emerald | `#047857` | Sukses |
| Rose | `#BE123C` | Error |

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

- Minimum 44 px.
- Tombol utama kasir disarankan minimum 56 px.
- Navigasi bawah minimum 54 px.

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
