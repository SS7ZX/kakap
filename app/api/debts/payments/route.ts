import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";

const DebtPaymentSchema = z.object({
  customerId: z.string().uuid().optional(),
  customerName: z.string().optional(),
  amount: z.number().int().positive().max(100000000),
  note: z.string().max(200).optional(),
  idempotencyKey: z.string().min(8).max(100),
}).refine(
  (value) => Boolean(value.customerName?.trim()) || Boolean(value.customerId),
  { message: "Pilih pelanggan yang membayar.", path: ["customerId"] }
);

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }
  const body = await readJsonBody(req);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = DebtPaymentSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data pembayaran tidak valid" },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("ledger_entries")
    .select("id,amount,customer_id")
    .eq("shop_id", session.shopId)
    .eq("idempotency_key", parsed.data.idempotencyKey)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  let customerQuery = supabase
    .from("customers")
    .select("id,name,debt_balance")
    .eq("shop_id", session.shopId);
  if (parsed.data.customerId) {
    customerQuery = customerQuery.eq("id", parsed.data.customerId);
  } else {
    customerQuery = customerQuery.ilike("name", parsed.data.customerName!.trim());
  }
  const { data: customer } = await customerQuery.maybeSingle();
  if (!customer) {
    return NextResponse.json({ error: "Pelanggan tidak ditemukan di buku kasbon" }, { status: 404 });
  }

  const { data: ledger } = await supabase
    .from("ledger_entries")
    .select("type,amount")
    .eq("shop_id", session.shopId)
    .eq("customer_id", customer.id);
  const balance = (ledger ?? []).reduce(
    (sum, entry) =>
      sum + (entry.type === "debt" ? Number(entry.amount) : -Number(entry.amount)),
    0
  );
  if (parsed.data.amount > Math.max(0, balance)) {
    return NextResponse.json(
      { error: "Nominal pembayaran melebihi saldo kasbon." },
      { status: 400 }
    );
  }

  const { error } = await supabase
    .from("ledger_entries")
    .insert({
      shop_id: session.shopId,
      customer_id: customer.id,
      type: "payment",
      amount: parsed.data.amount,
      note: parsed.data.note || "Pembayaran kasbon",
      idempotency_key: parsed.data.idempotencyKey,
    });
  if (error) {
    return NextResponse.json(
      { error: "Pembayaran tidak dapat disimpan." },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }
  await supabase
    .from("customers")
    .update({ debt_balance: Math.max(0, balance - parsed.data.amount) })
    .eq("id", customer.id)
    .eq("shop_id", session.shopId);

  return NextResponse.json({ ok: true });
}
