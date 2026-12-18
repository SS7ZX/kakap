import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";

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
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) ||
      pageSize < 1 || pageSize > 100) {
    return NextResponse.json({ error: "Parameter daftar pelanggan tidak valid" }, { status: 400 });
  }
  const supabase = createAdminClient();
  let query = supabase
    .from("customers")
    .select("*, ledger_entries(amount,type)", { count: "exact" })
    .eq("shop_id", session.shopId)
    .order("name", { ascending: true })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (search) query = query.ilike("name", `%${search}%`);
  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Gagal mengambil pelanggan." }, { status: 500 });
  }
  return NextResponse.json({
    customers: data ?? [],
    page,
    pageSize,
    total: count ?? 0,
  });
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
