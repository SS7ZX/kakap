import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { getJakartaDayRange } from "@/lib/date";
import { calculateCloseAmounts } from "@/lib/close-day";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { fetchAllPages } from "@/lib/supabase/pagination";

const CloseDaySchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  openingCash: z.number().int().nonnegative().max(1000000000),
  closingCash: z.number().int().nonnegative().max(1000000000),
  note: z.string().max(200).optional(),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }
  const body = await readJsonBody(req, 16 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = CloseDaySchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json({ error: "Data tutup hari tidak valid" }, { status: 400 });
  }

  let range: ReturnType<typeof getJakartaDayRange>;
  try {
    range = getJakartaDayRange(parsed.data.dateKey);
  } catch {
    return NextResponse.json({ error: "Tanggal tutup hari tidak valid" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from("day_closes")
    .select("*")
    .eq("shop_id", session.shopId)
    .eq("date_key", parsed.data.dateKey)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json(
      { error: "Tutup hari sebelumnya belum dapat diperiksa." },
      { status: 500 }
    );
  }
  if (existing) {
    if (
      Number(existing.opening_cash) !== parsed.data.openingCash ||
      Number(existing.closing_cash) !== parsed.data.closingCash ||
      (existing.note ?? null) !== (parsed.data.note ?? null)
    ) {
      return NextResponse.json(
        { error: "Tutup hari untuk tanggal ini sudah dibuat dengan data berbeda." },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, close: existing, duplicate: true });
  }

  const [
    { data: transactions, error: transactionsError },
    { data: voidedTransactions, error: voidedTransactionsError },
    { data: ledger, error: ledgerError },
  ] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase
        .from("transactions")
        .select("type,total,paid_amount,voided_at")
        .eq("shop_id", session.shopId)
        .gte("created_at", range.start.toISOString())
        .lte("created_at", range.end.toISOString())
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("transactions")
        .select("type,total,paid_amount,voided_at")
        .eq("shop_id", session.shopId)
        .gte("voided_at", range.start.toISOString())
        .lte("voided_at", range.end.toISOString())
        .order("voided_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("ledger_entries")
        .select("type,amount,idempotency_key")
        .eq("shop_id", session.shopId)
        .gte("created_at", range.start.toISOString())
        .lte("created_at", range.end.toISOString())
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
  ]);
  if (transactionsError || voidedTransactionsError || ledgerError) {
    return NextResponse.json(
      { error: "Ringkasan kas belum dapat dihitung." },
      { status: 500 }
    );
  }
  const amounts = calculateCloseAmounts({
    openingCash: parsed.data.openingCash,
    closingCash: parsed.data.closingCash,
    transactions: (transactions ?? []).map((tx) => ({
      type: tx.type,
      total: Number(tx.total),
      paidAmount: Number(tx.paid_amount),
      ...(tx.voided_at ? { voidedAt: new Date(tx.voided_at) } : {}),
    })),
    voidedTransactions: (voidedTransactions ?? []).map((tx) => ({
      type: tx.type,
      total: Number(tx.total),
      paidAmount: Number(tx.paid_amount),
      ...(tx.voided_at ? { voidedAt: new Date(tx.voided_at) } : {}),
    })),
    ledger: (ledger ?? []).map((entry) => ({
      type: entry.type,
      amount: Number(entry.amount),
      idempotencyKey: entry.idempotency_key ?? undefined,
    })),
  });

  const { data: close, error } = await supabase
    .from("day_closes")
    .insert({
      shop_id: session.shopId,
      date_key: parsed.data.dateKey,
      opening_cash: parsed.data.openingCash,
      cash_in: amounts.cashIn,
      cash_out: amounts.cashOut,
      cash_flow_complete: amounts.cashFlowComplete,
      debt_new: amounts.debtNew,
      debt_paid: amounts.debtPaid,
      closing_cash: parsed.data.closingCash,
      difference: amounts.difference,
      note: parsed.data.note,
    })
    .select("*")
    .single();
  if (error) {
    return NextResponse.json(
      { error: "Tutup hari tidak dapat disimpan." },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }
  return NextResponse.json({ ok: true, close });
}
