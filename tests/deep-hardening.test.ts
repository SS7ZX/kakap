import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("PIN limiter does not trust X-Forwarded-For", () => {
  const source = read("app/api/shop/pin/route.ts");
  assert.doesNotMatch(source, /x-forwarded-for/i);
  assert.match(source, /checkPersistentRateLimit/);
  assert.match(source, /pin:\$\{session\.shopId\}/);
});

test("login limiter uses the persistent shared store", () => {
  const source = read("app/api/auth/login/route.ts");
  assert.match(source, /checkPersistentRateLimit/);
  assert.match(source, /await connectDB\(\)/);
});

test("public demo limiter does not trust caller-supplied forwarding headers", () => {
  const route = read("app/api/auth/demo/route.ts");
  assert.doesNotMatch(route, /x-forwarded-for/i);
  assert.match(route, /checkPersistentRateLimit\("demo:global"/);
});

test("registration and transcript limits use the persistent shared store", () => {
  const registration = read("app/api/auth/register/route.ts");
  const transcript = read("app/api/parse/route.ts");
  assert.match(registration, /checkPersistentRateLimit/);
  assert.match(registration, /register:global/);
  assert.match(transcript, /checkPersistentRateLimit/);
  assert.match(transcript, /parse:\$\{session\.shopId\}/);
});

test("parser response is owner-aware for cost, stock, profit and debt", () => {
  const route = read("app/api/parse/route.ts");
  assert.match(route, /getOwnerMode/);
  assert.match(route, /unitCost:\s*0/);
  assert.match(route, /stockAvailable:\s*null/);
  assert.match(route, /grossProfit/);
});

test("close day uses snapshot reads and rejects conflicting retries", () => {
  const source = read("app/api/reports/close-day/route.ts");
  assert.match(source, /calculateCloseAmounts/);
  assert.match(source, /voidedAt/);
  assert.match(source, /\.session\(dbSession\)/);
  assert.match(source, /status: 409/);
});
