"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { broadcastStaffLock } from "@/components/OwnerPinGate";
import { StorefrontQRModal } from "@/components/StorefrontQRModal";
import {
  RotateCcw,
  LogOut,
  ShieldCheck,
  KeyRound,
  Lock,
  Unlock,
  Save,
  CheckCircle2,
  AlertTriangle,
  Store,
} from "lucide-react";

const STAFF_LOCK_KEY = "kara_staff_mode_locked";

export default function PengaturanPage() {
  const router = useRouter();
  const [session, setSession] = useState<{
    shopId: string;
    shopName: string;
    shopSlug: string;
    email: string;
    isDemo: boolean;
  } | null>(null);

  // State Profil Usaha
  const [shopName, setShopName] = useState("");
  const [tagline, setTagline] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [dailyTarget, setDailyTarget] = useState("350000");
  const [savingProfile, setSavingProfile] = useState(false);

  // State PIN Pemilik & Kunci Mode Kasir
  const [hasPin, setHasPin] = useState(false);
  const [isStaffLocked, setIsStaffLocked] = useState(false);
  const [unlockPinInput, setUnlockPinInput] = useState("");
  const [newPin, setNewPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  // State Reset Demo & Notifikasi
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    const meRes = await fetch("/api/auth/me");
    if (!meRes.ok) {
      router.push("/login");
      return;
    }
    const meData = await meRes.json();
    setSession(meData.session);

    const shopRes = await fetch("/api/shop");
    if (shopRes.ok) {
      const shopData = await shopRes.json();
      setShopName(shopData.shop.name);
      setTagline(shopData.shop.tagline);
      setWhatsappNumber(shopData.shop.whatsappNumber);
      setDailyTarget(String(shopData.shop.dailyTarget));
      setHasPin(shopData.shop.hasPin);
    }

    if (typeof window !== "undefined") {
      setIsStaffLocked(window.sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
    }
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const syncLock = () => {
      setIsStaffLocked(
        window.sessionStorage.getItem(STAFF_LOCK_KEY) === "1"
      );
    };
    window.addEventListener("kara-lock-changed", syncLock);
    return () => window.removeEventListener("kara-lock-changed", syncLock);
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice(null);

    try {
      const res = await fetch("/api/shop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: shopName,
          tagline,
          whatsappNumber,
          dailyTarget: Number(dailyTarget || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal menyimpan profil warung.",
        });
        return;
      }
      setNotice({
        type: "success",
        text: "Profil warung, nomor WhatsApp, dan target harian berhasil disimpan.",
      });
      loadData();
    } catch {
      setNotice({
        type: "error",
        text: "Koneksi bermasalah. Profil toko belum berhasil disimpan.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPin(true);
    setNotice(null);

    try {
      const res = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set", pin: newPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal memperbarui PIN Pemilik.",
        });
        return;
      }
      setNewPin("");
      setHasPin(true);
      setNotice({
        type: "success",
        text: "PIN Pemilik 4-digit berhasil disimpan.",
      });
    } catch {
      setNotice({
        type: "error",
        text: "Koneksi bermasalah. PIN Pemilik belum berhasil disimpan.",
      });
    } finally {
      setSavingPin(false);
    }
  };

  const handleActivateStaffLock = () => {
    if (!hasPin) {
      setNotice({
        type: "error",
        text: "Atur PIN Pemilik 4-digit terlebih dahulu sebelum mengunci Mode Kasir.",
      });
      return;
    }
    window.sessionStorage.setItem(STAFF_LOCK_KEY, "1");
    window.dispatchEvent(new CustomEvent("kara-lock-changed"));
    const syncedAcrossTabs = broadcastStaffLock(true);
    setIsStaffLocked(true);
    setNotice({
      type: syncedAcrossTabs ? "success" : "error",
      text: syncedAcrossTabs
        ? "Mode Kasir aktif. Pengaturan toko kini dikunci dengan PIN Pemilik."
        : "Mode Kasir aktif di tab ini. Browser tidak mendukung sinkronisasi; tutup tab KaKap lainnya.",
    });
  };

  const handleUnlockOwnerMode = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    try {
      const res = await fetch("/api/shop/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin: unlockPinInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "PIN Pemilik tidak cocok.",
        });
        return;
      }

      window.sessionStorage.removeItem(STAFF_LOCK_KEY);
      window.dispatchEvent(new CustomEvent("kara-lock-changed"));
      broadcastStaffLock(false);
      setIsStaffLocked(false);
      setUnlockPinInput("");
      setNotice({
        type: "success",
        text: "Mode Pemilik terbuka kembali.",
      });
    } catch {
      setNotice({
        type: "error",
        text: "Koneksi bermasalah. Mode Pemilik belum berhasil dibuka.",
      });
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        window.sessionStorage.removeItem(STAFF_LOCK_KEY);
        window.dispatchEvent(new CustomEvent("kara-lock-changed"));
        broadcastStaffLock(false);
        setIsStaffLocked(false);
        await loadData();
        setNotice({
          type: "success",
          text: "Data demo Warung Bu Sari (katalog, kasbon, dan riwayat 30 hari) berhasil dikembalikan ke kondisi awal.",
        });
      } else {
        setNotice({
          type: "error",
          text: data.error || "Data demo tidak berhasil direset.",
        });
      }
    } catch {
      setNotice({
        type: "error",
        text: "Jaringan bermasalah. Data demo belum berhasil direset.",
      });
    } finally {
      setResetting(false);
    }
  };

  const handleLogout = async () => {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        setNotice({
          type: "error",
          text: "Logout belum berhasil. Coba lagi sebelum meninggalkan perangkat ini.",
        });
        return;
      }
    } catch {
      setNotice({
        type: "error",
        text: "Koneksi bermasalah. Logout belum berhasil.",
      });
      return;
    }
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker
        .getRegistrations()
        .catch(() => []);
      registrations.forEach((registration) => {
        (registration.active || registration.waiting || registration.installing)?.postMessage({
          type: "KARA_CLEAR_USER_CACHE",
        });
      });
    }
    router.push("/");
    router.refresh();
  };

  if (!session) return null;

  return (
    <AppShell shopName={shopName || session.shopName} isDemo={session.isDemo}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#071A33]">
              Pengaturan Toko
            </h1>
            <p className="text-xs text-slate-500">
              Akun masuk: <span className="font-semibold">{session.email}</span>
            </p>
          </div>
          <StorefrontQRModal
            shopName={shopName || session.shopName}
            slug={session.shopSlug}
          />
        </div>

        {notice && (
          <div
            className={`p-3.5 rounded-xl border text-sm font-medium flex items-center gap-2 ${
              notice.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {notice.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Gerbang Kunci PIN Jika Mode Kasir Sedang Aktif */}
        {isStaffLocked ? (
          <div className="bg-white p-6 rounded-2xl border-2 border-amber-400 space-y-4">
            <div className="flex items-center gap-2.5 text-amber-800">
              <Lock className="w-6 h-6 text-[#92400E]" />
              <div>
                <h2 className="font-extrabold text-lg text-[#071A33]">
                  Pengaturan Dikunci (Mode Kasir Aktif)
                </h2>
                <p className="text-xs text-slate-600">
                  Masukkan PIN Pemilik 4-digit untuk mengubah profil warung, PIN, atau reset data.{" "}
                  {session.isDemo && "(PIN bawaan demo: 1234)"}
                </p>
              </div>
            </div>

            <form onSubmit={handleUnlockOwnerMode} className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                required
                value={unlockPinInput}
                onChange={(e) => setUnlockPinInput(e.target.value)}
                placeholder="PIN 4 digit"
                className="w-44 min-h-[48px] px-4 rounded-xl border border-slate-300 font-extrabold tracking-widest text-center"
              />
              <button
                type="submit"
                className="min-h-[48px] px-5 rounded-xl bg-[#071A33] text-white font-bold text-sm flex items-center gap-2"
              >
                <Unlock className="w-4 h-4" />
                <span>Buka Kunci Pemilik</span>
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* 1. Profil Warung, WhatsApp Etalase & Target Harian */}
            <form
              onSubmit={handleSaveProfile}
              className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4"
            >
              <div className="flex items-center gap-2 font-bold text-base text-[#071A33]">
                <Store className="w-5 h-5 text-[#1457D9]" />
                <h2>Profil Warung & Etalase Publik</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="settings-shop-name" className="block text-xs font-bold text-slate-600 mb-1">
                    Nama Warung / Usaha
                  </label>
                  <input
                    id="settings-shop-name"
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>

                <div>
                  <label htmlFor="settings-whatsapp" className="block text-xs font-bold text-slate-600 mb-1">
                    Nomor WhatsApp Pemilik (Awali 62)
                  </label>
                  <input
                    id="settings-whatsapp"
                    type="text"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="6281234567890"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="settings-tagline" className="block text-xs font-bold text-slate-600 mb-1">
                    Slogan / Keterangan Etalase Daring
                  </label>
                  <input
                    id="settings-tagline"
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="Contoh: Masakan rumahan hangat • Pesan mudah lewat WhatsApp"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label htmlFor="settings-daily-target" className="block text-xs font-bold text-slate-600 mb-1">
                    Target Omzet Harian (Rp)
                  </label>
                  <input
                    id="settings-daily-target"
                    type="number"
                    min={0}
                    step={10000}
                    value={dailyTarget}
                    onChange={(e) => setDailyTarget(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[48px] px-5 rounded-xl bg-[#1457D9] hover:bg-[#1457D9] text-white font-bold text-sm flex items-center gap-2 transition"
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingProfile ? "Menyimpan..." : "Simpan Perubahan Profil"}
                </span>
              </button>
            </form>

            {/* 2. PIN Pemilik & Saklar Mode Kasir */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-base text-[#071A33]">
                  <KeyRound className="w-5 h-5 text-[#1457D9]" />
                  <h2>PIN Pemilik & Kunci Mode Kasir</h2>
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    hasPin
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {hasPin ? "PIN Aktif" : "PIN Belum Diatur"}
                </span>
              </div>

              <p className="text-xs text-slate-600">
                Gunakan PIN 4-digit untuk melindungi pengaturan toko saat perangkat dipakai bersama anggota keluarga atau karyawan warung.{" "}
                {session.isDemo && "(PIN bawaan akun demo: 1234)"}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <form onSubmit={handleSetPin} className="flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    pattern="\d{4}"
                    required
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="PIN baru (4 angka)"
                    className="w-44 min-h-[48px] px-3 rounded-xl border border-slate-300 font-bold tracking-widest"
                  />
                  <button
                    type="submit"
                    disabled={savingPin}
                    className="min-h-[48px] px-4 rounded-xl bg-[#071A33] text-white text-sm font-bold"
                  >
                    {savingPin ? "Menyimpan..." : "Simpan PIN"}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={handleActivateStaffLock}
                  className="min-h-[48px] px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-sm font-bold flex items-center gap-2"
                >
                  <Lock className="w-4 h-4 text-amber-700" />
                  <span>Kunci ke Mode Kasir</span>
                </button>
              </div>
            </div>

            {/* 3. Reset Data Demo (Khusus Sesi Demo) */}
            {session.isDemo && (
              <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <h2 className="font-bold text-base text-[#071A33]">
                  Reset Data Demo Warung Bu Sari
                </h2>
                <p className="text-sm text-slate-600">
                  Kembalikan seluruh katalog barang, saldo kasbon pelanggan, dan riwayat transaksi 30 hari ke kondisi awal sebelum pengujian atau perekaman demo.
                </p>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  disabled={resetting}
                  className="min-h-[48px] px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#071A33] font-bold flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    {resetting ? "Mereset Data..." : "Reset Data Demo"}
                  </span>
                </button>
              </div>
            )}
          </>
        )}

        {/* 4. Ringkasan Tata Kelola Keamanan Usaha */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <div className="flex items-center gap-2 text-[#1457D9] font-bold">
            <ShieldCheck className="w-5 h-5" />
            <h2>Perlindungan Privasi & Keamanan Data Usaha</h2>
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-5">
            <li>
              <strong>Isolasi Data Multi-Tenant:</strong> Seluruh permintaan data dikunci pada ID toko (<code>{session.shopId.slice(-6)}</code>) dari sesi cookie <code>httpOnly</code>. Percobaan akses ID milik toko lain dikembalikan sebagai <code>404 Not Found</code>.
            </li>
            <li>
              <strong>Pemisahan PII dari Layanan AI:</strong> Nomor WhatsApp dan identitas pribadi pelanggan tidak pernah dikirim ke server AI; model bahasa hanya menerima transkrip ucapan dan daftar nama barang.
            </li>
            <li>
              <strong>Konfirmasi Wajib & Anti-Duplikasi:</strong> Perubahan stok dan buku besar kasbon hanya terjadi setelah konfirmasi manual pemilik dengan kunci transaksi unik (<code>idempotencyKey</code>).
            </li>
          </ul>
        </div>

        {/* 5. Tombol Keluar */}
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-[48px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar dari Akun</span>
        </button>
      </div>
    </AppShell>
  );
}