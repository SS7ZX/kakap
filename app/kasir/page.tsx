"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { VoiceCashier } from "@/components/VoiceCashier";
import { AlertCircle } from "lucide-react";
import Link from "next/link";

interface DailyData {
  shopMeta: {
    name: string;
    slug: string;
    dailyTarget: number;
  };
  summary: {
    revenue: number;
    grossProfit: number;
    saleCount: number;
    newDebt: number;
    paidDebt: number;
  };
  lowStockProducts: {
    _id: string;
    name: string;
    stock: number;
    unit: string;
    estimatedDaysLeft: number | null;
  }[];
  recentTransactions: {
    _id: string;
    type: string;
    total: number;
    paidAmount: number;
    customerName?: string;
    rawTranscript: string;
    createdAt: string;
  }[];
}

export default function KasirPage() {
  const router = useRouter();
  const [session, setSession] = useState<{
    shopName: string;
    isDemo: boolean;
    shopId: string;
  } | null>(null);
  const [daily, setDaily] = useState<DailyData | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const meRes = await fetch("/api/auth/me");
    if (!meRes.ok) {
      router.push("/login");
      return;
    }
    const meData = await meRes.json();
    setSession(meData.session);

    const repRes = await fetch("/api/reports/daily");
    if (repRes.ok) {
      setDaily(await repRes.json());
      setReportError(null);
    } else {
      setReportError("Ringkasan harian belum dapat dimuat.");
    }
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Memuat KaKap (Kasir Lengkap)...
      </div>
    );
  }

  const revenueToday = daily?.summary.revenue ?? 0;
  const targetToday = daily?.shopMeta.dailyTarget ?? 350000;
  const targetPct = Math.min(100, Math.round((revenueToday / targetToday) * 100));

  return (
    <AppShell shopName={session.shopName} isDemo={session.isDemo}>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold text-[#071A33]">Kasir</h1>
        {reportError && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
            {reportError} <button type="button" onClick={loadData} className="ml-2 min-h-[44px] underline">Coba lagi</button>
          </div>
        )}
        {/* Ringkasan & Progres Target Harian */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-slate-500 font-medium">Omzet Hari Ini</p>
              <p className="text-base sm:text-lg font-extrabold text-[#071A33] tabular-nums">
                Rp {revenueToday.toLocaleString("id-ID")}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Untung Kasar</p>
              <p className="text-base sm:text-lg font-extrabold text-[#1457D9] tabular-nums">
                Rp {(daily?.summary.grossProfit ?? 0).toLocaleString("id-ID")}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Kasbon Baru</p>
              <p className="text-base sm:text-lg font-extrabold text-[#92400E] tabular-nums">
                Rp {(daily?.summary.newDebt ?? 0).toLocaleString("id-ID")}
              </p>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-500 mb-1">
              <span>Target Harian: Rp {targetToday.toLocaleString("id-ID")}</span>
              <span className="font-bold text-[#1457D9] tabular-nums">{targetPct}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                style={{ width: `${targetPct}%` }}
                className="h-full bg-[#1457D9] transition-all motion-reduce:transition-none"
              />
            </div>
          </div>
        </div>

        {/* Peringatan Stok Menipis & Perkiraan Habis */}
        {daily && (daily.lowStockProducts?.length ?? 0) > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-sm text-amber-950">
            <AlertCircle className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-bold">Stok menipis: </span>
              {daily.lowStockProducts
                .map(
                  (p) =>
                    `${p.name} (sisa ${p.stock} ${p.unit}${
                      p.estimatedDaysLeft !== null
                        ? `, ±${p.estimatedDaysLeft} hari habis`
                        : ""
                    })`
                )
                .join(", ")}
            </div>
            <Link href="/katalog" className="min-h-[48px] px-3 rounded-xl border border-amber-300 bg-white text-amber-950 text-sm font-bold flex items-center">Buka Katalog</Link>
          </div>
        )}

        {/* Komponen Utama KaKap Kasir Lengkap */}
        <VoiceCashier
          shopName={session.shopName}
          shopId={session.shopId}
          onTransactionSaved={loadData}
          isDemo={session.isDemo}
        />

        {/* Riwayat Transaksi Hari Ini */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h2 className="font-bold text-base text-[#071A33]">
            Transaksi Hari Ini ({daily?.summary.saleCount ?? 0})
          </h2>
          {daily && (daily.recentTransactions?.length ?? 0) > 0 ? (
            <div className="divide-y divide-slate-100">
              {daily.recentTransactions.map((tx) => (
                <div
                  key={tx._id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="text-xs font-bold tabular-nums text-slate-500">
                      {new Date(tx.createdAt).toLocaleTimeString("id-ID", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <p className="text-sm font-semibold text-[#071A33]">
                      {tx.rawTranscript || "Transaksi"}
                    </p>
                    <p className="text-xs font-bold text-slate-600">
                      {tx.type === "sale_credit"
                        ? `Kasbon • ${tx.customerName}${
                            tx.paidAmount > 0
                              ? ` (DP Rp ${tx.paidAmount.toLocaleString("id-ID")})`
                              : ""
                          }`
                        : tx.type === "restock"
                          ? "Kulakan Stok"
                          : "Tunai"}
                    </p>
                  </div>
                  <span
                    className={`font-bold text-sm tabular-nums ${
                      tx.type === "sale_credit"
                        ? "text-[#92400E]"
                        : "text-[#1457D9]"
                    }`}
                  >
                    Rp {tx.total.toLocaleString("id-ID")}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Belum ada transaksi hari ini. Tekan mikrofon di atas untuk mulai mencatat.
            </p>
          )}
        </div>
      </div>
    </AppShell>
  );
}
