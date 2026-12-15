import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("restock transactions require owner mode", () => {
  const source = read("app/api/transactions/route.ts");
  assert.match(source, /getOwnerMode/);
});

test("financial report queries exclude voided transactions", () => {
  const source = read("app/api/reports/daily/route.ts");
  assert.match(source, /voidedAt:\s*\{\s*\$exists:\s*false\s*\}/);
});

test("production transaction helper rejects non-atomic standalone fallback", () => {
  const source = read("lib/db.ts");
  assert.match(source, /NODE_ENV === "production"/);
  assert.doesNotMatch(source, /standaloneError[\s\S]*work\(null\)/);
});

test("demo reset replaces only the isolated demo shop after owner authorization", () => {
  const source = read("app/api/demo/reset/route.ts");
  assert.match(source, /session\.demoInstanceId/);
  assert.match(source, /getOwnerMode/);
  assert.match(source, /createDemoShopSession/);
  assert.match(source, /removeDemoShopSession/);
  assert.doesNotMatch(source, /seedDemoShop/);
});
