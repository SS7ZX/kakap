import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { calculateLineTotal, hasAtMostTwoDecimalPlaces, MAX_TRANSACTION_TOTAL } from "@/lib/money";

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
  durationMs: z.number().nonnegative().default(4000),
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
  const { data: existing, error: existingError } = await supabase
    .from("transactions")
    .select("request_fingerprint")
    .eq("shop_id", session.shopId)
    .eq("idempotency_key", parsed.data.idempotencyKey)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json(
      { error: "Status transaksi sebelumnya belum dapat diperiksa." },
      { status: 500 }
    );
  }
  if (existing) {
    if (existing.request_fingerprint !== requestFingerprint) {
      return NextResponse.json(
        { error: "Kunci transaksi sudah digunakan. Periksa riwayat sebelum mencoba lagi." },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, duplicate: true });
  }

  let customerId: string | null = parsed.data.customerId ?? null;
  if (customerId) {
    const { data: customer, error: customerError } = await supabase
      .from("customers")
      .select("id")
      .eq("id", customerId)
      .eq("shop_id", session.shopId)
      .maybeSingle();
    if (customerError) {
      return NextResponse.json(
        { error: "Pelanggan belum dapat diperiksa." },
        { status: 500 }
      );
    }
    if (!customer) {
      return NextResponse.json(
        { error: "Pelanggan tidak ditemukan di toko ini." },
        { status: 404 }
      );
    }
  } else if (parsed.data.customerName?.trim()) {
    const { data: customer, error: customerError } = await supabase
      .from("customers")
      .select("id")
      .eq("shop_id", session.shopId)
      .ilike("name", parsed.data.customerName.trim())
      .maybeSingle();
    if (customerError) {
      return NextResponse.json(
        { error: "Pelanggan belum dapat diperiksa." },
        { status: 500 }
      );
    }
    customerId = customer?.id ?? null;
  }
  if (parsed.data.type === "sale_credit" && !customerId) {
    return NextResponse.json(
      { error: "Pilih pelanggan yang sudah tercatat untuk transaksi kasbon." },
      { status: 400 }
    );
  }

  let computedTotal = 0;
  const processedItems: Array<{
    product_id: string | null;
    name: string;
    qty: number;
    unit_price: number;
    unit_cost: number;
  }> = [];

  for (const item of parsed.data.items) {
    let product = null;
    if (item.productId) {
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("id", item.productId)
        .eq("shop_id", session.shopId)
        .maybeSingle();
      product = data;
    }
    if (!product) {
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("shop_id", session.shopId)
        .ilike("name", item.name.trim())
        .maybeSingle();
      product = data;
    }
    if (!product) {
      if (parsed.data.type !== "restock") {
        return NextResponse.json(
          { error: `Produk "${item.name}" belum ada di katalog dan tidak dapat dijual.` },
          { status: 400 }
        );
      }
      const { data: created, error } = await supabase
        .from("products")
        .insert({
          shop_id: session.shopId,
          name: item.name.trim(),
          aliases: [],
          price: item.unitPrice,
          cost: item.unitPrice,
          stock: item.qty,
          unit: "pcs",
        })
        .select("*")
        .single();
      if (error) {
        return NextResponse.json({ error: "Gagal menambah produk dari kulakan." }, { status: 400 });
      }
      product = created;
    } else if (parsed.data.type === "restock") {
      await supabase
        .from("products")
        .update({
          stock: Number(product.stock) + item.qty,
          cost: item.unitPrice,
          cost_revision: Number(product.cost_revision) + 1,
        })
        .eq("id", product.id)
        .eq("shop_id", session.shopId);
    } else {
      if (Number(product.stock) < item.qty) {
        return NextResponse.json(
          { error: `Stok ${product.name} tidak cukup. Tersedia ${product.stock}, diminta ${item.qty}.` },
          { status: 400 }
        );
      }
      await supabase
        .from("products")
        .update({ stock: Number(product.stock) - item.qty })
        .eq("id", product.id)
        .eq("shop_id", session.shopId);
    }

    const unitPrice =
      parsed.data.type === "restock" ? item.unitPrice : Number(product.price);
    const unitCost =
      parsed.data.type === "restock" ? item.unitPrice : Number(product.cost);
    const lineTotal = calculateLineTotal(item.qty, unitPrice);
    computedTotal += lineTotal;
    if (!Number.isSafeInteger(computedTotal) || computedTotal > MAX_TRANSACTION_TOTAL) {
      return NextResponse.json(
        { error: "Total transaksi melebihi batas yang diperbolehkan." },
        { status: 400 }
      );
    }
    processedItems.push({
      product_id: product.id,
      name: product.name,
      qty: item.qty,
      unit_price: unitPrice,
      unit_cost: unitCost,
    });
  }

  const paidAmount =
    parsed.data.paidAmount ??
    (parsed.data.type === "sale" ? computedTotal : 0);
  const { data: transaction, error } = await supabase
    .from("transactions")
    .insert({
      shop_id: session.shopId,
      type: parsed.data.type,
      total: computedTotal,
      customer_id: customerId,
      customer_name: parsed.data.customerName ?? null,
      paid_amount: paidAmount,
      source: parsed.data.source,
      raw_transcript: parsed.data.rawTranscript,
      parser_source: parsed.data.parserSource,
      was_edited: parsed.data.wasEdited,
      duration_ms: parsed.data.durationMs,
      idempotency_key: parsed.data.idempotencyKey,
      request_fingerprint: requestFingerprint,
    })
    .select("*")
    .single();
  if (error) {
    return NextResponse.json(
      { error: "Transaksi tidak dapat disimpan." },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }

  const { error: itemsError } = await supabase
    .from("transaction_items")
    .insert(processedItems.map((item) => ({
      ...item,
      transaction_id: transaction.id,
    })));
  if (itemsError) {
    return NextResponse.json({ error: "Item transaksi gagal disimpan." }, { status: 500 });
  }

  if (parsed.data.type === "sale_credit" && customerId) {
    const remainingDebt = Math.max(0, computedTotal - paidAmount);
    if (remainingDebt > 0) {
      await supabase.from("ledger_entries").insert({
        shop_id: session.shopId,
        customer_id: customerId,
        type: "debt",
        amount: remainingDebt,
        transaction_id: transaction.id,
        note: "Kasbon transaksi",
        idempotency_key: `tx:${parsed.data.idempotencyKey}`,
      });
      const { data: customer } = await supabase
        .from("customers")
        .select("debt_balance")
        .eq("id", customerId)
        .eq("shop_id", session.shopId)
        .maybeSingle();
      if (customer) {
        await supabase
          .from("customers")
          .update({ debt_balance: Number(customer.debt_balance) + remainingDebt })
          .eq("id", customerId)
          .eq("shop_id", session.shopId);
      }
    }
  }

  return NextResponse.json({ ok: true, transaction }, { status: 201 });
}
