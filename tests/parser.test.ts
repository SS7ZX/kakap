import test from "node:test";
import assert from "node:assert/strict";
import { parseWithRules } from "../lib/parser";
import { normalizeUtterance } from "../lib/normalizer";
import utterances from "./fixtures/utterances.json";

const catalog = [
  { _id: "1", name: "Nasi Goreng", aliases: ["nasgor"], price: 15000, cost: 9000, stock: 28, unit: "porsi" },
  { _id: "2", name: "Es Teh", aliases: ["teh es"], price: 5000, cost: 1500, stock: 50, unit: "gelas" },
  { _id: "3", name: "Telur Ayam", aliases: ["telur"], price: 28000, cost: 25000, stock: 3, unit: "kg" },
];

const customers = [
  { _id: "p1", name: "Pak Budi" },
  { _id: "p2", name: "Bu Rina" },
];

test("rules parse sale and partial credit", () => {
  const saleText = normalizeUtterance(
    "jual dua nasi goreng dan satu es teh"
  ).normalizedText;
  const sale = parseWithRules(saleText, catalog, customers);
  assert.equal(sale.intent, "sale");
  assert.equal(sale.items.length, 2);

  const creditText = normalizeUtterance(
    "jual dua nasi goreng dan satu es teh, bayar dua puluh ribu sisanya Pak Budi utang"
  ).normalizedText;
  const credit = parseWithRules(creditText, catalog, customers);
  assert.equal(credit.intent, "sale_credit");
  assert.equal(credit.paid_amount, 20000);
  assert.equal(credit.customer_name?.toLowerCase(), "pak budi");
});

test("rules parse restock and debt payment", () => {
  const restockText = normalizeUtterance(
    "beli telur dua kilo enam puluh ribu"
  ).normalizedText;
  const restock = parseWithRules(restockText, catalog, customers);
  assert.equal(restock.intent, "restock");
  assert.equal(restock.amount, 60000);

  const paymentText = normalizeUtterance(
    "Bu Rina bayar utang dua puluh ribu"
  ).normalizedText;
  const payment = parseWithRules(paymentText, catalog, customers);
  assert.equal(payment.intent, "debt_payment");
  assert.equal(payment.amount, 20000);
});

test("utterance corpus contains at least 60 cases", () => {
  assert.ok(utterances.length >= 60);
  assert.ok(utterances.every((item) => item.utterance && item.intent));
});
