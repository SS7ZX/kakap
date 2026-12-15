"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Mic,
  Package,
  BookOpen,
  BarChart3,
  Settings,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  broadcastStaffLock,
  OwnerPinGate,
  STAFF_LOCK_KEY,
} from "./OwnerPinGate";

const NAV_ITEMS = [
  { href: "/kasir", label: "Jual", icon: Mic },
  { href: "/katalog", label: "Stok", icon: Package },
  { href: "/kasbon", label: "Kasbon", icon: BookOpen },
  { href: "/laporan", label: "Laporan", icon: BarChart3 },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
];
const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.href !== "/pengaturan");

export function AppShell({
  shopName,
  isDemo,
  children,
}: {
  shopName: string;
  isDemo?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [online, setOnline] = useState(true);
  const [staffLocked, setStaffLocked] = useState(false);
  const [pinGateOpen, setPinGateOpen] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);

  useEffect(() => {
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    setStaffLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    const syncLock = () =>
      setStaffLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("kara-staff-mode");
    if (channel) {
      channel.onmessage = (event: MessageEvent<{ locked?: unknown }>) => {
        if (typeof event.data?.locked !== "boolean") return;
        if (event.data.locked) {
          sessionStorage.setItem(STAFF_LOCK_KEY, "1");
        } else {
          sessionStorage.removeItem(STAFF_LOCK_KEY);
        }
        setStaffLocked(event.data.locked);
        window.dispatchEvent(new CustomEvent("kara-lock-changed"));
      };
    }
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    window.addEventListener("kara-lock-changed", syncLock);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("kara-lock-changed", syncLock);
      channel?.close();
    };
  }, []);

  const toggleStaffMode = async () => {
    if (staffLocked) {
      setPinGateOpen(true);
    } else {
      setLockError(null);
      try {
        const response = await fetch("/api/auth/owner-mode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "lock" }),
        });
        if (!response.ok) {
          setLockError("Mode kasir belum aktif. Coba kunci lagi.");
          return;
        }
        sessionStorage.setItem(STAFF_LOCK_KEY, "1");
        window.dispatchEvent(new CustomEvent("kara-lock-changed"));
        if (!broadcastStaffLock(true)) {
          setLockError("Mode terkunci di tab ini. Tutup tab lain karena sinkronisasi tidak didukung browser.");
        }
      } catch {
        setLockError("Koneksi terputus; mode pemilik belum dikunci.");
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F2942]">
      <header className="sticky top-0 z-30 bg-[#0F2942] text-white px-4 py-3 no-print">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0D9488] flex items-center justify-center font-extrabold text-lg">
              K
            </div>
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleStaffMode}
                  className={`min-h-[48px] px-3 rounded-xl text-xs font-bold ${
                    staffLocked
                      ? "bg-amber-500 text-[#0F2942]"
                      : "bg-slate-700 text-white"
                  }`}
                >
                  {staffLocked ? "Mode Kasir" : "Mode Pemilik"}
                </button>
                <span className="font-bold text-lg tracking-tight">Kara</span>
                <span className="text-[11px] text-teal-200 font-medium hidden sm:inline">
                  Kasir Suara
                </span>
                {isDemo && (
                  <span className="text-xs font-semibold bg-[#F59E0B] text-[#0F2942] px-2 py-0.5 rounded-full">
                    Mode Demo
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 truncate max-w-[190px]">
                {shopName}
              </p>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-[48px] items-center gap-2 px-3.5 py-2 text-sm font-semibold transition ${
                    active
                      ? "text-white"
                      : "text-slate-200 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-3 right-3 h-1 rounded-t bg-[#0D9488]" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg ${
                online
                  ? "bg-emerald-700 text-white"
                  : "bg-amber-500 text-[#0F2942]"
              }`}
            >
              {online ? (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Offline</span>
                </>
              )}
            </span>
            <div className="hidden lg:flex items-center gap-1.5 text-xs text-teal-200 bg-slate-700 px-2.5 py-1 rounded-lg">
              <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
              <span>Data Terisolasi</span>
            </div>
          </div>
        </div>
      </header>

      {pinGateOpen && (
        <OwnerPinGate
          forceOpen
          triggerLabel="Masuk Mode Pemilik"
          onUnlocked={() => setPinGateOpen(false)}
        />
      )}
      {lockError && (
        <p role="alert" className="bg-rose-50 px-4 py-2 text-center text-sm font-semibold text-rose-800">
          {lockError}
        </p>
      )}

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 pt-5 pb-32 md:pb-12">
        {children}
      </main>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1 no-print">
        <div className="grid grid-cols-4 gap-1">
        {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative min-h-[54px] flex flex-col items-center justify-center rounded-xl text-xs font-semibold transition ${
                  active
                    ? "bg-teal-50 text-[#0D9488]"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-3 right-3 h-1 rounded-b bg-[#0D9488]" />
                )}
                <Icon className="w-5 h-5 mb-0.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}