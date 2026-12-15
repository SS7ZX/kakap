"use client";

import { useEffect } from "react";
import { CheckCircle2, MessageCircle, X } from "lucide-react";

export interface ReceiptData {
  shopName: string;
  type: "sale" | "sale_credit" | "restock";
  items: { name: string; qty: number; unitPrice: number }[];
  total: number;
  paidAmount: number;
  customerName?: string;
  createdAt: string;
}

export function DigitalReceiptModal({
  receipt,
  onClose,
}: {
  receipt: ReceiptData | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!receipt) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [receipt, onClose]);
  if (!receipt) return null;

  const remainingDebt = Math.max(0, receipt.total - receipt.paidAmount);

  const shareWhatsApp = () => {
    const statusLabel =
      receipt.type === "sale_credit"
        ? `KASBON (${receipt.customerName || "Pelanggan"})`
        : receipt.type === "restock"
          ? "CATATAN KULAKAN"
          : "LUNAS / TUNAI";

    const lines = receipt.items.map(
      (i) =>
        `• ${i.name} x${i.qty} = Rp ${(i.qty * i.unitPrice).toLocaleString("id-ID")}`
    );

    const paymentDetail =
      receipt.type === "sale_credit" && receipt.paidAmount > 0
        ? `\nDibayar tunai: Rp ${receipt.paidAmount.toLocaleString("id-ID")}\nSisa kasbon: Rp ${remainingDebt.toLocaleString("id-ID")}`
        : "";

    const text = `*STRUK DIGITAL - ${receipt.shopName}*\nStatus: ${statusLabel}\nWaktu: ${new Date(receipt.createdAt).toLocaleString("id-ID")}\n------------------------\n${lines.join("\n")}\n------------------------\n*Total: Rp ${receipt.total.toLocaleString("id-ID")}*${paymentDetail}\nTerima kasih sudah berbelanja!`;

    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="receipt-title" className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-emerald-600 font-bold">
            <CheckCircle2 className="w-6 h-6" />
            <span id="receipt-title">Transaksi Tersimpan</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-4 space-y-2.5 text-sm">
          <div className="text-center border-b border-slate-200 pb-2">
            <p className="font-extrabold text-base text-[#0F2942]">
              {receipt.shopName}
            </p>
            <p className="text-xs text-slate-500">
              {new Date(receipt.createdAt).toLocaleString("id-ID")}
            </p>
            <span
              className={`inline-block mt-1 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                receipt.type === "sale_credit"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {receipt.type === "sale_credit"
                ? `Kasbon • ${receipt.customerName}`
                : receipt.type === "restock"
                  ? "Kulakan Stok"
                  : "Tunai Lunas"}
            </span>
          </div>

          <div className="space-y-1">
            {receipt.items.map((it, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {it.name} x{it.qty}
                </span>
                <span className="font-semibold">
                  Rp {(it.qty * it.unitPrice).toLocaleString("id-ID")}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-200 pt-2 space-y-1">
            <div className="flex justify-between font-extrabold text-base text-[#0F2942]">
              <span>Total</span>
              <span>Rp {receipt.total.toLocaleString("id-ID")}</span>
            </div>
            {receipt.type === "sale_credit" && receipt.paidAmount > 0 && (
              <>
                <div className="flex justify-between text-xs text-emerald-700 font-semibold">
                  <span>Dibayar Tunai</span>
                  <span>Rp {receipt.paidAmount.toLocaleString("id-ID")}</span>
                </div>
                <div className="flex justify-between text-xs text-amber-700 font-bold">
                  <span>Sisa Kasbon</span>
                  <span>Rp {remainingDebt.toLocaleString("id-ID")}</span>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={shareWhatsApp}
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Kirim Struk WA</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl bg-[#0F2942] text-white font-bold text-sm"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}