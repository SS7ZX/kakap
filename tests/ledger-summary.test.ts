import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { Transaction } from "../models/Transaction";
import { LedgerEntry } from "../models/LedgerEntry";
import { getLedgerTotals } from "../lib/ledger-summary";

test("ledger totals exclude void debts and void correction payments", { concurrency: false }, async (context) => {
  const mongo = await MongoMemoryServer.create();
  context.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());

  const shopId = new mongoose.Types.ObjectId();
  const active = await Transaction.create({
    shopId,
    type: "sale_credit",
    items: [{ name: "Kopi", qty: 1, unitPrice: 1000, unitCost: 500 }],
    total: 1000,
    paidAmount: 0,
    idempotencyKey: "active-credit-ledger",
  });
  const voided = await Transaction.create({
    shopId,
    type: "sale_credit",
    items: [{ name: "Teh", qty: 1, unitPrice: 500, unitCost: 250 }],
    total: 500,
    paidAmount: 0,
    idempotencyKey: "voided-credit-ledger",
    voidedAt: new Date(),
  });
  const customerId = new mongoose.Types.ObjectId();
  await LedgerEntry.create([
    { shopId, customerId, type: "debt", amount: 1000, transactionId: active._id, note: "Aktif" },
    { shopId, customerId, type: "debt", amount: 500, transactionId: voided._id, note: "Void" },
    { shopId, customerId, type: "debt", amount: 300, note: "Legacy" },
    { shopId, customerId, type: "payment", amount: 100, idempotencyKey: "regular-payment-1", note: "Cicilan" },
    { shopId, customerId, type: "payment", amount: 500, idempotencyKey: "void:cancelled", note: "Koreksi" },
  ]);

  assert.deepEqual(await getLedgerTotals(shopId), {
    debt: 1300,
    paid: 100,
  });
});
