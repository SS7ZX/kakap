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

test("normalizes half and quarter quantities", () => {
  const result = normalizeUtterance("beli dua setengah kilo telur");
  assert.match(result.normalizedText, /2\.5 kilo telur/);

  assert.match(
    normalizeUtterance("seperempat kilo telur").normalizedText,
    /0\.25 kilo telur/
  );
  assert.match(
    normalizeUtterance("tiga perempat kilo beras").normalizedText,
    /0\.75 kilo beras/
  );
});
