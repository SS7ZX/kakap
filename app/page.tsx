"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  KeyRound,
  Mic,
  Package,
  QrCode,
  ShieldCheck,
  Users,
} from "lucide-react";

const voiceScenarios = {
  sale: {
    label: "Penjualan Tunai",
    transcript: "Jual dua nasi goreng dan satu es teh",
    items: [
      { name: "Nasi goreng x2", amount: 30000 },
      { name: "Es teh x1", amount: 5000 },
    ],
    impact: "Stok berkurang 2 porsi dan 1 gelas",
  },
  credit: {
    label: "Kasbon Bayar Sebagian",
    transcript: "Jual dua nasi goreng dan satu es teh, bayar dua puluh ribu sisanya Pak Budi utang",
    items: [
      { name: "Nasi goreng x2", amount: 30000 },
      { name: "Es teh x1", amount: 5000 },
    ],
    impact: "Dibayar Rp 20.000 dan kasbon Pak Budi Rp 15.000",
  },
  restock: {
    label: "Kulakan Stok",
    transcript: "Beli telur dua kilo enam puluh ribu",
    items: [{ name: "Telur ayam 2 kg", amount: 60000 }],
    impact: "Stok bertambah 2 kg dan modal dihitung Rp 30.000/kg",
  },
} as const;

