import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { getJakartaDateKey, getJakartaDayRange } from "../lib/date";
import {
  getMonthlyReportMetrics,
  getTodaySalesMetrics,
} from "../lib/daily-report-metrics";
import { Transaction } from "../models/Transaction";

test("daily report metrics aggregate 20,000 transactions in MongoDB", { concurrency: false }, async (context) => {
  const mongo = await MongoMemoryServer.create();
  context.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());

  const shopId = new mongoose.Types.ObjectId();
  const { start, end } = getJakartaDayRange(getJakartaDateKey(new Date()));
  const sevenDaysAgo = new Date(start);
  sevenDaysAgo.setUTCDate(start.getUTCDate() - 6);
  const thirtyDaysAgo = new Date(start);
  thirtyDaysAgo.setUTCDate(start.getUTCDate() - 29);
  const nowMetrics: { createdAt: Date; type: "sale" | "sale_credit" | "restock" }[] = [];
  const transactions = Array.from({ length: 20_000 }, (_, index) => {
    const type = index % 7 === 0 ? "restock" : index % 2 === 0 ? "sale_credit" : "sale";
    const dayOffset = 29 - (index % 30);
    const createdAt = new Date(thirtyDaysAgo.getTime() + dayOffset * 86_400_000 + 12 * 60 * 60 * 1000);
    nowMetrics.push({ createdAt, type });
    return {
      shopId,
      type,
      items: [{
        name: `Produk ${String(index % 1000).padStart(4, "0")}`,
        qty: 1,
        unitPrice: 1000,
        unitCost: 600,
      }],
      total: 1000,
      paidAmount: type === "sale" ? 1000 : 0,
      source: index % 2 === 0 ? "voice" as const : "typed" as const,
      wasEdited: index % 4 === 0,
      durationMs: 1000 + (index % 1000),
      idempotencyKey: `report-benchmark-${index}`,
      createdAt,
    };
  });
  await Transaction.insertMany(transactions, { ordered: false });

  const startedAt = performance.now();
  const [today, monthly] = await Promise.all([
    getTodaySalesMetrics({
      shopId,
      start,
      end,
      includeTopProducts: true,
    }),
    getMonthlyReportMetrics({
      shopId,
      start: thirtyDaysAgo,
      sevenDaysAgo,
      end,
    }),
  ]);
  const elapsedMs = Math.round(performance.now() - startedAt);

  const expectedMonthlySales = nowMetrics.filter((item) => item.type !== "restock");
  const expectedTodaySales = expectedMonthlySales.filter(
    (item) => item.createdAt >= start && item.createdAt <= end
  );
  const expectedSevenDaySales = expectedMonthlySales.filter(
    (item) => item.createdAt >= sevenDaysAgo && item.createdAt <= end
  );
  assert.equal(monthly.transactionCount, expectedMonthlySales.length);
  assert.equal(monthly.revenue, expectedMonthlySales.length * 1000);
  assert.equal(monthly.grossProfit, expectedMonthlySales.length * 400);
  assert.equal(monthly.voiceTxCount, 10_000);
  assert.equal(monthly.typedTxCount, 10_000);
  assert.equal(today.saleCount, expectedTodaySales.length);
  assert.equal(today.revenue, expectedTodaySales.length * 1000);
  assert.equal(today.grossProfit, expectedTodaySales.length * 400);
  assert.equal(
    monthly.trend.reduce((sum, day) => sum + day.revenue, 0),
    expectedSevenDaySales.length * 1000
  );
  assert.equal(
    monthly.products.reduce((sum, product) => sum + product.qty, 0),
    expectedSevenDaySales.length
  );
  assert.equal(today.topProducts.length, 5);
  context.diagnostic(`20.000 transaksi: laporan harian dan 30-hari teragregasi dalam ${elapsedMs} ms`);
});
