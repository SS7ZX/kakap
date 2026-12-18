import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { hasAtMostTwoDecimalPlaces } from "@/lib/money";
import { mapFinancialRpcError } from "@/lib/supabase/financial-rpc-error";

const SaveTransactionSchema = z.object({
  type: z.enum(["sale", "sale_credit", "restock"]),
  items: z.array(z.object({
    productId: z.string().uuid().nullable().optional(),
    name: z.string().min(1).max(80),
    qty: z.number().finite().positive().max(100000)
      .refine(hasAtMostTwoDecimalPlaces, "Qty maksimal 2 desimal"),
    unitPrice: z.number().int().nonnegative().max(100000000),
    unitCost: z.number().int().nonnegative().max(100000000).optional(),
  })).max(100).min(1),
  customerId: z.string().uuid().nullable().optional(),
  customerName: z.string().max(80).nullable().optional(),
  paidAmount: z.number().int().nonnegative().max(100000000).optional(),
  source: z.enum(["voice", "typed"]).default("voice"),
  rawTranscript: z.string().max(500).default(""),
  parserSource: z.enum(["gemini", "rule_fallback"]).default("gemini"),
  wasEdited: z.boolean().default(false),
  durationMs: z.number().int().nonnegative().max(600000).default(4000),
  idempotencyKey: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah." }, { status: 401 });
  }
  const body = await readJsonBody(req);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = SaveTransactionSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data transaksi tidak valid" },
      { status: 400 }
    );
  }
  if (parsed.data.type === "restock" && !(await getOwnerMode(session.shopId))) {
    return NextResponse.json(
      { error: "Kulakan hanya tersedia dalam mode pemilik." },
      { status: 403 }
    );
  }

  const supabase = createAdminClient();
  const requestFingerprint = createHash("sha256")
    .update(JSON.stringify(parsed.data))
    .digest("hex");
  const { data, error } = await supabase.rpc("create_transaction_atomic", {
    p_shop_id: session.shopId,
    p_type: parsed.data.type,
    p_items: parsed.data.items.map((item) => ({
      productId: item.productId ?? null,
      name: item.name.trim(),
      qty: item.qty,
      unitPrice: item.unitPrice,
    })),
    p_customer_id: parsed.data.customerId ?? null,
    p_customer_name: parsed.data.customerName?.trim() || null,
    p_paid_amount: parsed.data.paidAmount ?? null,
    p_source: parsed.data.source,
    p_raw_transcript: parsed.data.rawTranscript,
    p_parser_source: parsed.data.parserSource,
    p_was_edited: parsed.data.wasEdited,
    p_duration_ms: parsed.data.durationMs,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_request_fingerprint: requestFingerprint,
  });
  if (error) {
    const mapped = mapFinancialRpcError(error);
    if (mapped.status === 500) {
      console.error("Atomic transaction RPC failed", { code: error.code });
    }
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }

  if (data?.duplicate) {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  return NextResponse.json(
    { ok: true, transaction: data?.transaction },
    { status: 201 }
  );
}
