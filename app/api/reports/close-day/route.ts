import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB, runWithOptionalTransaction } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Transaction } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { DayClose } from "@/models/DayClose";
import { getJakartaDayRange } from "@/lib/date";
import { sanitizeNoSQL, toObjectId } from "@/lib/security";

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

  const parsed = CloseDaySchema.safeParse(sanitizeNoSQL(await req.json()));
  if (!parsed.success) {
    return NextResponse.json({ error: "Data tutup hari tidak valid" }, { status: 400 });
  }

  await connectDB();
  const shopId = toObjectId(session.shopId);
  const range = getJakartaDayRange(parsed.data.dateKey);

  const [transactions, ledger] = await Promise.all([
    Transaction.find({
      shopId,
      voidedAt: { $exists: false },
      createdAt: { $gte: range.start, $lte: range.end },
    }).lean(),
    LedgerEntry.find({
      shopId,
      createdAt: { $gte: range.start, $lte: range.end },
    }).lean(),
  ]);

  const cashIn = transactions
    .filter((tx) => tx.type === "sale")
    .reduce((sum, tx) => sum + tx.paidAmount, 0);
  const debtNew = transactions
    .filter((tx) => tx.type === "sale_credit")
    .reduce((sum, tx) => sum + Math.max(0, tx.total - tx.paidAmount), 0);
  const debtPaid = ledger
    .filter((entry) => entry.type === "payment")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const expectedCash = parsed.data.openingCash + cashIn + debtPaid;
  const difference = parsed.data.closingCash - expectedCash;

  let close;
  await runWithOptionalTransaction(async (dbSession) => {
    const [saved] = await DayClose.create(
      [{
        shopId,
        dateKey: parsed.data.dateKey,
        openingCash: parsed.data.openingCash,
        cashIn,
        debtNew,
        debtPaid,
        closingCash: parsed.data.closingCash,
        difference,
        note: parsed.data.note,
      }],
      dbSession ? { session: dbSession } : undefined
    );
    close = saved.toObject();
  });

  return NextResponse.json({ ok: true, close });
}
