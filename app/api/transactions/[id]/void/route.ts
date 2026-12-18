import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { mapFinancialRpcError } from "@/lib/supabase/financial-rpc-error";

const VoidSchema = z.object({
  reason: z.string().trim().min(1).max(200),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
  }
  const body = await readJsonBody(req, 16 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = VoidSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json({ error: "Alasan koreksi wajib diisi" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: transaction, error: transactionError } = await supabase
    .from("transactions")
    .select("type,total,paid_amount")
    .eq("id", id)
    .eq("shop_id", session.shopId)
    .maybeSingle();
  if (transactionError) {
    console.error("Transaction lookup before atomic void failed", {
      code: transactionError.code,
    });
    return NextResponse.json(
      { error: "Transaksi belum dapat diperiksa." },
      { status: 500 }
    );
  }
  if (!transaction) {
    return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
  }
  const isRestock = transaction.type === "restock";
  const cashOutReversal = isRestock ? 0 : Number(transaction.paid_amount);
  const cashInReversal = isRestock
    ? Number(transaction.paid_amount) > 0
      ? Number(transaction.paid_amount)
      : Number(transaction.total)
    : 0;

  const { data, error } = await supabase.rpc("void_transaction_atomic", {
    p_shop_id: session.shopId,
    p_transaction_id: id,
    p_reason: parsed.data.reason,
  });
  if (error) {
    const mapped = mapFinancialRpcError(error);
    if (mapped.status === 500) {
      console.error("Atomic transaction void RPC failed", { code: error.code });
    }
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  if (data?.duplicate) {
    return NextResponse.json({ ok: true, duplicate: true, cashOutReversal, cashInReversal });
  }
  return NextResponse.json({ ok: true, cashOutReversal, cashInReversal });
}
