"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CheckCircle2, FileText, MessageCircle, Plus } from "lucide-react";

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
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");

  const loadCustomers = useCallback(async () => {
    const me = await fetch("/api/auth/me");
    if (!me.ok) {
      router.push("/login");
      return;
    }
    setSession((await me.json()).session);
    const response = await fetch("/api/customers");
    if (response.ok) setCustomers((await response.json()).customers);
  }, [router]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const addCustomer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        phone: newPhone.trim() || undefined,
      }),
    });
    setNewName("");
    setNewPhone("");
    loadCustomers();
  };

  const handleRecordPayment = async (customerId: string) => {
    const amount = Number(payAmount);
    if (amount <= 0) return;
    const response = await fetch("/api/debts/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId,
        amount,
        idempotencyKey: globalThis.crypto?.randomUUID?.() || `payment-${Date.now()}-${customerId}`,
      }),
    });
    if (response.ok) {
      setPayingId(null);
      setPayAmount("");
      loadCustomers();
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

  const activeDebtors = customers.filter((customer) => customer.balance > 0);
  const totalReceivable = activeDebtors.reduce(
    (sum, customer) => sum + customer.balance,
    0
  );
  const visibleCustomers = customers.filter((customer) => {
    if (filter === "debt") return customer.balance > 0;
    if (filter === "paid") return customer.balance <= 0;
    return true;
  });

  return (
    <AppShell shopName={session.shopName} isDemo={session.isDemo}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-[#0F2942]">Buku Kasbon</h1>
          <div className="bg-amber-50 border border-amber-200 px-4 py-3 rounded-xl">
            <span className="text-xs text-amber-800 block">Total Piutang Aktif</span>
            <span className="text-lg font-extrabold text-amber-700 tabular-nums">Rp {totalReceivable.toLocaleString("id-ID")}</span>
          </div>
        </div>

        <form onSubmit={addCustomer} className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
          <input required value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Nama pelanggan" className="min-h-[48px] px-3 rounded-xl border border-slate-300" />
          <input value={newPhone} onChange={(event) => setNewPhone(event.target.value)} inputMode="tel" placeholder="WhatsApp 628..." className="min-h-[48px] px-3 rounded-xl border border-slate-300 tabular-nums" />
          <button type="submit" className="min-h-[48px] px-4 rounded-xl bg-[#0D9488] text-white font-bold flex items-center justify-center gap-2"><Plus className="w-4 h-4" /><span>Tambah Pelanggan</span></button>
        </form>

        <div className="flex flex-wrap gap-2">
          {([
            ["all", "Semua Pelanggan"],
            ["debt", "Ada Tunggakan"],
            ["paid", "Lunas"],
          ] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setFilter(value)} className={`min-h-[48px] px-4 rounded-xl text-sm font-bold ${filter === value ? "bg-[#0D9488] text-white" : "border border-slate-300 bg-white"}`}>{label}</button>
          ))}
        </div>

        <div className="space-y-3">
          {visibleCustomers.map((customer) => {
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
                    <span className="w-12 h-12 shrink-0 rounded-xl bg-[#0F2942] text-white flex items-center justify-center font-extrabold">{initials}</span>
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
                    <a href={buildReminderUrl(customer)} target="_blank" rel="noopener noreferrer" className="min-h-[48px] px-4 rounded-xl bg-emerald-600 text-white text-sm font-bold flex items-center gap-2"><MessageCircle className="w-4 h-4" />Tagih Sopan via WA</a>
                    <a href={buildLedgerUrl(customer)} target="_blank" rel="noopener noreferrer" className="min-h-[48px] px-4 rounded-xl border border-slate-300 text-sm font-bold flex items-center gap-2"><FileText className="w-4 h-4" />Kirim Rincian Mutasi</a>
                    <button type="button" onClick={() => { setPayingId(customer._id); setPayAmount(String(customer.balance)); }} className="min-h-[48px] px-4 rounded-xl bg-[#0F2942] text-white text-sm font-bold flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />Catat Bayar</button>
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
                      <button type="button" onClick={() => handleRecordPayment(customer._id)} className="min-h-[48px] px-5 rounded-xl bg-[#0D9488] text-white font-bold">Simpan</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
