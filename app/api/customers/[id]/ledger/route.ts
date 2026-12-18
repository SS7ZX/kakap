import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/supabase/pagination";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const { id } = await context.params;
  const idCheck = z.string().uuid().safeParse(id);
  if (!idCheck.success) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const params = new URL(req.url).searchParams;
  const page = Number(params.get("page") ?? 1);
  const pageSize = Number(params.get("pageSize") ?? 25);
  if (
    !Number.isSafeInteger(page) || page < 1 ||
    !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100
  ) {
    return NextResponse.json({ error: "Parameter halaman tidak valid" }, { status: 400 });
  }
  const supabase = createAdminClient();

  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .eq("shop_id", session.shopId)
    .maybeSingle();
  if (customerError) {
    console.error("Customer ledger lookup failed", customerError.code);
    return NextResponse.json({ error: "Gagal memuat pelanggan." }, { status: 500 });
  }
  if (!customer) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { data: entries, count, error: entriesError } = await supabase
    .from("ledger_entries")
    .select("*", { count: "exact" })
    .eq("shop_id", session.shopId)
    .eq("customer_id", id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (entriesError) {
    console.error("Customer ledger entries query failed", entriesError.code);
    return NextResponse.json({ error: "Gagal memuat riwayat piutang." }, { status: 500 });
  }

  const { data: totals, error: totalsError } = await fetchAllPages((from, to) =>
    supabase
      .from("ledger_entries")
      .select("type,amount")
      .eq("shop_id", session.shopId)
      .eq("customer_id", id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to)
  );
  if (totalsError) {
    console.error("Customer ledger balance query failed", totalsError.code);
    return NextResponse.json({ error: "Gagal menghitung saldo piutang." }, { status: 500 });
  }
  const balance = (totals ?? []).reduce(
    (sum, entry) =>
      sum + (entry.type === "debt" ? Number(entry.amount) : -Number(entry.amount)),
    0
  );

  return NextResponse.json({
    customer,
    balance,
    entries: entries ?? [],
    page,
    pageSize,
    total: count ?? 0,
    totalPages: Math.ceil((count ?? 0) / pageSize),
  });
}
