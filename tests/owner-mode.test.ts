import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("owner mode is not activated automatically by login, register, or demo", () => {
  for (const file of [
    "app/api/auth/login/route.ts",
    "app/api/auth/register/route.ts",
    "app/api/auth/demo/route.ts",
  ]) {
    assert.doesNotMatch(read(file), /setOwnerModeCookie/);
  }
});

test("owner mode is activated only after successful PIN verification", () => {
  const pinRoute = read("app/api/shop/pin/route.ts");
  assert.match(pinRoute, /const valid = await bcrypt\.compare/);
  assert.match(pinRoute, /if \(valid\)/);
  assert.match(pinRoute, /setOwnerModeCookie/);
});

test("legacy shared demo sessions without an isolated instance claim are rejected", () => {
  const auth = read("lib/auth.ts");
  assert.match(
    auth,
    /if \(isDemo && typeof profile\.demo_instance_id !== "string"\) return null/
  );
});
