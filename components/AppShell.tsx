"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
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
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#071A33]">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-50 -translate-y-20 rounded-lg bg-white px-4 py-3 text-sm font-bold text-[#071A33] shadow-lg focus:translate-y-0"
      >
        Lewati ke konten utama
      </a>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#071A33] text-white no-print">
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-3 px-3 sm:px-4">
          <Link href="/kasir" className="flex shrink-0 items-center gap-2.5">
            <Image src="/logo-mark.png" alt="" width={512} height={512} className="h-9 w-9 object-contain" priority />
            <div className="leading-tight">
              <div className="text-[15px] font-bold leading-4 tracking-tight sm:text-[17px] sm:leading-5">KaKap</div>
              <div className="hidden text-[10px] font-medium text-cyan-200 xs:block sm:block">Kasir Lengkap</div>
            </div>
          </Link>

          <nav className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 xl:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-[48px] items-center gap-1.5 whitespace-nowrap px-2.5 text-sm font-semibold transition 2xl:px-3.5 ${
                    active
                      ? "text-white"
                      : "text-slate-200 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-3 right-3 h-1 rounded-t bg-[#1457D9]" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex min-w-0 items-center justify-end gap-2">
            <div className="hidden min-w-0 text-right 2xl:block">
              <p className="max-w-[150px] truncate text-xs font-semibold text-white">{shopName}</p>
              {isDemo && <p className="text-[10px] font-semibold text-amber-300">Mode Demo</p>}
            </div>
            {isDemo && (
              <span className="hidden rounded-full bg-amber-400 px-2 py-1 text-[10px] font-bold text-[#071A33] md:inline-flex 2xl:hidden">
                Demo
              </span>
            )}
            <button
              type="button"
              onClick={toggleStaffMode}
              title={staffLocked ? "Kembali ke mode pemilik" : "Kunci mode kasir"}
              className={`shrink-0 rounded-lg px-2.5 py-2 text-[11px] font-bold sm:text-xs ${
                staffLocked
                  ? "bg-amber-400 text-[#071A33]"
                  : "bg-slate-700 text-white hover:bg-slate-600"
              }`}
            >
              {staffLocked ? "Mode Kasir" : "Mode Pemilik"}
            </button>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold sm:px-2.5 sm:text-xs ${
                online
                  ? "bg-emerald-700 text-white"
                  : "bg-amber-500 text-[#071A33]"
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
                  <span className="hidden sm:inline">Offline</span>
                </>
              )}
            </span>
            <div className="hidden items-center gap-1.5 rounded-lg bg-slate-700 px-2.5 py-1 text-xs text-cyan-200 2xl:flex">
              <ShieldCheck className="w-4 h-4 text-[#1457D9]" />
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

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-4xl flex-1 px-4 pb-28 pt-5 outline-none xl:pb-12">
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-1 pb-[env(safe-area-inset-bottom)] pt-1 no-print xl:hidden">
        <div className="grid grid-cols-5 gap-0.5">
        {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[54px] flex-col items-center justify-center rounded-xl text-[11px] font-semibold transition sm:text-xs ${
                  active
                    ? "bg-cyan-50 text-[#1457D9]"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-3 right-3 h-1 rounded-b bg-[#1457D9]" />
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