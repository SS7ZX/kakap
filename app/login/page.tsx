"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mic, ArrowLeft } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [shopName, setShopName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [serviceStatus, setServiceStatus] = useState<
    "checking" | "ready" | "unavailable"
  >("checking");

  const checkService = useCallback(async () => {
    setServiceStatus("checking");
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      setServiceStatus(response.ok ? "ready" : "unavailable");
      if (response.ok) setError(null);
      return response.ok;
    } catch {
      setServiceStatus("unavailable");
      return false;
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "register") {
      setMode("register");
    }
    if (params.get("confirmed") === "1") {
      setNotice("Email berhasil dikonfirmasi. Silakan masuk untuk membuka toko.");
    } else if (params.get("confirmation") === "failed") {
      void checkService().then(() =>
        setError("Tautan konfirmasi tidak valid atau sudah kedaluwarsa. Minta tautan baru.")
      );
      return;
    }
    void checkService();
  }, [checkService]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      if (!(await checkService())) {
        setError(
          "Layanan login dan pendaftaran sedang tidak tersedia. Coba lagi setelah layanan pulih."
        );
        return;
      }

      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { shopName, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error ||
            (res.status === 503
              ? "Layanan sedang tidak tersedia. Coba lagi setelah layanan pulih."
              : res.status === 500
                ? "Server gagal memproses permintaan. Coba lagi atau hubungi pengelola."
                : "Gagal memproses autentikasi.")
        );
        return;
      }
      if (data?.requiresEmailConfirmation) {
        setMode("login");
        setNotice("Akun dibuat. Periksa email untuk mengonfirmasi alamat sebelum masuk.");
        return;
      }
      router.push("/kasir");
    } catch {
      setServiceStatus("unavailable");
      setError("Tidak dapat menghubungi server. Periksa koneksi internet lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      if (!(await checkService())) {
        setError(
          "Layanan demo sedang tidak tersedia karena server belum siap. Coba lagi setelah layanan pulih."
        );
        return;
      }

      const res = await fetch("/api/auth/demo", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || "Gagal membuka sesi demo.");
        return;
      }
      router.push("/kasir");
    } catch {
      setServiceStatus("unavailable");
      setError("Tidak dapat menghubungi server. Periksa koneksi internet lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center px-4 py-8">
      <div className="max-w-md w-full mx-auto space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#071A33]"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Beranda
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <Image src="/logo-full.png" alt="KaKap" width={1937} height={647} className="h-14 w-auto" priority />
          <div>
            <h1 className="text-2xl font-extrabold text-[#071A33]">
              {mode === "login" ? "Masuk ke KaKap" : "Daftarkan Warung Anda"}
            </h1>
            <p className="text-sm text-slate-600">
              KaKap (Kasir Lengkap) - Catat penjualan, stok, dan kasbon
            </p>
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={loading}
            className="w-full min-h-[50px] rounded-xl bg-[#1457D9] hover:bg-[#0B46B5] text-white font-bold flex items-center justify-center gap-2 transition"
          >
            <Mic className="w-5 h-5" />
            <span>Masuk sebagai Demo (1 Klik)</span>
          </button>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-xs text-slate-600 font-semibold">
              ATAU AKUN WARUNG
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {serviceStatus === "unavailable" && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
            >
              <p className="font-bold">Layanan akun sedang tidak tersedia</p>
              <p className="mt-1">
                Login, pendaftaran, dan demo membutuhkan Supabase Auth dan
                database Postgres. Ini bukan kesalahan kata sandi. Pengelola
                perlu memeriksa variabel Supabase URL dan publishable key.
              </p>
              <button
                type="button"
                onClick={() => void checkService()}
                disabled={loading}
                className="mt-2 min-h-[40px] rounded-lg border border-amber-400 bg-white px-3 font-bold disabled:opacity-60"
              >
                Cek layanan lagi
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              aria-live="assertive"
              className="bg-rose-50 border border-rose-200 text-rose-800 text-sm p-3 rounded-xl"
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900"
            >
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "register" && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Warung / Usaha
                </label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Contoh: Warung Berkah"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pemilik@warung.id"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Kata Sandi
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#071A33] text-white font-bold hover:bg-slate-800 transition"
            >
              {loading
                ? "Memproses..."
                : mode === "login"
                  ? "Masuk"
                  : "Daftar Sekarang"}
            </button>
          </form>

          <p className="text-center text-sm text-slate-600">
            {mode === "login" ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
            <button
              type="button"
              onClick={() => setMode(mode === "login" ? "register" : "login")}
              className="font-bold text-[#1457D9] hover:underline"
            >
              {mode === "login" ? "Daftar di sini" : "Masuk"}
            </button>
          </p>
        </div>
      </div>
    </main>
  );
}