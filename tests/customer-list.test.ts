import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { getCustomerList } from "../lib/customer-list";
import { Customer } from "../models/Customer";
import { LedgerEntry } from "../models/LedgerEntry";

test("customer listing paginates 500 customers and aggregates 20,000 ledger rows", { concurrency: false }, async (context) => {
  const mongo = await MongoMemoryServer.create();
  context.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());

  const shopId = new mongoose.Types.ObjectId();
  const customers = Array.from({ length: 500 }, (_, index) => ({
    _id: new mongoose.Types.ObjectId(),
    shopId,
    name: `Pelanggan ${String(index).padStart(3, "0")}`,
    debtBalance: 0,
  }));
  await Customer.insertMany(customers);

  const createdAtBase = Date.UTC(2026, 0, 1);
  const entries = Array.from({ length: 20_000 }, (_, index) => {
    const customerIndex = index % customers.length;
    return {
      shopId,
      customerId: customers[customerIndex]._id,
      type: customerIndex % 2 === 0 ? "debt" as const : "payment" as const,
      amount: customerIndex === 0 ? 100 : 1,
      note: `Benchmark ${index}`,
      createdAt: new Date(createdAtBase + index * 1000),
    };
  });
  await LedgerEntry.insertMany(entries, { ordered: false });

  const startedAt = performance.now();
  const firstPage = await getCustomerList(shopId, {
    page: 1,
    pageSize: 25,
    search: "",
    filter: "all",
  });
  const elapsedMs = Math.round(performance.now() - startedAt);

  assert.equal(firstPage.total, 500);
  assert.equal(firstPage.pageSize, 25);
  assert.equal(firstPage.totalPages, 20);
  assert.equal(firstPage.customers.length, 25);
  assert.equal(firstPage.customers[0].balance, 4000);
  assert.equal(firstPage.customers[0].recentEntries[0].amount, 100);
  assert.equal(firstPage.totalReceivable, 13960);

  const debtorPage = await getCustomerList(shopId, {
    page: 1,
    pageSize: 25,
    search: "",
    filter: "debt",
  });
  assert.equal(debtorPage.total, 250);
  assert.equal(debtorPage.customers.length, 25);

  const searchPage = await getCustomerList(shopId, {
    page: 1,
    pageSize: 25,
    search: "Pelanggan 49",
    filter: "all",
  });
  assert.equal(searchPage.total, 10);
  assert.equal(searchPage.customers.length, 10);
  context.diagnostic(`500 pelanggan / 20.000 mutasi: halaman 25 pelanggan dimuat dalam ${elapsedMs} ms`);
});
