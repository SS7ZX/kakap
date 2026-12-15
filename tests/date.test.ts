import test from "node:test";
import assert from "node:assert/strict";
import { getJakartaDayRange, getJakartaDateKey } from "../lib/date";

test("Jakarta date key uses Asia/Jakarta", () => {
  assert.equal(
    getJakartaDateKey(new Date("2026-12-14T18:30:00Z")),
    "2026-12-15"
  );
});

test("Jakarta day range starts and ends at WIB boundaries", () => {
  const range = getJakartaDayRange("2026-12-15");
  assert.equal(range.start.toISOString(), "2026-12-14T17:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-12-15T16:59:59.999Z");
});

test("invalid calendar date is rejected", () => {
  assert.throws(() => getJakartaDayRange("2026-02-30"), /Tanggal tidak valid/);
  assert.throws(() => getJakartaDayRange("12/31/2026"), /Format tanggal/);
});
