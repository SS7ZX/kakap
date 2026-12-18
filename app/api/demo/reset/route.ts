import { NextResponse } from "next/server";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

export async function POST() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!session.isDemo) {
    return NextResponse.json({ error: "Reset hanya tersedia untuk sesi demo." }, { status: 403 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }
  const supabase = createAdminClient();
  const { error: ledgerError } = await supabase
    .from("ledger_entries")
    .delete()
    .eq("shop_id", session.shopId);
  if (ledgerError) {
    console.error("Demo reset ledger deletion failed", { code: ledgerError.code });
    return NextResponse.json({ error: "Data demo tidak dapat direset." }, { status: 500 });
  }
  const { error: transactionsError } = await supabase
    .from("transactions")
    .delete()
    .eq("shop_id", session.shopId);
  if (transactionsError) {
    console.error("Demo reset transaction deletion failed", {
      code: transactionsError.code,
    });
    return NextResponse.json({ error: "Data demo tidak dapat direset." }, { status: 500 });
  }
  const { error: customersError } = await supabase
    .from("customers")
    .delete()
    .eq("shop_id", session.shopId);
  if (customersError) {
    console.error("Demo reset customer deletion failed", {
      code: customersError.code,
    });
    return NextResponse.json({ error: "Data demo tidak dapat direset." }, { status: 500 });
  }
  const { error: productsDeleteError } = await supabase
    .from("products")
    .delete()
    .eq("shop_id", session.shopId);
  if (productsDeleteError) {
    console.error("Demo reset product deletion failed", {
      code: productsDeleteError.code,
    });
    return NextResponse.json({ error: "Data demo tidak dapat direset." }, { status: 500 });
  }
  const { error } = await supabase.from("products").insert([
    { shop_id: session.shopId, name: "Nasi Goreng", aliases: ["nasgor"], price: 15000, cost: 9000, stock: 28, unit: "porsi", is_public: true },
    { shop_id: session.shopId, name: "Mie Goreng", aliases: ["mie"], price: 12000, cost: 7000, stock: 24, unit: "porsi", is_public: true },
    { shop_id: session.shopId, name: "Ayam Goreng", aliases: ["ayam"], price: 14000, cost: 8500, stock: 4, unit: "potong", is_public: true },
    { shop_id: session.shopId, name: "Es Teh", aliases: ["teh es"], price: 5000, cost: 1500, stock: 50, unit: "gelas", is_public: true },
    { shop_id: session.shopId, name: "Gorengan", aliases: ["bakwan"], price: 2000, cost: 1000, stock: 45, unit: "pcs", is_public: true },
  ]);
  if (error) {
    console.error("Demo reset product seeding failed", { code: error.code });
    return NextResponse.json({ error: "Data demo tidak dapat direset." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
