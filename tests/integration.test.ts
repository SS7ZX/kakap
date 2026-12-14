import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { Transaction } from "../models/Transaction";

test("compound transaction idempotency is unique within a shop", async (context) => {
  const mongo = await MongoMemoryServer.create();
  context.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  await mongoose.connect(mongo.getUri());
  await Transaction.syncIndexes();

  const shopId = new mongoose.Types.ObjectId();
  const otherShopId = new mongoose.Types.ObjectId();

  await Transaction.create({
    shopId,
    type: "sale",
    items: [
      {
        name: "Nasi Goreng",
        qty: 1,
        unitPrice: 15000,
        unitCost: 9000,
      },
    ],
    total: 15000,
    paidAmount: 15000,
    source: "typed",
    rawTranscript: "jual satu nasi goreng",
    parserSource: "rule_fallback",
    wasEdited: false,
    durationMs: 4000,
    idempotencyKey: "same-key-123",
  });

  await assert.rejects(
    Transaction.create({
      shopId,
      type: "sale",
      items: [
        {
          name: "Nasi Goreng",
          qty: 1,
          unitPrice: 15000,
          unitCost: 9000,
        },
      ],
      total: 15000,
      paidAmount: 15000,
      source: "typed",
      rawTranscript: "jual satu nasi goreng",
      parserSource: "rule_fallback",
      wasEdited: false,
      durationMs: 4000,
      idempotencyKey: "same-key-123",
    }),
    (error: unknown) =>
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
  );

  await Transaction.create({
    shopId: otherShopId,
    type: "sale",
    items: [
      {
        name: "Nasi Goreng",
        qty: 1,
        unitPrice: 15000,
        unitCost: 9000,
      },
    ],
    total: 15000,
    paidAmount: 15000,
    source: "typed",
    rawTranscript: "jual satu nasi goreng",
    parserSource: "rule_fallback",
    wasEdited: false,
    durationMs: 4000,
    idempotencyKey: "same-key-123",
  });

  assert.equal(
    await Transaction.countDocuments({ idempotencyKey: "same-key-123" }),
    2
  );
});
