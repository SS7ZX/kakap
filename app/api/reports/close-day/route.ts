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
  const isSameCloseRequest = (close: {
    openingCash: number;
    closingCash: number;
    note?: string;
  }) =>
    close.openingCash === parsed.data.openingCash &&
    close.closingCash === parsed.data.closingCash &&
    (close.note || "") === (parsed.data.note || "");

  const existingClose = await DayClose.findOne({
    shopId,
    dateKey: parsed.data.dateKey,
  }).lean();
  if (existingClose) {
    if (!isSameCloseRequest(existingClose)) {
      return NextResponse.json(
        { error: "Tutup hari sudah tersimpan dengan data berbeda." },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, close: existingClose, duplicate: true });
  }

  let close;
  try {
    await runWithOptionalTransaction(async (dbSession) => {
      const [transactions, ledger] = await Promise.all([
        Transaction.find({
          shopId,
          createdAt: { $gte: range.start, $lte: range.end },
        })
          .session(dbSession)
          .lean(),
        LedgerEntry.find({
          shopId,
          createdAt: { $gte: range.start, $lte: range.end },
        })
          .session(dbSession)
          .lean(),
      ]);

      const cashIn = transactions
        .filter((tx) => tx.type === "sale" || tx.type === "sale_credit")
        .reduce((sum, tx) => sum + tx.paidAmount, 0);
      const debtNew = transactions
        .filter(
          (tx) => tx.type === "sale_credit" && !tx.voidedAt
        )
        .reduce((sum, tx) => sum + Math.max(0, tx.total - tx.paidAmount), 0);
      const debtPaid = ledger
        .filter((entry) =>
          entry.type === "payment" &&
          !(entry.idempotencyKey || "").startsWith("void:")
        )
        .reduce((sum, entry) => sum + entry.amount, 0);
      const expectedCash = parsed.data.openingCash + cashIn + debtPaid;
      const difference = parsed.data.closingCash - expectedCash;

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
        { session: dbSession }
      );
      close = saved.toObject();
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      const duplicate = await DayClose.findOne({ shopId, dateKey: parsed.data.dateKey }).lean();
      if (duplicate) {
        if (!isSameCloseRequest(duplicate)) {
          return NextResponse.json(
            { error: "Tutup hari sudah tersimpan dengan data berbeda." },
            { status: 409 }
          );
        }
        return NextResponse.json({ ok: true, close: duplicate, duplicate: true });
      }
    }
    throw error;
  }

  return NextResponse.json({ ok: true, close });
}
