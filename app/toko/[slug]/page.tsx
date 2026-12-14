"use client";

import { useEffect, useState, use } from "react";
import {
  ShoppingBag,
  Plus,
  Minus,
  MessageCircle,
  Store,
  Search,
} from "lucide-react";

interface PublicProduct {
  _id: string;
  name: string;
  price: number;
  stock: number;
  unit: string;
}

interface PublicShop {
  name: string;
  slug: string;
  tagline: string;
  whatsappNumber?: string;
}

export default function PublicStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [buyerName, setBuyerName] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [availabilityFilter, setAvailabilityFilter] = useState<"all" | "available">("all");

  useEffect(() => {
    fetch(`/api/storefront/${slug}`)
      .then(async (res) => {
        if (!res.ok) {
          setNotFound(true);
          return;
        }
        const data = await res.json();
        setShop(data.shop);
        setProducts(data.products);
      })
      .catch(() => setNotFound(true));
  }, [slug]);

  useEffect(() => {
    const saved = localStorage.getItem(`kara_storefront_cart_${slug}`);
    if (saved) {
      try {
        setCart(JSON.parse(saved));
      } catch {
        localStorage.removeItem(`kara_storefront_cart_${slug}`);
      }
    }
  }, [slug]);

  useEffect(() => {
    localStorage.setItem(
      `kara_storefront_cart_${slug}`,
      JSON.stringify(cart)
    );
  }, [cart, slug]);

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center bg-[#F8FAFC]">
        <div className="max-w-sm space-y-2">
          <h1 className="text-xl font-extrabold text-[#0F2942]">
            Etalase Warung Tidak Ditemukan
          </h1>
          <p className="text-sm text-slate-600">
            Periksa kembali tautan atau kode QR warung yang Anda pindai.
          </p>
        </div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Memuat katalog warung...
      </div>
    );
  }

  const updateCart = (id: string, delta: number, maxStock: number) => {
    setCart((prev) => {
      const nextQty = Math.min(maxStock, Math.max(0, (prev[id] || 0) + delta));
      const copy = { ...prev };
      if (nextQty === 0) delete copy[id];
      else copy[id] = nextQty;
      return copy;
    });
  };

  const filteredProducts = products.filter((p) => {
    const matchesSearch = p.name
      .toLowerCase()
      .includes(searchQuery.toLowerCase().trim());
    const matchesAvailability =
      availabilityFilter === "all" || p.stock > 0;
    return matchesSearch && matchesAvailability;
  });

  const selectedItems = products
    .filter((p) => (cart[p._id] || 0) > 0)
    .map((p) => ({
      ...p,
      qty: cart[p._id],
      subtotal: p.price * cart[p._id],
    }));

  const grandTotal = selectedItems.reduce((sum, i) => sum + i.subtotal, 0);

  const handleOrderWhatsApp = () => {
    const lines = selectedItems.map(
      (i) =>
        `- ${i.name} (${i.qty} ${i.unit}) = Rp ${i.subtotal.toLocaleString("id-ID")}`
    );
    const noteSection = orderNote.trim()
      ? `\nCatatan: ${orderNote.trim()}`
      : "";
    const message = `Halo ${shop.name}, saya${
      buyerName.trim() ? ` (${buyerName.trim()})` : ""
    } ingin memesan:\n${lines.join("\n")}${noteSection}\n\n*Total: Rp ${grandTotal.toLocaleString(
      "id-ID"
    )}*\nTerima kasih!`;

    const phone = (shop.whatsappNumber || "").replace(/\D/g, "");
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const buildOrderDetails = () =>
    [
      `Pesanan ${shop?.name || "warung"}`,
      ...selectedItems.map(
        (item) =>
          `- ${item.name} (${item.qty} ${item.unit}) Rp ${item.subtotal.toLocaleString("id-ID")}`
      ),
      buyerName.trim() ? `Nama pemesan: ${buyerName.trim()}` : "",
      orderNote.trim() ? `Catatan: ${orderNote.trim()}` : "",
      `Total: Rp ${grandTotal.toLocaleString("id-ID")}`,
    ]
      .filter(Boolean)
      .join("\n");

  const copyOrderDetails = async () => {
    await navigator.clipboard.writeText(buildOrderDetails());
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F2942] pb-36">
      <header className="bg-[#0F2942] text-white px-4 py-6">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#0D9488] flex items-center justify-center shrink-0">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold">{shop.name}</h1>
            <p className="text-xs sm:text-sm text-slate-300">{shop.tagline}</p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-base">Daftar Menu & Barang Tersedia</h2>
          <span className="text-xs bg-teal-50 text-[#0D9488] font-bold px-2.5 py-1 rounded-full">
            Stok Terkini
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari menu atau barang..."
            className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAvailabilityFilter("all")} className={`min-h-[48px] px-4 rounded-xl text-sm font-bold ${availabilityFilter === "all" ? "bg-[#0D9488] text-white" : "bg-white border border-slate-300"}`}>Semua Menu</button>
          <button type="button" onClick={() => setAvailabilityFilter("available")} className={`min-h-[48px] px-4 rounded-xl text-sm font-bold ${availabilityFilter === "available" ? "bg-[#0D9488] text-white" : "bg-white border border-slate-300"}`}>Tersedia Sekarang</button>
          {selectedItems.length > 0 && (
            <button type="button" onClick={() => { setCart({}); localStorage.removeItem(`kara_storefront_cart_${slug}`); }} className="min-h-[48px] px-4 rounded-xl border border-rose-300 text-rose-700 text-sm font-bold">Kosongkan Keranjang</button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredProducts.map((p) => {
            const qty = cart[p._id] || 0;
            const outOfStock = p.stock <= 0;
            return (
              <div
                key={p._id}
                className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center justify-between gap-3"
              >
                <div>
                  <h3 className="font-bold text-[#0F2942]">{p.name}</h3>
                  <p className="text-sm font-extrabold text-[#0D9488]">
                    Rp {p.price.toLocaleString("id-ID")}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      / {p.unit}
                    </span>
                  </p>
                  <span className={`inline-flex mt-1.5 text-xs font-bold px-2 py-1 rounded-full ${outOfStock ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>
                    {outOfStock ? "Stok Habis" : `Tersedia ${p.stock} ${p.unit}`}
                  </span>
                </div>

                {!outOfStock && (
                  <div className="flex items-center gap-2">
                    {qty > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateCart(p._id, -1, p.stock)}
                          aria-label={`Kurangi ${p.name}`}
                          className="w-11 h-11 rounded-xl border border-slate-300 flex items-center justify-center"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="font-extrabold min-w-[20px] text-center">
                          {qty}
                        </span>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => updateCart(p._id, 1, p.stock)}
                      aria-label={`Tambah ${p.name}`}
                      className="w-11 h-11 rounded-xl bg-[#0D9488] text-white flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>

      {selectedItems.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 p-4 shadow-lg">
          <div className="max-w-2xl mx-auto space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Nama pemesan (opsional)"
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Catatan (misal: bungkus / pedas)"
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={copyOrderDetails}
                className="w-full min-h-[48px] px-5 rounded-xl border border-slate-300 bg-white text-[#0F2942] font-bold"
              >
                Salin Rincian Pesanan
              </button>
              <button
                type="button"
                onClick={handleOrderWhatsApp}
                className="w-full min-h-[48px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  Kirim Pesanan via WA - Rp {grandTotal.toLocaleString("id-ID")}
                </span>
                <MessageCircle className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}