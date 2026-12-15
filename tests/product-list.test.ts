import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { getProductList } from "../lib/product-list";
import { getProductReportMetrics } from "../lib/product-report-metrics";
import { Product } from "../models/Product";

test("product listing paginates 1,000 products and keeps catalog summaries complete", { concurrency: false }, async (context) => {
  const mongo = await MongoMemoryServer.create();
  context.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());

  const shopId = new mongoose.Types.ObjectId();
  const products = Array.from({ length: 1000 }, (_, index) => ({
    shopId,
    name: `Produk ${String(index).padStart(4, "0")}`,
    aliases: [`alias-${index}`],
    price: 100,
    cost: 50,
    stock: index % 10 === 0 ? 0 : 10,
    lowStockThreshold: 5,
    unit: "pcs",
    isPublic: index % 2 === 0,
  }));
  await Product.insertMany(products, { ordered: false });

  const startedAt = performance.now();
  const firstPage = await getProductList(shopId, {
    page: 1,
    pageSize: 25,
    search: "",
    filter: "all",
  }, true);
  const elapsedMs = Math.round(performance.now() - startedAt);

  assert.equal(firstPage.total, 1000);
  assert.equal(firstPage.products.length, 25);
  assert.equal(firstPage.totalPages, 40);
  assert.equal(firstPage.lowStockCount, 100);
  assert.equal(firstPage.inventoryValue, 450_000);

  const lowStock = await getProductList(shopId, {
    page: 1,
    pageSize: 25,
    search: "",
    filter: "low",
  }, true);
  assert.equal(lowStock.total, 100);
  assert.equal(lowStock.products.length, 25);

  const aliasSearch = await getProductList(shopId, {
    page: 1,
    pageSize: 25,
    search: "alias-999",
    filter: "all",
  }, true);
  assert.equal(aliasSearch.total, 1);
  assert.equal(aliasSearch.products[0].name, "Produk 0999");

  const reportMetrics = await getProductReportMetrics(shopId, ["Produk 0001", "Produk 0002"]);
  assert.equal(reportMetrics.totalProducts, 1000);
  assert.equal(reportMetrics.lowStockCount, 100);
  assert.equal(reportMetrics.lowStockProducts.length, 100);
  assert.deepEqual(reportMetrics.slowMovingProductNames, [
    "Produk 0000",
    "Produk 0003",
    "Produk 0004",
  ]);
  context.diagnostic(`1.000 produk: 25 produk + ringkasan stok dimuat dalam ${elapsedMs} ms`);
});
