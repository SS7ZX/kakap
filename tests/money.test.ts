import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateLineTotal,
  hasAtMostTwoDecimalPlaces,
} from "../lib/money";

test("fractional quantities always produce integer rupiah line totals", () => {
  assert.equal(calculateLineTotal(0.01, 15001), 150);
  assert.equal(calculateLineTotal(0.5, 12501), 6251);
});

test("two-decimal quantities tolerate binary floating-point representation but reject extra decimals", () => {
  for (const qty of [0.07, 0.14, 0.28, 0.29, 0.55, 0.56, 0.57, 0.58]) {
    assert.equal(hasAtMostTwoDecimalPlaces(qty), true, `${qty} should be valid`);
  }
  assert.equal(hasAtMostTwoDecimalPlaces(0.291), false);
  assert.equal(hasAtMostTwoDecimalPlaces(0.0001), false);
});
