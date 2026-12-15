import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { LedgerEntry } from "../models/LedgerEntry";

test("ledger permits two entries without idempotencyKey in one shop", async (context) => {
  const mongo = await MongoMemoryServer.create();
  context.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  await mongoose.connect(mongo.getUri());
  await LedgerEntry.syncIndexes();

  const shopId = new mongoose.Types.ObjectId();
  const customerId = new mongoose.Types.ObjectId();

  await LedgerEntry.create({
    shopId,
    customerId,
    type: "debt",
    amount: 15000,
    note: "Kasbon pertama",
  });
  await LedgerEntry.create({
    shopId,
    customerId,
    type: "debt",
    amount: 5000,
    note: "Kasbon kedua",
  });

  assert.equal(
    await LedgerEntry.countDocuments({ shopId, customerId }),
    2
  );
});
