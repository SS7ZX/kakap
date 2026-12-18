import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { mapFinancialRpcError } from "@/lib/supabase/financial-rpc-error";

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
  const { data, error } = await supabase.rpc("record_debt_payment_atomic", {
    p_shop_id: session.shopId,
    p_customer_id: parsed.data.customerId ?? null,
    p_customer_name: parsed.data.customerName?.trim() || null,
    p_amount: parsed.data.amount,
    p_note: paymentNote,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_request_fingerprint: requestFingerprint,
  });
  if (error) {
    const mapped = mapFinancialRpcError(error);
    if (mapped.status === 500) {
      console.error("Atomic debt payment RPC failed", { code: error.code });
    }
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  if (data?.duplicate) {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  return NextResponse.json({ ok: true });
}
