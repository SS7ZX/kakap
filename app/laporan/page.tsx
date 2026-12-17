"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Printer, Activity, Lightbulb } from "lucide-react";
import { OwnerPinGate, STAFF_LOCK_KEY } from "@/components/OwnerPinGate";
import { getJakartaDateKey } from "@/lib/date";

interface ReportPayload {
  ownerMode: boolean;
  shopMeta: {
    name: string;
    slug: string;
  };
  summary: {
    revenue: number;
    grossProfit: number;
    saleCount: number;
    newDebt: number;
    paidDebt: number;
    totalReceivable: number;
  };
  monthlyRecap: {
    revenue30Days: number;
    grossProfit30Days: number;
    txCount30Days: number;
    debtRecoveryPct: number;
    avgRecordSeconds: number;
    zeroEditAccuracyPct: number;
    voiceTxCount: number;
    typedTxCount: number;
  };
  businessHealth: {
    score: number;
    status: string;
    grossMarginPct: number;
    receivableRatioPct: number;
    bookkeepingDisciplinePct: number;
    advice: string[];
  };
  topProducts: { name: string; qty: number; revenue: number }[];
  trend7Days: { date: string; revenue: number; profit: number }[];
  recentTransactions: {
    _id: string;
    type: string;
    total: number;
    paidAmount: number;
    customerName?: string;
    rawTranscript: string;
    source: "voice" | "typed";
    createdAt: string;
    items: { name: string; qty: number; unitPrice: number }[];
  }[];
}

