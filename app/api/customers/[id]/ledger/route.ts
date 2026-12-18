import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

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
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(params.get("pageSize") ?? 25)));
  const supabase = createAdminClient();

  const { data: customer } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .eq("shop_id", session.shopId)
    .maybeSingle();
  if (!customer) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { data: entries, count } = await supabase
    .from("ledger_entries")
    .select("*", { count: "exact" })
    .eq("shop_id", session.shopId)
    .eq("customer_id", id)
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  const { data: totals } = await supabase
    .from("ledger_entries")
    .select("type,amount")
    .eq("shop_id", session.shopId)
    .eq("customer_id", id);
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
