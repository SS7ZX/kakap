"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { OwnerPinGate, STAFF_LOCK_KEY } from "@/components/OwnerPinGate";
import { StorefrontQRModal } from "@/components/StorefrontQRModal";
import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";

interface ProductItem {
  _id: string;
  name: string;
  aliases: string[];
  price: number;
  cost?: number;
  stock: number;
  unit: string;
  lowStockThreshold: number;
  isPublic: boolean;
}

interface ProductListInfo {
  total: number;
  totalPages: number;
  lowStockCount: number;
  inventoryValue: number | null;
}

export default function KatalogPage() {
  const router = useRouter();
  const [session, setSession] = useState<{ shopName: string; shopSlug: string; isDemo: boolean } | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "public">("all");
  const [page, setPage] = useState(1);
  const [listInfo, setListInfo] = useState<ProductListInfo>({ total: 0, totalPages: 0, lowStockCount: 0, inventoryValue: null });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [savingProduct, setSavingProduct] = useState(false);
  const [staffLocked, setStaffLocked] = useState(false);
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [form, setForm] = useState({ name: "", price: "", cost: "", stock: "", unit: "pcs", lowStockThreshold: "5", aliases: "", isPublic: true });
  const requestId = useRef(0);

  const loadProducts = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "25",
      search: debouncedSearch,
      filter,
    });
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(`/api/products?${params}`);
      if (response.status === 401) {
        router.push("/login");
        return;
      }
      if (!response.ok) throw new Error("Gagal memuat katalog.");
      const data = await response.json();
      if (currentRequestId !== requestId.current) return;
      const lastPage = Math.max(1, data.totalPages);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setProducts(data.products);
      setListInfo({
        total: data.total,
        totalPages: data.totalPages,
        lowStockCount: data.lowStockCount,
        inventoryValue: data.inventoryValue,
      });
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setLoadError(error instanceof Error ? error.message : "Gagal memuat katalog.");
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [debouncedSearch, filter, page, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    fetch("/api/auth/me").then(async (response) => {
      if (!response.ok) {
        router.push("/login");
        return;
      }
      const data = await response.json();
      setSession(data.session);
    }).catch(() => setLoadError("Gagal memeriksa sesi. Muat ulang halaman."));
  }, [router]);

  useEffect(() => {
    void loadProducts();
    setStaffLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
    const sync = () => {
      setStaffLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
      void loadProducts();
    };
    window.addEventListener("kara-lock-changed", sync);
    return () => window.removeEventListener("kara-lock-changed", sync);
  }, [loadProducts]);

  const openEditor = (product: ProductItem) => {
    if (staffLocked) return;
    setEditing(product);
    setForm({
      name: product.name,
      price: String(product.price),
      cost: String(product.cost),
      stock: String(product.stock),
      unit: product.unit,
      lowStockThreshold: String(product.lowStockThreshold),
      aliases: (product.aliases || []).join(", "),
      isPublic: product.isPublic,
    });
  };

  const mutateProduct = async (
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: Record<string, unknown>
  ) => {
    setLoadError("");
    try {
      const response = await fetch(url, {
        method,
        ...(body
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {}),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        const message =
          data && typeof data.error === "string"
            ? data.error
            : "Perubahan katalog belum berhasil disimpan.";
        setLoadError(message);
        return false;
      }
      return true;
    } catch {
      setLoadError("Koneksi terputus. Perubahan katalog belum berhasil disimpan.");
      return false;
    }
  };

  const saveEditor = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing || staffLocked || savingProduct) return;
    setSavingProduct(true);
    try {
      const saved = await mutateProduct(`/api/products/${editing._id}`, "PATCH", {
        name: form.name,
        aliases: form.aliases.split(",").map((item) => item.trim()).filter(Boolean),
        price: Number(form.price),
        cost: Number(form.cost),
        stock: Number(form.stock),
        unit: form.unit,
        lowStockThreshold: Number(form.lowStockThreshold),
        isPublic: form.isPublic,
      });
      if (saved) {
        setEditing(null);
        void loadProducts();
      }
    } finally {
      setSavingProduct(false);
    }
  };

  const addProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    if (staffLocked || savingProduct) return;
    setSavingProduct(true);
    try {
      const saved = await mutateProduct("/api/products", "POST", {
        name: form.name,
        aliases: form.aliases.split(",").map((item) => item.trim()).filter(Boolean),
        price: Number(form.price),
        cost: Number(form.cost),
        stock: Number(form.stock),
        unit: form.unit,
        lowStockThreshold: Number(form.lowStockThreshold),
        isPublic: form.isPublic,
      });
      if (saved) {
        setEditing(null);
        setForm({ name: "", price: "", cost: "", stock: "", unit: "pcs", lowStockThreshold: "5", aliases: "", isPublic: true });
        void loadProducts();
      }
    } finally {
      setSavingProduct(false);
    }
  };

  const adjustStock = async (product: ProductItem, delta: number) => {
    if (await mutateProduct(`/api/products/${product._id}`, "PATCH", {
      stock: Math.max(0, product.stock + delta),
    })) {
      void loadProducts();
    }
  };

  const deleteProduct = async (id: string) => {
    if (staffLocked) return;
    if (await mutateProduct(`/api/products/${id}`, "DELETE")) {
      void loadProducts();
    }
  };

  const toggleProductVisibility = async (product: ProductItem) => {
    if (await mutateProduct(`/api/products/${product._id}`, "PATCH", {
      isPublic: !product.isPublic,
    })) {
      void loadProducts();
    }
  };

  if (!session) return null;

  return (
    <AppShell shopName={session.shopName} isDemo={session.isDemo}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-[#071A33]">Katalog & Stok</h1>
          <StorefrontQRModal shopName={session.shopName} slug={session.shopSlug} />
        </div>

        {staffLocked && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-amber-950">Mode Kasir Aktif</h2>
              <p className="text-sm text-amber-900">HPP, pengeditan harga, dan penghapusan produk dikunci</p>
            </div>
            <OwnerPinGate triggerLabel="Buka Kunci Pemilik" />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Total Jenis Barang</p><p className="text-xl font-extrabold tabular-nums">{listInfo.total.toLocaleString("id-ID")}</p></div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Stok Menipis</p><p className="text-xl font-extrabold text-amber-700 tabular-nums">{listInfo.lowStockCount.toLocaleString("id-ID")}</p></div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Nilai Modal Stok</p><p className="text-xl font-extrabold text-[#1457D9] tabular-nums">{listInfo.inventoryValue === null ? "Terkunci" : `Rp ${listInfo.inventoryValue.toLocaleString("id-ID")}`}</p></div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Cari nama atau alias barang" className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-300" />
          </div>
          <div className="flex flex-wrap gap-2">
            {([["all", "Semua"], ["low", "Stok Menipis"], ["public", "Tampil di Etalase"]] as const).map(([value, label]) => (
              <button key={value} type="button" onClick={() => { setFilter(value); setPage(1); }} className={`min-h-[48px] px-4 rounded-xl text-sm font-bold ${filter === value ? "bg-[#1457D9] text-white" : "border border-slate-300 bg-white"}`}>{label}</button>
            ))}
          </div>
        </div>

        {!staffLocked && (
          <form onSubmit={editing ? saveEditor : addProduct} className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Nama barang" className="col-span-2 min-h-[48px] px-3 rounded-xl border border-slate-300" />
            <input value={form.aliases} onChange={(event) => setForm({ ...form, aliases: event.target.value })} placeholder="Alias, dipisahkan koma" className="col-span-2 min-h-[48px] px-3 rounded-xl border border-slate-300" />
            <input type="number" required value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} placeholder="Harga jual" className="min-h-[48px] px-3 rounded-xl border border-slate-300" />
            <input type="number" required value={form.cost} onChange={(event) => setForm({ ...form, cost: event.target.value })} placeholder="HPP" className="min-h-[48px] px-3 rounded-xl border border-slate-300" />
            <input type="number" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} placeholder="Stok" className="min-h-[48px] px-3 rounded-xl border border-slate-300" />
            <input value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })} placeholder="Satuan" className="min-h-[48px] px-3 rounded-xl border border-slate-300" />
            <button type="submit" disabled={savingProduct} className="col-span-2 sm:col-span-1 min-h-[48px] rounded-xl bg-[#1457D9] text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50"><Plus className="w-4 h-4" />{savingProduct ? "Menyimpan..." : editing ? "Simpan" : "Tambah"}</button>
            {editing && <button type="button" onClick={() => setEditing(null)} className="col-span-2 sm:col-span-1 min-h-[48px] rounded-xl border border-slate-300 font-bold">Batal</button>}
          </form>
        )}

        {loadError && <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800">{loadError} <button type="button" onClick={() => void loadProducts()} className="ml-2 font-bold underline">Coba lagi</button></div>}
        {loading ? (
          <p role="status" className="py-8 text-center text-slate-600">Memuat katalog...</p>
        ) : products.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">
            {search || filter !== "all" ? "Barang tidak ditemukan. Coba ubah pencarian atau filter." : "Belum ada barang di katalog."}
          </p>
        ) : <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {products.map((product) => {
            const low = product.stock <= product.lowStockThreshold;
            const stockRatio = Math.min(
              100,
              Math.round(
                (product.stock / Math.max(product.lowStockThreshold * 2, 1)) * 100
              )
            );
            return (
              <div key={product._id} className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><h2 className="font-extrabold">{product.name}</h2>{low && <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2 py-1 rounded-full">Menipis</span>}</div>
                    <p className="font-bold text-[#1457D9] tabular-nums">Rp {product.price.toLocaleString("id-ID")} / {product.unit}</p>
                    {!staffLocked && (
                      <div className="flex flex-wrap gap-2 mt-1">
                        <p className="text-xs text-slate-500">Modal Rp {(product.cost ?? 0).toLocaleString("id-ID")}</p>
                        <span className="text-xs font-bold px-2 py-1 rounded-full bg-emerald-50 text-emerald-700">Untung Rp {(product.price - (product.cost ?? 0)).toLocaleString("id-ID")}/unit</span>
                      </div>
                    )}
                  </div>
                  <button type="button" disabled={staffLocked} onClick={() => openEditor(product)} className="min-w-[48px] min-h-[48px] px-3 rounded-xl border border-slate-300 flex items-center gap-2 disabled:opacity-50"><Pencil className="w-4 h-4" /><span className="text-xs font-bold">Ubah</span></button>
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-500 mb-1"><span>Stok</span><span className="tabular-nums">{product.stock} / ambang {product.lowStockThreshold}</span></div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div style={{ width: `${stockRatio}%` }} className={`h-full ${low ? "bg-amber-500" : "bg-[#1457D9]"}`} /></div>
                </div>
                {!staffLocked && <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => adjustStock(product, -1)} className="w-12 h-12 rounded-xl border border-slate-300 font-bold">-</button>
                    <span className="min-w-[44px] text-center font-extrabold tabular-nums">{product.stock}</span>
                    <button type="button" onClick={() => adjustStock(product, 1)} className="w-12 h-12 rounded-xl border border-slate-300 font-bold">+</button>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" onClick={() => void toggleProductVisibility(product)} className="min-h-[48px] px-3 rounded-xl border border-slate-300 flex items-center gap-2">{product.isPublic ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}<span className="text-xs font-bold">{product.isPublic ? "Etalase" : "Sembunyikan"}</span></button>
                    <button type="button" onClick={() => deleteProduct(product._id)} className="min-h-[48px] px-3 rounded-xl text-rose-700 border border-slate-300 flex items-center gap-2"><Trash2 className="w-4 h-4" /><span className="text-xs font-bold">Hapus</span></button>
                  </div>
                </div>}
              </div>
            );
          })}
        </div>}
        {!loading && listInfo.totalPages > 1 && <nav aria-label="Halaman katalog" className="flex items-center justify-center gap-3">
          <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="min-h-[48px] px-4 rounded-xl border border-slate-300 disabled:opacity-50">Sebelumnya</button>
          <span aria-live="polite" className="text-sm text-slate-600">Halaman {page} dari {listInfo.totalPages}</span>
          <button type="button" disabled={page >= listInfo.totalPages} onClick={() => setPage((current) => current + 1)} className="min-h-[48px] px-4 rounded-xl border border-slate-300 disabled:opacity-50">Berikutnya</button>
        </nav>}
      </div>
    </AppShell>
  );
}
