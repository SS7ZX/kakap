import test from "node:test";
import assert from "node:assert/strict";
import { escapeCsvCell } from "../lib/csv";

test("CSV cells neutralize spreadsheet formulas in untrusted strings", () => {
  assert.equal(escapeCsvCell("=HYPERLINK(\"https://example.com\")"), "\"'=HYPERLINK(\"\"https://example.com\"\")\"");
  assert.equal(escapeCsvCell("  @SUM(1,2)"), "\"'  @SUM(1,2)\"");
  assert.equal(escapeCsvCell("+cmd"), "\"'+cmd\"");
  assert.equal(escapeCsvCell("-cmd"), "\"'-cmd\"");
  assert.equal(escapeCsvCell("\t=1+1"), "\"'\t=1+1\"");
});

test("CSV cell escaping preserves ordinary labels and numeric values", () => {
  assert.equal(escapeCsvCell("Nama \"Beras\""), "\"Nama \"\"Beras\"\"\"");
  assert.equal(escapeCsvCell(12500), "\"12500\"");
  assert.equal(escapeCsvCell(-12500), "\"-12500\"");
});
