import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB, runWithOptionalTransaction } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Transaction } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { DayClose } from "@/models/DayClose";
import type { IDayClose } from "@/models/DayClose";
import { getJakartaDayRange } from "@/lib/date";
import { readJsonBody, sanitizeNoSQL, toObjectId } from "@/lib/security";
import { calculateCloseAmounts } from "@/lib/close-day";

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

  await connectDB();
  const shopId = toObjectId(session.shopId);
  const isSameCloseRequest = (close: {
    openingCash: number;
    closingCash: number;
    note?: string;
  }) =>
    close.openingCash === parsed.data.openingCash &&
    close.closingCash === parsed.data.closingCash &&
    (close.note || "") === (parsed.data.note || "");
  const withCashFlowStatus = <
    T extends { cashOut?: number; cashFlowComplete?: boolean },
  >(close: T) => ({
    ...close,
    cashOut:
      typeof close.cashOut === "number" ? close.cashOut : null,
    cashFlowComplete:
      close.cashFlowComplete === true && typeof close.cashOut === "number",
  });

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
    return NextResponse.json({
      ok: true,
      close: withCashFlowStatus(existingClose),
      duplicate: true,
    });
  }

  let close: IDayClose | null = null;
  try {
    await runWithOptionalTransaction(async (dbSession) => {
      const transactions = await Transaction.find({
        shopId,
        createdAt: { $gte: range.start, $lte: range.end },
      })
        .session(dbSession)
        .lean();
      const voidedTransactions = await Transaction.find({
        shopId,
        voidedAt: { $gte: range.start, $lte: range.end },
      })
        .session(dbSession)
        .lean();
      const ledger = await LedgerEntry.find({
        shopId,
        createdAt: { $gte: range.start, $lte: range.end },
      })
        .session(dbSession)
        .lean();
      const amounts = calculateCloseAmounts({
        openingCash: parsed.data.openingCash,
        closingCash: parsed.data.closingCash,
        transactions,
        voidedTransactions,
        ledger,
      });

      const [saved] = await DayClose.create(
        [{
          shopId,
          dateKey: parsed.data.dateKey,
          openingCash: parsed.data.openingCash,
          ...amounts,
          closingCash: parsed.data.closingCash,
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
        return NextResponse.json({
          ok: true,
          close: withCashFlowStatus(duplicate),
          duplicate: true,
        });
      }
    }
    throw error;
  }

  if (!close) {
    throw new Error("Tutup hari tidak menghasilkan catatan tersimpan.");
  }
  return NextResponse.json({
    ok: true,
    close: withCashFlowStatus(close),
  });
}