export default function LaporanPage() {
  const router = useRouter();
  const [session, setSession] = useState<{
    shopName: string;
    isDemo: boolean;
  } | null>(null);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(
    getJakartaDateKey(new Date())
  );
  const [staffLocked, setStaffLocked] = useState(false);
  const [openingCash, setOpeningCash] = useState("");
  const [closingCash, setClosingCash] = useState("");
  const [closeMessage, setCloseMessage] = useState<string | null>(null);
  const [correctingTransactionId, setCorrectingTransactionId] = useState<string | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");
  const [voidingTransactionId, setVoidingTransactionId] = useState<string | null>(null);
  const [correctionMessage, setCorrectionMessage] = useState<string | null>(null);
  const [showOwnerGate, setShowOwnerGate] = useState(false);
  const [csvMessage, setCsvMessage] = useState<string | null>(null);
  const [isDownloadingCsv, setIsDownloadingCsv] = useState(false);

  // State Simulasi Untung Bulanan
  const [extraDailySales, setExtraDailySales] = useState(3);
  const [avgProfitPerTx, setAvgProfitPerTx] = useState(8000);

  const loadReport = useCallback(async () => {
    const meRes = await fetch("/api/auth/me");
    if (!meRes.ok) {
      router.push("/login");
      return;
    }
    const meData = await meRes.json();
    setSession(meData.session);

    const res = await fetch(`/api/reports/daily?date=${selectedDate}`);
    if (res.ok) {
      setReport(await res.json());
      setReportError(null);
    } else {
      setReportError("Laporan belum dapat dimuat.");
    }
  }, [router, selectedDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    setStaffLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
    const sync = () => {
      setStaffLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
      setReport(null);
      void loadReport();
    };
    window.addEventListener("kara-lock-changed", sync);
    return () => window.removeEventListener("kara-lock-changed", sync);
  }, [loadReport]);

  if (!session) return null;
  if (reportError) {
    return (
      <AppShell shopName={session.shopName} isDemo={session.isDemo}>
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-semibold text-rose-800">
          {reportError}
          <button type="button" onClick={loadReport} className="mt-3 min-h-[48px] rounded-xl border border-rose-300 bg-white px-4">Coba lagi</button>
        </div>
      </AppShell>
    );
  }
  if (!report) {
    return (
      <AppShell shopName={session.shopName} isDemo={session.isDemo}>
        <div className="text-sm text-slate-500" aria-live="polite">Memuat laporan...</div>
      </AppShell>
    );
  }
  if (!report.ownerMode) {
    return (
      <AppShell shopName={session.shopName} isDemo={session.isDemo}>
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <h1 className="text-2xl font-extrabold text-[#071A33]">Laporan pemilik terkunci</h1>
            <p className="mt-2 text-sm text-slate-600">
              Mode pemilik diperlukan untuk melihat laporan lengkap.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 text-sm">
            <p>Omzet hari ini: <strong>Rp {report.summary.revenue.toLocaleString("id-ID")}</strong></p>
            <p>Kasbon baru: <strong>Rp {report.summary.newDebt.toLocaleString("id-ID")}</strong></p>
            <p>Kasbon terbayar: <strong>Rp {report.summary.paidDebt.toLocaleString("id-ID")}</strong></p>
          </div>
          <button
            type="button"
            onClick={() => setShowOwnerGate(true)}
            className="min-h-[48px] rounded-xl bg-[#1457D9] px-4 font-bold text-white"
          >
            Buka laporan lengkap
          </button>
          {showOwnerGate && (
            <OwnerPinGate
              forceOpen
              onUnlocked={() => {
                setShowOwnerGate(false);
                void loadReport();
              }}
            />
          )}
        </div>
      </AppShell>
    );
  }

  const maxRev = Math.max(...report.trend7Days.map((d) => d.revenue), 1);
  const projectedExtraMonthlyProfit = extraDailySales * avgProfitPerTx * 30;

  const handleCloseDay = async () => {
    setCloseMessage(null);
    const response = await fetch("/api/reports/close-day", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dateKey: selectedDate,
        openingCash: Number(openingCash || 0),
        closingCash: Number(closingCash || 0),
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setCloseMessage(data.error || "Gagal menutup hari.");
      return;
    }
    const cashOutMessage =
      typeof data.close.cashOut === "number"
        ? `uang keluar Rp ${data.close.cashOut.toLocaleString("id-ID")}`
        : "uang keluar belum tercatat pada tutup hari lama";
    setCloseMessage(
      `Tutup hari: uang masuk Rp ${data.close.cashIn.toLocaleString("id-ID")}, ${cashOutMessage}, utang baru Rp ${data.close.debtNew.toLocaleString("id-ID")}, selisih Rp ${data.close.difference.toLocaleString("id-ID")}.${data.close.cashFlowComplete === false ? " Rekap lama perlu rekonsiliasi manual." : ""}`
    );
  };

  const handleVoidTransaction = async (transactionId: string) => {
    setCorrectionMessage(null);
    setVoidingTransactionId(transactionId);
    try {
      const response = await fetch(`/api/transactions/${transactionId}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: correctionReason.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        setCorrectionMessage(data.error || "Koreksi gagal disimpan.");
        return;
      }
      setCorrectingTransactionId(null);
      setCorrectionReason("");
      setCorrectionMessage(
        `Koreksi tersimpan. Kas keluar Rp ${(data.cashOutReversal || 0).toLocaleString("id-ID")}, uang masuk kembali Rp ${(data.cashInReversal || 0).toLocaleString("id-ID")}.`
      );
      await loadReport();
    } catch {
      setCorrectionMessage("Koneksi terputus. Status koreksi belum dapat dipastikan; muat ulang laporan sebelum mencoba lagi.");
    } finally {
      setVoidingTransactionId(null);
    }
  };

  const downloadCsv = async () => {
    setCsvMessage(null);
    setIsDownloadingCsv(true);
    try {
      const response = await fetch(
        `/api/reports/daily/export?date=${encodeURIComponent(selectedDate)}`
      );
      if (!response.ok) {
        setCsvMessage(
          response.status === 403
            ? "Buka Mode Pemilik untuk mengunduh CSV."
            : "CSV belum dapat diunduh."
        );
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `kara-transaksi-${selectedDate}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setCsvMessage(`CSV transaksi tanggal ${selectedDate} berhasil diunduh.`);
    } catch {
      setCsvMessage("Koneksi terputus. CSV belum diunduh.");
    } finally {
      setIsDownloadingCsv(false);
    }
  };

  return (
    <AppShell shopName={session.shopName} isDemo={session.isDemo}>
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 no-print">
          <h2 className="font-extrabold text-[#071A33]">Tutup hari</h2>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-bold text-slate-600">Uang awal
              <input type="number" min={0} value={openingCash} onChange={(event) => setOpeningCash(event.target.value)} className="mt-1 w-full min-h-[48px] rounded-xl border border-slate-300 px-3" />
            </label>
            <label className="text-xs font-bold text-slate-600">Uang kas nyata
              <input type="number" min={0} value={closingCash} onChange={(event) => setClosingCash(event.target.value)} className="mt-1 w-full min-h-[48px] rounded-xl border border-slate-300 px-3" />
            </label>
          </div>
          <button type="button" onClick={handleCloseDay} disabled={!openingCash || !closingCash} className="min-h-[48px] w-full rounded-xl bg-[#1457D9] px-4 font-bold text-white disabled:opacity-50">
            Tutup hari ini
          </button>
          {closeMessage && <p role="status" className="text-sm font-semibold text-[#071A33]">{closeMessage}</p>}
        </div>
        <div className="print-only break-inside-avoid border border-slate-300 p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xl font-extrabold">{report.shopMeta.name}</p>
              <p>KaKap (Kasir Lengkap)</p>
            </div>
            <div className="text-right">
              <p className="font-bold">Rekap Arus Kas 30 Hari</p>
              <p>Periode sampai {new Date(selectedDate).toLocaleDateString("id-ID")}</p>
            </div>
          </div>
          <p className="mt-3 text-sm">
            Omzet: Rp {report.monthlyRecap.revenue30Days.toLocaleString("id-ID")} | Untung: Rp {staffLocked ? "-" : report.monthlyRecap.grossProfit30Days.toLocaleString("id-ID")}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-extrabold text-[#071A33]">
              Laporan & Rekap Usaha
            </h1>
            <p className="text-xs text-slate-500">
              {report.shopMeta.name} - Dicetak pada{" "}
              {new Date().toLocaleDateString("id-ID", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print min-h-[48px] px-4 rounded-xl bg-[#071A33] hover:bg-slate-800 text-white text-sm font-bold flex items-center gap-2"
          >
            <Printer className="w-4 h-4 text-[#F59E0B]" />
            <span>Cetak Rekap Arus Kas (PDF)</span>
          </button>
          <input
            aria-label="Tanggal laporan"
            type="date"
            value={selectedDate}
            onChange={(event) => setSelectedDate(event.target.value)}
            className="min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white"
          />
          {report.ownerMode && (
            <div className="no-print">
              <button
                type="button"
                onClick={downloadCsv}
                disabled={isDownloadingCsv}
                className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-[#071A33] text-sm font-bold disabled:opacity-60"
              >
                {isDownloadingCsv ? "Menyiapkan CSV..." : "Unduh CSV"}
              </button>
              <p role="status" className="mt-1 text-xs text-slate-600">
                {csvMessage || "Semua transaksi pada tanggal yang dipilih."}
              </p>
            </div>
          )}
        </div>

        {staffLocked && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-amber-950">Mode Kasir Aktif</h2>
              <p className="text-sm text-amber-900">Angka untung, margin, rekap kas, dan simulasi dikunci</p>
            </div>
            <OwnerPinGate triggerLabel="Buka Kunci Pemilik" />
          </div>
        )}

        {/* Ringkasan Harian */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500">Omzet Hari Ini</p>
            <p className="text-lg font-extrabold text-[#071A33]">
              Rp {report.summary.revenue.toLocaleString("id-ID")}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500">Untung Kasar Hari Ini</p>
            <p className="text-lg font-extrabold text-[#1457D9]">
              {staffLocked ? "Terkunci" : `Rp ${report.summary.grossProfit.toLocaleString("id-ID")}`}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500">Kasbon Baru</p>
            <p className="text-lg font-extrabold text-[#92400E]">
              Rp {report.summary.newDebt.toLocaleString("id-ID")}
            </p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500">Kasbon Terbayar</p>
            <p className="text-lg font-extrabold text-[#15803D]">
              Rp {report.summary.paidDebt.toLocaleString("id-ID")}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <h2 className="font-bold text-base text-[#071A33]">Ringkasan Efisiensi Pencatatan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="bg-slate-50 p-3 rounded-xl"><span className="block text-xs text-slate-500">Rata-rata Waktu Catat</span><strong className="tabular-nums">{report.monthlyRecap.avgRecordSeconds} detik</strong></div>
            <div className="bg-slate-50 p-3 rounded-xl"><span className="block text-xs text-slate-500">Akurasi Tanpa Edit Manual</span><strong className="tabular-nums">{report.monthlyRecap.zeroEditAccuracyPct}%</strong></div>
            <div className="bg-slate-50 p-3 rounded-xl"><span className="block text-xs text-slate-500">Rasio Suara vs Ketik</span><strong className="tabular-nums">{report.monthlyRecap.voiceTxCount} suara / {report.monthlyRecap.typedTxCount} ketik</strong></div>
          </div>
        </div>

        {/* Indikator Kesehatan Usaha */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#1457D9]" />
              <h2 className="font-bold text-base text-[#071A33]">
                Indikator Kesehatan Usaha (7 Hari)
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold text-[#1457D9] tabular-nums">
                {report.businessHealth.score}/100
              </span>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-cyan-50 text-[#1457D9]">
                {report.businessHealth.status}
              </span>
            </div>

            <div role="img" className="grid grid-cols-10 gap-1" aria-label={`Skor kesehatan usaha ${report.businessHealth.score} dari 100`}>
              {Array.from({ length: 10 }, (_, index) => (
                <span key={index} className={`h-3 rounded ${report.businessHealth.score >= (index + 1) * 10 ? "bg-[#1457D9]" : "bg-slate-200"}`} />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
            <div className="bg-slate-50 p-3 rounded-xl">
              <span className="text-slate-500 block">Margin Untung</span>
              <span className="font-extrabold text-sm text-[#071A33]">
                {staffLocked ? "Terkunci" : `${report.businessHealth.grossMarginPct}%`}
              </span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl">
              <span className="text-slate-500 block">Rasio Kasbon</span>
              <span className="font-extrabold text-sm text-[#071A33]">
                {report.businessHealth.receivableRatioPct}%
              </span>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl">
              <span className="text-slate-500 block">Disiplin Catat</span>
              <span className="font-extrabold text-sm text-[#071A33]">
                {report.businessHealth.bookkeepingDisciplinePct}%
              </span>
            </div>
          </div>

          <div className="bg-cyan-50/70 border border-cyan-100 rounded-xl p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-[#071A33] flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-[#F59E0B]" /> Saran Pengelolaan Warung:
            </p>
            {report.businessHealth.advice.map((item, idx) => (
              <p key={idx} className="text-xs text-slate-700">
                • {item}
              </p>
            ))}
          </div>
        </div>

        {/* Grafik Tren 7 Hari */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
          <h2 className="font-bold text-base text-[#071A33]">
            Tren Omzet 7 Hari Terakhir
          </h2>
          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {report.trend7Days.map((day) => {
              const heightPct = Math.max(
                8,
                Math.round((day.revenue / maxRev) * 100)
              );
              return (
                <div
                  key={day.date}
                  className="flex flex-col items-center h-full justify-end gap-1.5"
                >
                  <span className="text-[10px] font-bold text-slate-500">
                    {day.revenue > 0
                      ? `${Math.round(day.revenue / 1000)}rb`
                      : "0"}
                  </span>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="w-full max-w-[36px] rounded-t-lg bg-[#1457D9] transition-all motion-reduce:transition-none"
                  />
                  <span className="text-[11px] font-semibold text-slate-700 text-center">
                    {day.date}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rekap Arus Kas 30 Hari (Untuk Kelengkapan Administrasi Modal / KUR) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <h2 className="font-bold text-base text-[#071A33]">
            Rekapitulasi Arus Kas 30 Hari Terakhir
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="p-3 rounded-xl bg-slate-50">
              <span className="text-xs text-slate-500 block">Omzet 30 Hari</span>
              <span className="font-extrabold text-[#071A33]">
                {staffLocked ? "Terkunci" : `Rp ${report.monthlyRecap.revenue30Days.toLocaleString("id-ID")}`}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <span className="text-xs text-slate-500 block">
                Untung Kotor 30 Hari
              </span>
              <span className="font-extrabold text-[#1457D9]">
                {staffLocked ? "Terkunci" : `Rp ${report.monthlyRecap.grossProfit30Days.toLocaleString("id-ID")}`}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <span className="text-xs text-slate-500 block">
                Total Transaksi
              </span>
              <span className="font-extrabold text-[#071A33]">
                {report.monthlyRecap.txCount30Days} transaksi
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <span className="text-xs text-slate-500 block">
                Pelunasan Kasbon
              </span>
              <span className="font-extrabold text-emerald-700">
                {report.monthlyRecap.debtRecoveryPct}% tertagih
              </span>
            </div>
          </div>
        </div>

        {/* Simulasi Untung Bulanan */}
        {!staffLocked && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3 no-print">
          <h2 className="font-bold text-base text-[#071A33]">
            Simulasi Tambahan Untung Bulanan
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label htmlFor="extra-daily-sales" className="block text-xs font-semibold text-slate-600 mb-1">
                Tambahan Pembeli per Hari: <strong>+{extraDailySales} transaksi</strong>
              </label>
              <input
                id="extra-daily-sales"
                type="range"
                min={1}
                max={15}
                value={extraDailySales}
                onChange={(e) => setExtraDailySales(Number(e.target.value))}
                className="w-full accent-[#12C8E8]"
              />
            </div>
            <div>
              <label htmlFor="average-profit-per-transaction" className="block text-xs font-semibold text-slate-600 mb-1">
                Rata-rata Untung per Transaksi:{" "}
                <strong>Rp {avgProfitPerTx.toLocaleString("id-ID")}</strong>
              </label>
              <input
                id="average-profit-per-transaction"
                type="range"
                min={3000}
                max={25000}
                step={1000}
                value={avgProfitPerTx}
                onChange={(e) => setAvgProfitPerTx(Number(e.target.value))}
                className="w-full accent-[#12C8E8]"
              />
            </div>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl flex items-center justify-between">
            <span className="text-sm text-slate-600">
              Potensi tambahan untung bersih dalam 30 hari:
            </span>
            <span className="text-lg font-extrabold text-[#1457D9]">
              +Rp {projectedExtraMonthlyProfit.toLocaleString("id-ID")}
            </span>
          </div>
        </div>
        )}

        {/* Produk Terlaris */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <h2 className="font-bold text-base text-[#071A33]">
            Barang Terlaris Hari Ini
          </h2>
          {report.topProducts.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {report.topProducts.map((p, idx) => (
                <div
                  key={p.name}
                  className="py-2.5 flex items-center justify-between"
                >
                  <span className="font-semibold text-sm">
                    {idx + 1}. {p.name} ({p.qty} terjual)
                  </span>
                  <span className="font-bold text-sm text-[#1457D9]">
                    Rp {p.revenue.toLocaleString("id-ID")}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Belum ada penjualan tercatat hari ini.
            </p>
          )}
        </div>

        {!staffLocked && (
          <section aria-labelledby="transaction-history-heading" className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
            <div>
              <h2 id="transaction-history-heading" className="font-bold text-base text-[#071A33]">
                Riwayat transaksi hari ini
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Koreksi hanya dilakukan setelah uang dan barang benar-benar dikembalikan.
              </p>
            </div>
            {report.recentTransactions.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada transaksi yang bisa dikoreksi hari ini.</p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {report.recentTransactions.map((transaction) => (
                  <li key={transaction._id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#071A33]">
                          {transaction.items.map((item) => `${item.name} x${item.qty}`).join(", ")}
                        </p>
                        <p className="text-sm text-slate-600">
                          Rp {transaction.total.toLocaleString("id-ID")} · {new Date(transaction.createdAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCorrectingTransactionId(transaction._id);
                          setCorrectionReason("");
                          setCorrectionMessage(null);
                        }}
                        className="min-h-[48px] rounded-xl border border-rose-300 px-4 font-bold text-rose-800"
                      >
                        Koreksi transaksi
                      </button>
                    </div>
                    {correctingTransactionId === transaction._id && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
                        <label className="block text-sm font-semibold text-amber-950">
                          Alasan koreksi
                          <input
                            value={correctionReason}
                            onChange={(event) => setCorrectionReason(event.target.value)}
                            maxLength={200}
                            className="mt-1 w-full min-h-[48px] rounded-lg border border-amber-400 bg-white px-3"
                            placeholder="Contoh: salah input jumlah"
                          />
                        </label>
                        <p className="text-sm text-amber-950">
                          Uang transaksi tercatat sebagai arus balik. Untuk kasbon yang sudah dicicil, koreksi otomatis ditolak dan saldo perlu direkonsiliasi.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={!correctionReason.trim() || voidingTransactionId === transaction._id}
                            onClick={() => void handleVoidTransaction(transaction._id)}
                            className="min-h-[48px] rounded-xl bg-rose-700 px-4 font-bold text-white disabled:opacity-50"
                          >
                            {voidingTransactionId === transaction._id ? "Menyimpan..." : "Simpan koreksi"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCorrectingTransactionId(null)}
                            className="min-h-[48px] rounded-xl border border-slate-300 px-4 font-bold"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {correctionMessage && <p role="status" className="text-sm font-semibold text-[#071A33]">{correctionMessage}</p>}
          </section>
        )}

        <div className="print-only break-inside-avoid mt-10 grid grid-cols-2 gap-10 text-center">
          <div>
            <p>Mengetahui,</p>
            <div className="h-20" />
            <p className="border-t border-slate-400 pt-2">Pemilik Usaha</p>
          </div>
          <div>
            <p>Petugas Kasir,</p>
            <div className="h-20" />
            <p className="border-t border-slate-400 pt-2">Nama dan Tanda Tangan</p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}