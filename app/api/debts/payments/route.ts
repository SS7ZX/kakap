import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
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
  const paymentNote = parsed.data.note?.trim() || "Pembayaran kasbon";
  const requestFingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        customerId: parsed.data.customerId ?? null,
        customerName: parsed.data.customerName?.trim().toLowerCase() ?? null,
        amount: parsed.data.amount,
        note: paymentNote,
      })
    )
    .digest("hex");
  const { data: existing, error: existingError } = await supabase
    .from("ledger_entries")
    .select("id,amount,customer_id,request_fingerprint")
    .eq("shop_id", session.shopId)
    .eq("idempotency_key", parsed.data.idempotencyKey)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json(
      { error: "Status pembayaran sebelumnya belum dapat diperiksa." },
      { status: 500 }
    );
  }
  if (existing) {
    if (existing.request_fingerprint !== requestFingerprint) {
      return NextResponse.json(
        { error: "Kunci pembayaran sudah digunakan. Periksa buku kasbon sebelum mencoba lagi." },
        { status: 409 }
      );
    }
    const { data: existingLedger, error: ledgerError } = await supabase
      .from("ledger_entries")
      .select("type,amount")
      .eq("shop_id", session.shopId)
      .eq("customer_id", existing.customer_id);
    if (ledgerError) {
      return NextResponse.json(
        { error: "Saldo kasbon belum dapat direkonsiliasi." },
        { status: 500 }
      );
    }
    const balance = (existingLedger ?? []).reduce(
      (sum, entry) =>
        sum + (entry.type === "debt" ? Number(entry.amount) : -Number(entry.amount)),
      0
    );
    const { error: balanceError } = await supabase
      .from("customers")
      .update({ debt_balance: Math.max(0, balance) })
      .eq("id", existing.customer_id)
      .eq("shop_id", session.shopId);
    if (balanceError) {
      return NextResponse.json(
        { error: "Saldo kasbon belum dapat direkonsiliasi." },
        { status: 500 }
      );
    }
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
  const { data: customer, error: customerError } = await customerQuery.maybeSingle();
  if (customerError) {
    return NextResponse.json({ error: "Pelanggan belum dapat diperiksa." }, { status: 500 });
  }
  if (!customer) {
    return NextResponse.json({ error: "Pelanggan tidak ditemukan di buku kasbon" }, { status: 404 });
  }

  const { data: ledger, error: ledgerError } = await supabase
    .from("ledger_entries")
    .select("type,amount")
    .eq("shop_id", session.shopId)
    .eq("customer_id", customer.id);
  if (ledgerError) {
    return NextResponse.json({ error: "Saldo kasbon belum dapat diperiksa." }, { status: 500 });
  }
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
      note: paymentNote,
      idempotency_key: parsed.data.idempotencyKey,
      request_fingerprint: requestFingerprint,
    });
  if (error) {
    return NextResponse.json(
      { error: "Pembayaran tidak dapat disimpan." },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }
  const { error: balanceError } = await supabase
    .from("customers")
    .update({ debt_balance: Math.max(0, balance - parsed.data.amount) })
    .eq("id", customer.id)
    .eq("shop_id", session.shopId);
  if (balanceError) {
    return NextResponse.json(
      { error: "Pembayaran tercatat, tetapi saldo belum diperbarui. Coba kirim ulang untuk rekonsiliasi." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
