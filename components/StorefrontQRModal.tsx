"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Check, ExternalLink, QrCode, X } from "lucide-react";

export function StorefrontQRModal({
  shopName,
  slug,
}: {
  shopName: string;
  slug: string;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const storefrontUrl = `${origin}/toko/${slug}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(storefrontUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-[48px] px-4 rounded-xl bg-[#0F2942] hover:bg-slate-800 text-white text-sm font-bold flex items-center gap-2"
      >
        <QrCode className="w-4 h-4 text-[#F59E0B]" />
        <span>Etalase & QR Warung</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="qr-title" className="bg-white rounded-3xl max-w-sm w-full p-6 text-center space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 id="qr-title" className="font-extrabold text-lg text-[#0F2942]">
                Etalase Daring Warung
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Tempel kode QR ini di meja atau etalase warung agar pembeli bisa melihat stok menu dan mengirim pesanan ke WhatsApp Anda tanpa potongan biaya.
            </p>

            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 inline-flex flex-col items-center">
              <QRCodeSVG value={storefrontUrl} size={176} fgColor="#0F2942" />
              <span className="mt-2 font-bold text-sm text-[#0F2942]">
                {shopName}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="flex-1 min-h-[46px] px-3 rounded-xl border border-slate-300 text-sm font-bold flex items-center justify-center gap-1.5"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Salin Tautan</span>
                  </>
                )}
              </button>
              <a
                href={`/toko/${slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[46px] px-3 rounded-xl bg-[#0D9488] text-white text-sm font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Buka Etalase</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}