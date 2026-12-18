import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { fetchAllPages } from "@/lib/supabase/pagination";
import { buildCustomerList } from "@/lib/supabase/customer-list";

const CreateCustomerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phoneMasked: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(30).optional(),
});

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const page = Number(searchParams.get("page") ?? 1);
  const pageSize = Number(searchParams.get("pageSize") ?? 25);
  const search = searchParams.get("search")?.trim().slice(0, 80) ?? "";
  const filterResult = z.enum(["all", "debt", "paid"]).safeParse(
    searchParams.get("filter") ?? "all"
  );
  if (!filterResult.success) {
    return NextResponse.json({ error: "Parameter daftar pelanggan tidak valid" }, { status: 400 });
  }
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) ||
      page > 100000 || pageSize < 1 || pageSize > 100) {
    return NextResponse.json({ error: "Parameter daftar pelanggan tidak valid" }, { status: 400 });
  }
  const supabase = createAdminClient();
  const [
    { data: customers, error: customersError },
    { data: entries, error: entriesError },
  ] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase
        .from("customers")
        .select("id,name,phone_masked,phone")
        .eq("shop_id", session.shopId)
        .order("name", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("ledger_entries")
        .select("id,customer_id,type,amount,note,created_at")
        .eq("shop_id", session.shopId)
        .order("customer_id", { ascending: true })
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
    ),
  ]);
  if (customersError || entriesError) {
    console.error("Customer listing query failed", {
      customers: customersError?.code,
      ledger: entriesError?.code,
    });
    return NextResponse.json({ error: "Gagal mengambil pelanggan." }, { status: 500 });
  }
  return NextResponse.json(
    buildCustomerList(customers ?? [], entries ?? [], {
      page,
      pageSize,
      search,
      filter: filterResult.data,
    })
  );
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }
  const body = await readJsonBody(req);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = CreateCustomerSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data pelanggan tidak valid" },
      { status: 400 }
    );
  }
  const supabase = createAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from("customers")
    .select("*")
    .eq("shop_id", session.shopId)
    .ilike("name", parsed.data.name)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json(
      { error: "Pelanggan belum dapat diperiksa." },
      { status: 500 }
    );
  }
  if (existing) {
    return NextResponse.json({ ok: true, customer: existing });
  }
  const { data, error } = await supabase
    .from("customers")
    .insert({
      shop_id: session.shopId,
      name: parsed.data.name,
      phone_masked: parsed.data.phoneMasked,
      phone: parsed.data.phone,
      debt_balance: 0,
    })
    .select("*")
    .single();
  if (error) {
    return NextResponse.json({ error: "Gagal menambah pelanggan." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, customer: data }, { status: 201 });
}
