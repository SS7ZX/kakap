import test from "node:test";
import assert from "node:assert/strict";
import { summarizeProductSales } from "../lib/product-sales";

test("product velocity uses only sales inside the recent window", () => {
  const recentSince = new Date("2026-12-12T00:00:00.000Z");
  const result = summarizeProductSales(
    [
      {
        type: "sale",
        createdAt: "2026-12-11T23:59:59.999Z",
        items: [{ name: "Beras", qty: 6 }],
      },
      {
        type: "sale_credit",
        createdAt: "2026-12-12T00:00:00.000Z",
        items: [{ name: "Beras", qty: 2 }],
      },
      {
        type: "restock",
        createdAt: "2026-12-13T00:00:00.000Z",
        items: [{ name: "Beras", qty: 20 }],
      },
      {
        type: "sale",
        createdAt: "2026-12-13T00:00:00.000Z",
        items: [{ name: "Beras", qty: "invalid" }],
      },
    ],
    recentSince
  );

  assert.equal(result.soldByProduct.get("Beras"), 8);
  assert.equal(result.soldInRecentPeriodByProduct.get("Beras"), 2);
});
