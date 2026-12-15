"use client";

import { useEffect, useRef, useState } from "react";
import { KeyRound, Lock, Unlock, X } from "lucide-react";

export const STAFF_LOCK_KEY = "kara_staff_mode_locked";
const STAFF_MODE_CHANNEL = "kara-staff-mode";

export function broadcastStaffLock(locked: boolean): boolean {
  if (typeof BroadcastChannel === "undefined") return false;
  const channel = new BroadcastChannel(STAFF_MODE_CHANNEL);
  channel.postMessage({ locked });
  channel.close();
  return true;
}

export function OwnerPinGate({
  triggerLabel = "Buka Mode Pemilik",
  className = "",
  onUnlocked,
  forceOpen = false,
}: {
  triggerLabel?: string;
  className?: string;
  onUnlocked?: () => void;
  forceOpen?: boolean;
}) {
  const [locked, setLocked] = useState(false);
  const [open, setOpen] = useState(forceOpen);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => {
      setLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
    };
    sync();
    window.addEventListener("kara-lock-changed", sync);
    return () => window.removeEventListener("kara-lock-changed", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    pinInputRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (!dialogRef.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);

  const unlock = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin }),
      });
      const data = await response.json();
      if (!response.ok || !data.valid) {
        setError("PIN pemilik tidak sesuai");
        return;
      }
      sessionStorage.removeItem(STAFF_LOCK_KEY);
      window.dispatchEvent(new CustomEvent("kara-lock-changed"));
      broadcastStaffLock(false);
      setLocked(false);
      setOpen(false);
      setPin("");
      onUnlocked?.();
    } catch {
      setError("Gagal memverifikasi PIN");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {locked ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={
            className ||
            "min-h-[48px] px-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-sm font-bold flex items-center gap-2"
          }
        >
          <Lock className="w-4 h-4" />
          <span>{triggerLabel}</span>
        </button>
      ) : (
        <span
          className={
            className ||
            "min-h-[48px] px-4 rounded-xl bg-emerald-50 text-emerald-700 text-sm font-bold flex items-center gap-2"
          }
        >
          <Unlock className="w-4 h-4" />
          <span>Mode Pemilik</span>
        </span>
      )}

      {open && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="pin-title" className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#0F766E]" />
                <h2 id="pin-title" className="font-extrabold text-[#0F2942]">Masuk Mode Pemilik</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl hover:bg-slate-100" aria-label="Tutup">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={unlock} className="space-y-3">
              <input
                ref={pinInputRef}
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                placeholder="PIN 4 digit"
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 text-center font-extrabold tracking-widest"
              />
              {error && <p className="text-sm font-semibold text-rose-700">{error}</p>}
              <button type="submit" disabled={loading || pin.length !== 4} className="w-full min-h-[48px] rounded-xl bg-[#0F766E] text-white font-bold">
                {loading ? "Memverifikasi" : "Buka Mode Pemilik"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
