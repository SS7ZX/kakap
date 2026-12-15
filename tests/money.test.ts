import test from "node:test";
import assert from "node:assert/strict";
import { calculateLineTotal } from "../lib/money";

test("fractional quantities always produce integer rupiah line totals", () => {
  assert.equal(calculateLineTotal(0.01, 15001), 150);
  assert.equal(calculateLineTotal(0.5, 12501), 6251);
});
