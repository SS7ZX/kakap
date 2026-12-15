import mongoose from "mongoose";
import { Customer } from "@/models/Customer";
import type { ICustomer } from "@/models/Customer";
import { LedgerEntry } from "@/models/LedgerEntry";

export async function ensureDebtBalance(
  customer: ICustomer,
  shopId: mongoose.Types.ObjectId,
  session: mongoose.ClientSession | null
): Promise<number> {
  if (
    typeof customer.debtBalance === "number" &&
    Number.isSafeInteger(customer.debtBalance) &&
    customer.debtBalance >= 0
  ) {
    return customer.debtBalance;
  }

  const ledgerQuery = LedgerEntry.aggregate<{
    balance: number;
  }>([
    { $match: { shopId, customerId: customer._id } },
    {
      $group: {
        _id: null,
        balance: {
          $sum: {
            $cond: [
              { $eq: ["$type", "debt"] },
              "$amount",
              { $multiply: ["$amount", -1] },
            ],
          },
        },
      },
    },
  ]);
  if (session) ledgerQuery.session(session);
  const [ledger] = await ledgerQuery;
  const balance = Math.max(0, ledger?.balance ?? 0);

  await Customer.updateOne(
    {
      _id: customer._id,
      shopId,
      $or: [
        { debtBalance: { $exists: false } },
        { debtBalance: null },
      ],
    },
    { $set: { debtBalance: balance } },
    session ? { session } : undefined
  );

  let refreshedQuery = Customer.findOne({ _id: customer._id, shopId });
  if (session) refreshedQuery = refreshedQuery.session(session);
  const refreshed = await refreshedQuery;
  if (
    !refreshed ||
    typeof refreshed.debtBalance !== "number" ||
    !Number.isSafeInteger(refreshed.debtBalance) ||
    refreshed.debtBalance < 0
  ) {
    throw new Error("Gagal memuat saldo kasbon pelanggan.");
  }
  return refreshed.debtBalance;
}
