import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";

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
  const body = await readJsonBody(req, 16 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = VoidSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json({ error: "Alasan koreksi wajib diisi" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: tx } = await supabase
    .from("transactions")
    .select("*,transaction_items(*)")
    .eq("id", id)
    .eq("shop_id", session.shopId)
    .is("voided_at", null)
    .maybeSingle();
  if (!tx) {
    return NextResponse.json(
      { error: "Transaksi tidak ditemukan atau sudah dikoreksi." },
      { status: 404 }
    );
  }

  const { error: voidError } = await supabase
    .from("transactions")
    .update({ voided_at: new Date().toISOString(), void_reason: parsed.data.reason })
    .eq("id", id)
    .eq("shop_id", session.shopId);
  if (voidError) {
    return NextResponse.json({ error: "Transaksi tidak dapat dikoreksi." }, { status: 500 });
  }

  for (const item of tx.transaction_items ?? []) {
    if (!item.product_id) continue;
    const { data: product } = await supabase
      .from("products")
      .select("stock,cost,cost_revision")
      .eq("id", item.product_id)
      .eq("shop_id", session.shopId)
      .maybeSingle();
    if (!product) continue;
    let stock = Number(product.stock);
    if (tx.type === "restock") {
      stock = Math.max(0, stock - Number(item.qty));
    } else {
      stock += Number(item.qty);
    }
    await supabase
      .from("products")
      .update({ stock })
      .eq("id", item.product_id)
      .eq("shop_id", session.shopId);
  }

  if (tx.type === "sale_credit" && tx.customer_id) {
    const remainingDebt = Number(tx.total) - Number(tx.paid_amount);
    if (remainingDebt > 0) {
      const { data: customer } = await supabase
        .from("customers")
        .select("debt_balance")
        .eq("id", tx.customer_id)
        .eq("shop_id", session.shopId)
        .maybeSingle();
      if (customer) {
        const balance = Math.max(0, Number(customer.debt_balance) - remainingDebt);
        await supabase
          .from("customers")
          .update({ debt_balance: balance })
          .eq("id", tx.customer_id)
          .eq("shop_id", session.shopId);
        await supabase.from("ledger_entries").insert({
          shop_id: session.shopId,
          customer_id: tx.customer_id,
          type: "payment",
          amount: remainingDebt,
          transaction_id: tx.id,
          note: `Pembatalan transaksi: ${parsed.data.reason}`,
          idempotency_key: `void:${tx.idempotency_key}`,
        });
      }
    }
  }

  return NextResponse.json({ ok: true });
}
