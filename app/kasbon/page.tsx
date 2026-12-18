"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CheckCircle2, FileText, MessageCircle, Plus, Search } from "lucide-react";

interface CustomerRow {
  _id: string;
  name: string;
  phoneMasked?: string;
  phone?: string;
  balance: number;
  recentEntries: { type: string; amount: number; note: string; createdAt: string }[];
}

export default function KasbonPage() {
  const router = useRouter();
  const [session, setSession] = useState<{ shopName: string; isDemo: boolean } | null>(null);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [filter, setFilter] = useState<"all" | "debt" | "paid">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState({
    pageSize: 25,
    total: 0,
    totalPages: 0,
    totalReceivable: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const me = await fetch("/api/auth/me");
      if (!me.ok) {
        router.push("/login");
        return;
      }
      setSession((await me.json()).session);
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageInfo.pageSize),
        search,
        filter,
      });
      const response = await fetch(`/api/customers?${params}`);
      if (!response.ok) {
        setLoadError(
          response.status === 403
            ? "Aktifkan Mode Pemilik untuk membuka buku kasbon."
            : "Daftar pelanggan belum dapat dimuat. Coba lagi."
        );
        return;
      }
      const data = await response.json();
      setCustomers(data.customers);
      setPageInfo({
        pageSize: data.pageSize,
        total: data.total,
        totalPages: data.totalPages,
        totalReceivable: data.totalReceivable,
      });
    } catch {
      setLoadError("Koneksi terputus. Daftar pelanggan belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [filter, page, pageInfo.pageSize, router, search]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const addCustomer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    try {
      const response = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          phone: newPhone.trim() || undefined,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setLoadError(
          typeof data?.error === "string"
            ? data.error
            : "Pelanggan belum berhasil ditambahkan."
        );
        return;
      }
      setNewName("");
      setNewPhone("");
      void loadCustomers();
    } catch {
      setLoadError("Koneksi terputus. Pelanggan belum berhasil ditambahkan.");
    }
  };

  const handleRecordPayment = async (customerId: string) => {
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    try {
      const response = await fetch("/api/debts/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          amount,
          idempotencyKey: globalThis.crypto?.randomUUID?.() || `payment-${Date.now()}-${customerId}`,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setLoadError(
          typeof data?.error === "string"
            ? data.error
            : "Pembayaran belum berhasil dicatat."
        );
        return;
      }
      setPayingId(null);
      setPayAmount("");
      void loadCustomers();
    } catch {
      setLoadError("Koneksi terputus. Pembayaran belum berhasil dicatat.");
    }
  };

  const buildReminderUrl = (customer: CustomerRow) => {
    const text = `Halo ${customer.name}, semoga sehat selalu. Sekadar mengingatkan kasbon di ${session?.shopName || "warung kami"} sebesar Rp ${customer.balance.toLocaleString("id-ID")}. Bisa dilunasi kapan sempat ya. Terima kasih`;
    const phone = (customer.phone || customer.phoneMasked || "").replace(/\D/g, "");
    return phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const buildLedgerUrl = (customer: CustomerRow) => {
    const lines = customer.recentEntries.map((entry) => {
      const date = new Date(entry.createdAt).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
      });
      return `[${date}] ${entry.note}: ${entry.type === "debt" ? "+" : "-"}Rp ${entry.amount.toLocaleString("id-ID")}`;
    });
    const text = `RINCIAN BUKU KASBON - ${session?.shopName || "Warung"}\nPelanggan: ${customer.name}\n\nMutasi Terakhir:\n${lines.join("\n")}\n\nSisa Saldo Kasbon: Rp ${customer.balance.toLocaleString("id-ID")}`;
    const phone = (customer.phone || customer.phoneMasked || "").replace(/\D/g, "");
    return phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  if (!session) return null;

  return (
    <AppShell shopName={session.shopName} isDemo={session.isDemo}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-[#071A33]">Buku Kasbon</h1>
          <div className="bg-amber-50 border border-amber-200 px-4 py-3 rounded-xl">
            <span className="text-xs text-amber-800 block">Total Piutang Aktif</span>
            <span className="text-lg font-extrabold text-amber-700 tabular-nums">Rp {pageInfo.totalReceivable.toLocaleString("id-ID")}</span>
          </div>
        </div>

        <form onSubmit={addCustomer} className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
          <input required value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Nama pelanggan" className="min-h-[48px] px-3 rounded-xl border border-slate-300" />
          <input value={newPhone} onChange={(event) => setNewPhone(event.target.value)} inputMode="tel" placeholder="WhatsApp 628..." className="min-h-[48px] px-3 rounded-xl border border-slate-300 tabular-nums" />
          <button type="submit" className="min-h-[48px] px-4 rounded-xl bg-[#1457D9] text-white font-bold flex items-center justify-center gap-2"><Plus className="w-4 h-4" /><span>Tambah Pelanggan</span></button>
        </form>

        <div className="flex flex-wrap gap-2">
          {([
            ["all", "Semua Pelanggan"],
            ["debt", "Ada Tunggakan"],
            ["paid", "Lunas"],
          ] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => { setFilter(value); setPage(1); }} className={`min-h-[48px] px-4 rounded-xl text-sm font-bold ${filter === value ? "bg-[#1457D9] text-white" : "border border-slate-300 bg-white"}`}>{label}</button>
          ))}
        </div>

        <label className="flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3">
          <Search className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span className="sr-only">Cari nama pelanggan</span>
          <input
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            placeholder="Cari nama pelanggan"
            className="min-w-0 flex-1 border-0 bg-transparent outline-none"
          />
        </label>

        {loadError && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">
            {loadError}
            <button type="button" onClick={loadCustomers} className="ml-3 min-h-[44px] underline">
              Coba lagi
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between" aria-live="polite">
          <span>
            {loading
              ? "Memuat pelanggan..."
              : `${pageInfo.total} pelanggan · Halaman ${pageInfo.totalPages === 0 ? 0 : page} dari ${pageInfo.totalPages}`}
          </span>
          <div className="flex justify-between gap-2 sm:justify-start">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 font-semibold disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => current + 1)}
              disabled={page >= pageInfo.totalPages || loading}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 font-semibold disabled:opacity-50"
            >
              Berikutnya
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {customers.map((customer) => {
            const initials = customer.name
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return (
              <div key={customer._id} className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-12 h-12 shrink-0 rounded-xl bg-[#071A33] text-white flex items-center justify-center font-extrabold">{initials}</span>
                    <div>
                      <h2 className="font-extrabold text-lg">{customer.name}</h2>
                      <span className={`inline-flex text-xs font-bold px-2 py-1 rounded-full ${customer.balance > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"}`}>{customer.balance > 0 ? "Tunggakan Aktif" : "Lunas"}</span>
                    </div>
                  </div>
                  <span className={`text-xl font-extrabold tabular-nums ${customer.balance > 0 ? "text-amber-700" : "text-emerald-700"}`}>Rp {customer.balance.toLocaleString("id-ID")}</span>
                </div>

                {customer.recentEntries.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                    {customer.recentEntries.slice(0, 5).map((entry, index) => (
                      <div key={`${entry.createdAt}-${index}`} className="flex items-start justify-between gap-3 text-xs">
                        <span className="text-slate-600">{new Date(entry.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short" })} - {entry.note}</span>
                        <span className={`font-bold tabular-nums ${entry.type === "debt" ? "text-amber-700" : "text-emerald-700"}`}>{entry.type === "debt" ? "+" : "-"}Rp {entry.amount.toLocaleString("id-ID")}</span>
                      </div>
                    ))}
                  </div>
                )}

                {customer.balance > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <a href={buildReminderUrl(customer)} target="_blank" rel="noopener noreferrer" className="min-h-[48px] px-4 rounded-xl bg-[#1457D9] text-white text-sm font-bold flex items-center gap-2"><MessageCircle className="w-4 h-4" />Tagih Sopan via WA</a>
                    <a href={buildLedgerUrl(customer)} target="_blank" rel="noopener noreferrer" className="min-h-[48px] px-4 rounded-xl border border-slate-300 text-sm font-bold flex items-center gap-2"><FileText className="w-4 h-4" />Kirim Rincian Mutasi</a>
                    <button type="button" onClick={() => { setPayingId(customer._id); setPayAmount(String(customer.balance)); }} className="min-h-[48px] px-4 rounded-xl bg-[#071A33] text-white text-sm font-bold flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />Catat Bayar</button>
                  </div>
                )}

                {payingId === customer._id && (
                  <div className="border-t border-slate-200 pt-3 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setPayAmount(String(customer.balance))} className="min-h-[48px] px-4 rounded-xl border border-slate-300 text-sm font-bold">Bayar Lunas</button>
                      <button type="button" onClick={() => setPayAmount(String(Math.ceil(customer.balance / 2)))} className="min-h-[48px] px-4 rounded-xl border border-slate-300 text-sm font-bold">Bayar Setengah</button>
                    </div>
                    <div className="flex gap-2">
                      <input type="number" value={payAmount} onChange={(event) => setPayAmount(event.target.value)} className="flex-1 min-h-[48px] px-3 rounded-xl border border-slate-300 font-bold tabular-nums" />
                      <button type="button" onClick={() => handleRecordPayment(customer._id)} className="min-h-[48px] px-5 rounded-xl bg-[#1457D9] text-white font-bold">Simpan</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {!loading && !loadError && customers.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-600">
              Tidak ada pelanggan yang cocok. Coba kata lain atau tambah pelanggan baru.
            </p>
          )}
        </div>
      </div>
    </AppShell>
  );
}
