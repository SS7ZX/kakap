import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet, MongoMemoryServer } from "mongodb-memory-server";
import { Transaction } from "../models/Transaction";
import { LedgerEntry } from "../models/LedgerEntry";
import { Product } from "../models/Product";
import { Customer } from "../models/Customer";
import { RateLimitBucket } from "../models/RateLimitBucket";
import { ensureDebtBalance } from "../lib/debt-balance";
import { checkPersistentRateLimit } from "../lib/rate-limit";

test("persistent rate limiter enforces one atomic quota across concurrent requests", { concurrency: false }, async (context) => {
  const mongo = await MongoMemoryServer.create();
  context.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());
  await RateLimitBucket.syncIndexes();

  const now = Date.now();
  const results = await Promise.all(
    Array.from({ length: 20 }, () =>
      checkPersistentRateLimit("pin:shared-shop", 12, 15 * 60_000, now)
    )
  );
  assert.equal(results.filter((result) => result.allowed).length, 12);
  assert.equal(results.filter((result) => !result.allowed).length, 8);
  assert.ok(results.filter((result) => !result.allowed).every(
    (result) => result.retryAfterSec > 0
  ));
  assert.equal(await RateLimitBucket.countDocuments(), 1);
  const storedBucket = await RateLimitBucket.findOne().lean();
  assert.match(storedBucket?.keyHash ?? "", /^[a-f0-9]{64}$/);
  assert.notEqual(storedBucket?.keyHash, "pin:shared-shop");

  await mongoose.disconnect();
  await mongoose.connect(mongo.getUri());
  const afterReconnect = await checkPersistentRateLimit(
    "pin:shared-shop",
    12,
    15 * 60_000,
    now
  );
  assert.equal(afterReconnect.allowed, false);

  const nextWindow = await checkPersistentRateLimit(
    "pin:shared-shop",
    12,
    15 * 60_000,
    now + 15 * 60_000
  );
  assert.equal(nextWindow.allowed, true);
  assert.equal(await RateLimitBucket.countDocuments(), 2);
});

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

test("legacy debt is initialized from ledger and conditional payments cannot overdraw", { concurrency: false }, async (context) => {
  const replset = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  context.after(async () => {
    await mongoose.disconnect();
    await replset.stop();
  });
  await mongoose.connect(replset.getUri());

  const shopId = new mongoose.Types.ObjectId();
  const customerId = new mongoose.Types.ObjectId();
  await Customer.collection.insertOne({
    _id: customerId,
    shopId,
    name: "Pelanggan Lama",
  });
  await LedgerEntry.create([
    { shopId, customerId, type: "debt", amount: 50000, note: "Kasbon lama" },
    { shopId, customerId, type: "payment", amount: 10000, note: "Cicilan lama" },
  ]);

  const session = await mongoose.startSession();
  await session.withTransaction(async () => {
    const customer = await Customer.findOne({ _id: customerId, shopId }).session(session);
    assert.ok(customer);
    assert.equal(await ensureDebtBalance(customer, shopId, session), 40000);
  });
  await session.endSession();

  const attempts = await Promise.all(
    Array.from({ length: 2 }, () =>
      Customer.updateOne(
        { _id: customerId, shopId, debtBalance: { $gte: 30000 } },
        { $inc: { debtBalance: -30000 } }
      )
    )
  );
  assert.equal(attempts.filter((result) => result.modifiedCount === 1).length, 1);
  assert.equal((await Customer.findById(customerId).lean())?.debtBalance, 10000);
});
