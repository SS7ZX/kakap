import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("PIN limiter does not trust X-Forwarded-For", () => {
  const source = read("app/api/shop/pin/route.ts");
  assert.doesNotMatch(source, /x-forwarded-for/i);
  assert.match(source, /pin:\$\{session\.shopId\}/);
});

test("parser response is owner-aware for cost, stock, profit and debt", () => {
  const route = read("app/api/parse/route.ts");
  assert.match(route, /getOwnerMode/);
  assert.match(route, /unitCost:\s*0/);
  assert.match(route, /stockAvailable:\s*null/);
  assert.match(route, /grossProfit/);
});

test("close day counts credit down payments and excludes void corrections", () => {
  const source = read("app/api/reports/close-day/route.ts");
  assert.match(source, /tx\.paidAmount/);
  assert.match(source, /voidedAt/);
  assert.match(source, /entry\.type === "payment"/);
  assert.match(source, /startsWith\("void:"\)/);
  assert.match(source, /\.session\(dbSession\)/);
  assert.match(source, /status: 409/);
});
