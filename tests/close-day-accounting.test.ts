import test from "node:test";
import assert from "node:assert/strict";
import { calculateCloseAmounts, isVoidCorrection } from "../lib/close-day";

test("close day includes restock outflow, void cash reversals, and excludes void debt adjustments", () => {
  const amounts = calculateCloseAmounts({
    openingCash: 200,
    closingCash: 270,
    transactions: [
      { type: "sale", total: 100, paidAmount: 100, voidedAt: new Date() },
      { type: "sale_credit", total: 50, paidAmount: 10 },
      { type: "restock", total: 30, paidAmount: 30 },
    ],
    voidedTransactions: [
      { type: "sale_credit", total: 80, paidAmount: 20 },
      { type: "restock", total: 15, paidAmount: 15 },
    ],
    ledger: [
      { type: "payment", amount: 5 },
      { type: "payment", amount: 40, idempotencyKey: "void:old-sale" },
      { type: "debt", amount: 25 },
    ],
  });

  assert.deepEqual(amounts, {
    cashIn: 125,
    cashOut: 50,
    debtNew: 40,
    debtPaid: 5,
    difference: -10,
    cashFlowComplete: true,
  });
});

test("legacy restock cash is estimated and marked incomplete", () => {
  const amounts = calculateCloseAmounts({
    openingCash: 100,
    closingCash: 60,
    transactions: [
      { type: "restock", total: 40, paidAmount: 0 },
    ],
    voidedTransactions: [],
    ledger: [],
  });

  assert.equal(amounts.cashOut, 40);
  assert.equal(amounts.difference, 0);
  assert.equal(amounts.cashFlowComplete, false);
});

test("void corrections are not reported as debt payments", () => {
  assert.equal(isVoidCorrection("void:original-sale"), true);
  assert.equal(isVoidCorrection("payment:customer"), false);
  assert.equal(isVoidCorrection(undefined), false);
});
