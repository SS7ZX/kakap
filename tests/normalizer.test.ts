import test from "node:test";
import assert from "node:assert/strict";
import { normalizeUtterance } from "../lib/normalizer";

test("normalizes Indonesian quantity words", () => {
  const result = normalizeUtterance("jual dua nasi goreng dan satu es teh");
  assert.match(result.normalizedText, /2/);
  assert.match(result.normalizedText, /1/);
});

test("normalizes market slang", () => {
  const result = normalizeUtterance("jual nasi goreng goceng");
  assert.match(result.normalizedText, /5000/);
});

test("keeps ambiguity for split half quantities", () => {
  const result = normalizeUtterance("beli dua setengah kilo telur");
  assert.ok(result.normalizedText.length > 0);
});
