import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet, MongoMemoryServer } from "mongodb-memory-server";
import { Transaction } from "../models/Transaction";
import { LedgerEntry } from "../models/LedgerEntry";
import { Product } from "../models/Product";

test("compound transaction idempotency and 20 parallel writes", { concurrency: false }, async (context) => {
  const mongo = await MongoMemoryServer.create();
  context.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());
  await Transaction.syncIndexes();

  const shopId = new mongoose.Types.ObjectId();
  const otherShopId = new mongoose.Types.ObjectId();
  const payload = {
    shopId,
    type: "sale" as const,
    items: [{ name: "Nasi Goreng", qty: 1, unitPrice: 15000, unitCost: 9000 }],
    total: 15000,
    paidAmount: 15000,
    source: "typed" as const,
    rawTranscript: "jual satu nasi goreng",
    parserSource: "rule_fallback" as const,
    wasEdited: false,
    durationMs: 4000,
    idempotencyKey: "parallel-key-20",
  };

  await Promise.all(
    Array.from({ length: 20 }, async () => {
      try {
        await Transaction.create(payload);
      } catch (error) {
        if (
          !(error instanceof mongoose.mongo.MongoServerError) ||
          error.code !== 11000
        ) {
          throw error;
        }
      }
    })
  );

  assert.equal(
    await Transaction.countDocuments({ shopId, idempotencyKey: "parallel-key-20" }),
    1
  );

  await Transaction.create({
    ...payload,
    shopId: otherShopId,
  });
  assert.equal(
    await Transaction.countDocuments({ idempotencyKey: "parallel-key-20" }),
    2
  );
});

test("MongoDB replica transaction rolls back stock and ledger", { concurrency: false }, async (context) => {
  const replset = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  context.after(async () => {
    await mongoose.disconnect();
    await replset.stop();
  });
  await mongoose.connect(replset.getUri());
  await Product.syncIndexes();
  await LedgerEntry.syncIndexes();

  const shopId = new mongoose.Types.ObjectId();
  const customerId = new mongoose.Types.ObjectId();
  const product = await Product.create({
    shopId,
    name: "Nasi Goreng",
    aliases: [],
    price: 15000,
    cost: 9000,
    stock: 10,
    unit: "porsi",
  });

  const session = await mongoose.startSession();
  await assert.rejects(
    session.withTransaction(async () => {
      product.stock -= 2;
      await product.save({ session });
      await LedgerEntry.create(
        [{
          shopId,
          customerId,
          type: "debt",
          amount: 15000,
          note: "Uji rollback",
        }],
        { session }
      );
      throw new Error("gagal setelah dua penulisan");
    })
  );
  await session.endSession();

  const unchanged = await Product.findById(product._id).lean();
  assert.equal(unchanged?.stock, 10);
  assert.equal(
    await LedgerEntry.countDocuments({ shopId, customerId }),
    0
  );
});