export default function LandingPage() {
  const router = useRouter();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [scenario, setScenario] = useState<keyof typeof voiceScenarios>("sale");
  const activeScenario = voiceScenarios[scenario];

  const handleTryDemo = async () => {
    setLoadingDemo(true);
    try {
      const response = await fetch("/api/auth/demo", { method: "POST" });
      if (response.ok) router.push("/kasir");
    } finally {
      setLoadingDemo(false);
    }
  };

  const capabilities = [
    ["Suara Bahasa Warung dan Bayar Sebagian", "Kenali istilah goceng, bayar sebagian, jumlah, dan nama pelanggan", Mic],
    ["Buku Kasbon dan Pengingat Sopan WA", "Catat saldo, cicilan, mutasi, dan kirim pengingat sopan", Users],
    ["Katalog, Kulakan Suara dan Modal HPP", "Tambah stok dan harga modal agar untung mudah dipantau", Package],
    ["Etalase QR Publik Tanpa Potongan Komisi", "Pembeli memilih barang dan mengirim pesanan lewat WhatsApp", QrCode],
    ["Laporan Untung Kasar dan Rekap PDF", "Pantau tren, kesehatan usaha, dan cetak rekap 30 hari", BarChart3],
    ["Kunci Mode Kasir PIN dan Antrean Offline", "Lindungi pengaturan dan simpan transaksi saat jaringan putus", KeyRound],
  ] as const;

  const faqs = [
    ["Bagaimana jika internet mati?", "Transaksi dikonfirmasi lalu masuk antrean perangkat. Saat jaringan kembali, antrean dikirim dan tidak dicatat dua kali"],
    ["Apakah bisa dipakai saat warung berisik?", "Gunakan mikrofon dekat mulut atau kolom ketik. Semua hasil tetap muncul di kartu konfirmasi sebelum disimpan"],
    ["Apakah struk WhatsApp perlu aplikasi tambahan?", "Tidak. Kara membuat pesan siap kirim dan membuka WhatsApp di aplikasi atau browser Anda"],
    ["Bagaimana staff dikunci dari pengaturan?", "Aktifkan Mode Kasir dari header. Profil, HPP, laporan, dan pengaturan hanya dibuka kembali dengan PIN 4 digit"],
  ] as const;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F2942]">
      <header className="sticky top-0 z-40 bg-[#0F2942] text-white px-4 py-4 border-b border-slate-700 no-print">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#0D9488] flex items-center justify-center font-extrabold text-xl">K</span>
            <span><strong className="block text-xl leading-none">Kara</strong><span className="text-xs text-teal-100">Kasir Suara</span></span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/login" className="min-h-[48px] px-3 flex items-center rounded-xl border border-slate-500 text-sm font-bold">Masuk / Daftar</Link>
            <button type="button" onClick={handleTryDemo} disabled={loadingDemo} className="min-h-[48px] px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-sm font-bold">
              {loadingDemo ? "Menyiapkan" : "Coba Demo"}
            </button>
          </div>
        </div>
      </header>

      <section className="bg-[#0F2942] text-white px-4 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.08fr_.92fr] gap-10 items-center">
          <div className="space-y-6">
            <span className="inline-flex min-h-[36px] items-center px-3 rounded-full bg-[#F59E0B] text-[#0F2942] text-sm font-extrabold">Solusi Kasir Suara UMKM Mikro</span>
            <h1 className="text-4xl sm:text-5xl font-extrabold leading-[1.08]">Tangan Sibuk Melayani Pembeli? Cukup Bicara untuk Catat Penjualan dan Kasbon</h1>
            <p className="text-lg text-slate-200 max-w-xl">Bicara atau ketik satu kalimat untuk mencatat penjualan, stok, kulakan, dan kasbon. Pemilik tetap memeriksa hasil sebelum disimpan</p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button type="button" onClick={handleTryDemo} disabled={loadingDemo} className="min-h-[54px] px-6 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] font-bold flex items-center justify-center gap-2"><Mic className="w-5 h-5" />{loadingDemo ? "Membuka demo" : "Coba Demo Warung Bu Sari"}</button>
              <Link href="/login" className="min-h-[54px] px-6 rounded-xl border border-slate-400 text-white font-bold flex items-center justify-center gap-2">Daftarkan Warung <ArrowRight className="w-4 h-4" /></Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {["Bahasa Warung Sehari-hari", "Tetap Jalan Saat Offline", "Gratis Tanpa Potongan Komisi"].map((item) => (
                <span key={item} className="min-h-[48px] px-3 rounded-xl border border-slate-600 bg-[#163554] text-sm font-bold flex items-center"><CheckCircle2 className="w-4 h-4 mr-2 text-[#F59E0B]" />{item}</span>
              ))}
            </div>
          </div>

          <div className="bg-white text-[#0F2942] rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center gap-2"><Mic className="w-5 h-5 text-[#0D9488]" /><h2 className="font-extrabold text-lg">Simulasi Suara Langsung</h2></div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(Object.keys(voiceScenarios) as (keyof typeof voiceScenarios)[]).map((key) => (
                <button key={key} type="button" onClick={() => setScenario(key)} className={`min-h-[48px] px-3 rounded-xl text-xs font-bold ${scenario === key ? "bg-[#0D9488] text-white" : "border border-slate-300 bg-white"}`}>{voiceScenarios[key].label}</button>
              ))}
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm font-semibold">{activeScenario.transcript}</div>
            <div className="space-y-2 text-sm">
              {activeScenario.items.map((item) => (
                <div key={item.name} className="flex justify-between border-b border-slate-100 pb-2"><span>{item.name}</span><strong className="tabular-nums">Rp {item.amount.toLocaleString("id-ID")}</strong></div>
              ))}
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-950"><CheckCircle2 className="w-5 h-5 shrink-0 text-[#0D9488]" /><span className="font-bold">{activeScenario.impact}</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 py-12">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-center mb-7">Cara Kerja Kara</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {[["Langkah Pertama: Bicara atau Ketik", "Sebutkan barang, jumlah, pembayaran, dan pelanggan"], ["Langkah Kedua: Periksa Kartu Konfirmasi", "Edit barang, jumlah, harga, atau saldo kasbon"], ["Langkah Ketiga: Simpan dan Kirim Struk WA", "Perbarui stok dan kasbon lalu kirim struk digital"]].map(([title, text], index) => (
            <div key={title} className="bg-white rounded-2xl border border-slate-200 p-5">
              <span className="w-11 h-11 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center mb-4 font-extrabold">{index + 1}</span>
              <h3 className="font-extrabold mb-1">{title}</h3><p className="text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border-y border-slate-200 px-4 py-12">
        <div className="max-w-6xl mx-auto"><h2 className="text-2xl sm:text-3xl font-extrabold mb-7">Fitur Lengkap Operasional Warung</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {capabilities.map(([title, text, Icon]) => (
              <div key={title} className="bg-[#F8FAFC] border border-slate-200 rounded-2xl p-5"><span className="w-11 h-11 rounded-xl bg-[#0D9488] text-white flex items-center justify-center mb-4"><Icon className="w-5 h-5" /></span><h3 className="font-extrabold mb-2">{title}</h3><p className="text-sm text-slate-600">{text}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 py-12">
        <h2 className="text-2xl sm:text-3xl font-extrabold mb-6">Perbandingan Catatan Manual vs Kara</h2>
        <div className="overflow-x-auto bg-white border border-slate-200 rounded-2xl">
          <table className="w-full text-sm"><thead className="bg-[#0F2942] text-white"><tr><th className="p-4 text-left">Tugas Harian</th><th className="p-4 text-left">Buku Tulis Manual</th><th className="p-4 text-left">Kara (Kasir Suara)</th></tr></thead>
            <tbody className="divide-y divide-slate-200">{[
              ["Kecepatan catat transaksi", "Tulis satu per satu", "Bicara atau ketik satu kalimat"],
              ["Akurasi saldo kasbon pelanggan", "Berisiko salah hitung", "Debit dikurangi pembayaran otomatis"],
              ["Peringatan stok menipis", "Dicek saat ingat", "Peringatan dan perkiraan hari habis"],
              ["Pemesanan jarak jauh", "Pesan tanpa katalog", "Etalase QR dan keranjang WhatsApp"],
              ["Rekap arus kas 30 hari", "Hitung ulang manual", "Rekap siap cetak dan unduh"],
            ].map((row) => (<tr key={row[0]}><td className="p-4 font-bold">{row[0]}</td><td className="p-4 text-slate-600">{row[1]}</td><td className="p-4 font-semibold text-[#0D9488]">{row[2]}</td></tr>))}</tbody>
          </table>
        </div>
      </section>

      <section className="px-4 pb-12"><div className="max-w-6xl mx-auto bg-[#0F2942] text-white rounded-2xl p-6 sm:p-8"><div className="flex items-center gap-3 mb-5"><ShieldCheck className="w-7 h-7 text-[#F59E0B]" /><h2 className="text-2xl font-extrabold">Keamanan Data Usaha Anda</h2></div><div className="grid sm:grid-cols-2 gap-3">
        {[["Isolasi Data per Toko", "Setiap kueri dikunci pada shopId sesi terverifikasi"], ["Konfirmasi Wajib Pemilik", "Hasil AI tidak mengubah data sebelum disetujui"], ["Privasi Nomor Pelanggan", "Nomor WhatsApp tidak dikirim ke layanan AI"], ["Anti-Duplikasi Transaksi", "Idempotency key mencegah pencatatan ganda"]].map(([title, text]) => (
          <div key={title} className="bg-[#163554] border border-slate-600 rounded-xl p-4"><h3 className="font-extrabold mb-1">{title}</h3><p className="text-sm text-slate-200">{text}</p></div>
        ))}
      </div></div></section>

      <section className="bg-white border-t border-slate-200 px-4 py-12"><div className="max-w-4xl mx-auto"><h2 className="text-2xl sm:text-3xl font-extrabold mb-6">Pertanyaan Umum Pemilik Warung</h2><div className="space-y-3">{faqs.map(([question, answer]) => (<details key={question} className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4"><summary className="min-h-[48px] flex items-center font-extrabold cursor-pointer">{question}</summary><p className="text-sm text-slate-600">{answer}</p></details>))}</div></div></section>

      <section className="px-4 py-10"><div className="max-w-6xl mx-auto bg-[#0D9488] text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"><div><h2 className="text-xl font-extrabold">Siap mencatat warung cukup bicara</h2><p className="text-sm text-teal-50">Buka demo Warung Bu Sari atau daftarkan warung Anda</p></div><div className="flex gap-2"><button type="button" onClick={handleTryDemo} className="min-h-[48px] px-4 rounded-xl bg-[#0F2942] text-white font-bold">Coba Demo</button><Link href="/login" className="min-h-[48px] px-4 rounded-xl border border-white text-white font-bold flex items-center">Daftar Warung</Link></div></div></section>
      <footer className="bg-[#0F2942] text-white px-4 py-8"><div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5"><div><strong className="text-xl">Kara</strong>      <p className="text-sm text-slate-300">Kasir suara untuk warung dan UMKM mikro</p></div><div className="flex gap-2"><button type="button" onClick={handleTryDemo} className="min-h-[48px] px-4 rounded-xl bg-[#0D9488] font-bold">Coba Demo</button><Link href="/login" className="min-h-[48px] px-4 rounded-xl border border-slate-500 font-bold flex items-center">Daftar Warung</Link></div></div></footer>
    </div>
  );
}
