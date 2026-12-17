"use client";

import { useEffect, useState } from "react";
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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "register") {
      setMode("register");
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { shopName, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal memproses autentikasi.");
        return;
      }
      router.push("/kasir");
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || "Gagal membuka sesi demo.");
        return;
      }
      router.push("/kasir");
    } catch {
      setError("Gagal terhubung ke server.");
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

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm p-3 rounded-xl">
              {error}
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