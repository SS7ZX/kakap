import mongoose from "mongoose";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Transaction } from "@/models/Transaction";

export interface LedgerTotals {
  debt: number;
  paid: number;
}

export interface LedgerDateRange {
  start: Date;
  end: Date;
}

export async function getLedgerTotals(
  shopId: mongoose.Types.ObjectId,
  dateRange?: LedgerDateRange
): Promise<LedgerTotals> {
  const rows = await LedgerEntry.aggregate<{ _id: "debt" | "payment"; total: number }>([
    {
      $match: {
        shopId,
        ...(dateRange
          ? {
              createdAt: {
                $gte: dateRange.start,
                $lte: dateRange.end,
              },
            }
          : {}),
      },
    },
    {
      $lookup: {
        from: Transaction.collection.name,
        localField: "transactionId",
        foreignField: "_id",
        as: "transaction",
      },
    },
    { $set: { linkedTransaction: { $arrayElemAt: ["$transaction", 0] } } },
    {
      $match: {
        $or: [
          {
            type: "debt",
            $or: [
              { transactionId: { $exists: false } },
              { "linkedTransaction.voidedAt": { $exists: false } },
              { "linkedTransaction.voidedAt": null },
            ],
          },
          {
            type: "payment",
            idempotencyKey: { $not: /^void:/ },
          },
        ],
      },
    },
    { $group: { _id: "$type", total: { $sum: "$amount" } } },
  ]);

  return rows.reduce<LedgerTotals>(
    (totals, row) => {
      if (row._id === "debt") totals.debt = row.total;
      if (row._id === "payment") totals.paid = row.total;
      return totals;
    },
    { debt: 0, paid: 0 }
  );
}
