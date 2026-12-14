"use client";

import { useCallback, useEffect, useState } from "react";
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
  cost: number;
  stock: number;
  unit: string;
  lowStockThreshold: number;
  isPublic: boolean;
}

export default function KatalogPage() {
  const router = useRouter();
  const [session, setSession] = useState<{ shopName: string; shopSlug: string; isDemo: boolean } | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "public">("all");
  const [staffLocked, setStaffLocked] = useState(false);
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [form, setForm] = useState({ name: "", price: "", cost: "", stock: "", unit: "pcs", lowStockThreshold: "5", aliases: "", isPublic: true });

  const loadProducts = useCallback(async () => {
    const me = await fetch("/api/auth/me");
    if (!me.ok) {
      router.push("/login");
      return;
    }
    setSession((await me.json()).session);
    const response = await fetch("/api/products");
    if (response.ok) setProducts((await response.json()).products);
  }, [router]);

  useEffect(() => {
    loadProducts();
    setStaffLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
    const sync = () => setStaffLocked(sessionStorage.getItem(STAFF_LOCK_KEY) === "1");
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

  const saveEditor = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing || staffLocked) return;
    await fetch(`/api/products/${editing._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        aliases: form.aliases.split(",").map((item) => item.trim()).filter(Boolean),
        price: Number(form.price),
        cost: Number(form.cost),
        stock: Number(form.stock),
        unit: form.unit,
        lowStockThreshold: Number(form.lowStockThreshold),
        isPublic: form.isPublic,
      }),
    });
    setEditing(null);
    loadProducts();
  };

  const addProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    if (staffLocked) return;
    await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        aliases: form.aliases.split(",").map((item) => item.trim()).filter(Boolean),
        price: Number(form.price),
        cost: Number(form.cost),
        stock: Number(form.stock),
        unit: form.unit,
        lowStockThreshold: Number(form.lowStockThreshold),
        isPublic: form.isPublic,
      }),
    });
    setEditing(null);
    setForm({ name: "", price: "", cost: "", stock: "", unit: "pcs", lowStockThreshold: "5", aliases: "", isPublic: true });
    loadProducts();
  };

  const adjustStock = async (product: ProductItem, delta: number) => {
    await fetch(`/api/products/${product._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stock: Math.max(0, product.stock + delta) }),
    });
    loadProducts();
  };

  const deleteProduct = async (id: string) => {
    if (staffLocked) return;
    await fetch(`/api/products/${id}`, { method: "DELETE" });
    loadProducts();
  };

  if (!session) return null;

  const lowCount = products.filter((product) => product.stock <= product.lowStockThreshold).length;
  const inventoryValue = products.reduce((sum, product) => sum + product.stock * product.cost, 0);
  const visible = products.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(search.trim().toLowerCase());
    if (filter === "low") return matchesSearch && product.stock <= product.lowStockThreshold;
    if (filter === "public") return matchesSearch && product.isPublic;
    return matchesSearch;
  });

  return (
    <AppShell shopName={session.shopName} isDemo={session.isDemo}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-[#0F2942]">Katalog & Stok</h1>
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
          <div className="bg-white p-4 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Total Jenis Barang</p><p className="text-xl font-extrabold tabular-nums">{products.length}</p></div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Stok Menipis</p><p className="text-xl font-extrabold text-amber-700 tabular-nums">{lowCount}</p></div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200"><p className="text-xs text-slate-500">Nilai Modal Stok</p><p className="text-xl font-extrabold text-[#0D9488] tabular-nums">{staffLocked ? "Terkunci" : `Rp ${inventoryValue.toLocaleString("id-ID")}`}</p></div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama atau alias barang" className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-300" />
          </div>
          <div className="flex flex-wrap gap-2">
            {([["all", "Semua"], ["low", "Stok Menipis"], ["public", "Tampil di Etalase"]] as const).map(([value, label]) => (
              <button key={value} type="button" onClick={() => setFilter(value)} className={`min-h-[48px] px-4 rounded-xl text-sm font-bold ${filter === value ? "bg-[#0D9488] text-white" : "border border-slate-300 bg-white"}`}>{label}</button>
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
            <button type="submit" className="col-span-2 sm:col-span-1 min-h-[48px] rounded-xl bg-[#0D9488] text-white font-bold flex items-center justify-center gap-2"><Plus className="w-4 h-4" />{editing ? "Simpan" : "Tambah"}</button>
            {editing && <button type="button" onClick={() => setEditing(null)} className="col-span-2 sm:col-span-1 min-h-[48px] rounded-xl border border-slate-300 font-bold">Batal</button>}
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visible.map((product) => {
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
                    <p className="font-bold text-[#0D9488] tabular-nums">Rp {product.price.toLocaleString("id-ID")} / {product.unit}</p>
                    {!staffLocked && (
                      <div className="flex flex-wrap gap-2 mt-1">
                        <p className="text-xs text-slate-500">Modal Rp {product.cost.toLocaleString("id-ID")}</p>
                        <span className="text-xs font-bold px-2 py-1 rounded-full bg-emerald-50 text-emerald-700">Untung Rp {(product.price - product.cost).toLocaleString("id-ID")}/unit</span>
                      </div>
                    )}
                  </div>
                  <button type="button" disabled={staffLocked} onClick={() => openEditor(product)} className="min-w-[48px] min-h-[48px] px-3 rounded-xl border border-slate-300 flex items-center gap-2 disabled:opacity-50"><Pencil className="w-4 h-4" /><span className="text-xs font-bold">Ubah</span></button>
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-500 mb-1"><span>Stok</span><span className="tabular-nums">{product.stock} / ambang {product.lowStockThreshold}</span></div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div style={{ width: `${stockRatio}%` }} className={`h-full ${low ? "bg-amber-500" : "bg-[#0D9488]"}`} /></div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => adjustStock(product, -1)} className="w-12 h-12 rounded-xl border border-slate-300 font-bold">-</button>
                    <span className="min-w-[44px] text-center font-extrabold tabular-nums">{product.stock}</span>
                    <button type="button" onClick={() => adjustStock(product, 1)} className="w-12 h-12 rounded-xl border border-slate-300 font-bold">+</button>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={async () => { await fetch(`/api/products/${product._id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPublic: !product.isPublic }) }); loadProducts(); }} className="min-h-[48px] px-3 rounded-xl border border-slate-300 flex items-center gap-2">{product.isPublic ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}<span className="text-xs font-bold">{product.isPublic ? "Etalase" : "Sembunyikan"}</span></button>
                    <button type="button" disabled={staffLocked} onClick={() => deleteProduct(product._id)} className="min-h-[48px] px-3 rounded-xl text-rose-700 border border-slate-300 flex items-center gap-2 disabled:opacity-50"><Trash2 className="w-4 h-4" /><span className="text-xs font-bold">Hapus</span></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
