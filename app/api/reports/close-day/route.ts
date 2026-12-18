import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { getJakartaDayRange } from "@/lib/date";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";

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
    { data: ledger, error: ledgerError },
  ] = await Promise.all([
    supabase
      .from("transactions")
      .select("type,total,paid_amount,voided_at")
      .eq("shop_id", session.shopId)
      .gte("created_at", range.start.toISOString())
      .lte("created_at", range.end.toISOString()),
    supabase
      .from("ledger_entries")
      .select("type,amount")
      .eq("shop_id", session.shopId)
      .gte("created_at", range.start.toISOString())
      .lte("created_at", range.end.toISOString()),
  ]);
  if (transactionsError || ledgerError) {
    return NextResponse.json(
      { error: "Ringkasan kas belum dapat dihitung." },
      { status: 500 }
    );
  }
  const active = (transactions ?? []).filter((tx) => !tx.voided_at);
  const cashIn = active
    .filter((tx) => tx.type !== "restock")
    .reduce((sum, tx) => sum + Number(tx.paid_amount), 0);
  const cashOut = active
    .filter((tx) => tx.type === "restock")
    .reduce((sum, tx) => sum + Number(tx.total), 0);
  const debtNew = (ledger ?? [])
    .filter((entry) => entry.type === "debt")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const debtPaid = (ledger ?? [])
    .filter((entry) => entry.type === "payment")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const closingCash =
    parsed.data.openingCash + cashIn - cashOut + debtPaid;
  const difference = parsed.data.closingCash - closingCash;

  const { data: close, error } = await supabase
    .from("day_closes")
    .insert({
      shop_id: session.shopId,
      date_key: parsed.data.dateKey,
      opening_cash: parsed.data.openingCash,
      cash_in: cashIn,
      cash_out: cashOut,
      cash_flow_complete: true,
      debt_new: debtNew,
      debt_paid: debtPaid,
      closing_cash: parsed.data.closingCash,
      difference,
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
