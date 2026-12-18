import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  createOwnerModeToken,
  verifyOwnerModeToken,
} from "../lib/owner-mode";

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

test("sessions require an isolated demo claim or matching non-demo shop ownership", () => {
  const auth = read("lib/auth.ts");
  assert.match(
    auth,
    /profile\.role !== "demo"[\s\S]*typeof profile\.demo_instance_id !== "string"[\s\S]*shop\.owner_id !== null/
  );
  assert.match(
    auth,
    /profile\.role !== "owner" \|\| shop\.owner_id !== userId/
  );
});

test("owner-mode tokens are signed, scoped to one user and shop, and expire", () => {
  const previousSecret = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_SECRET_KEY = "test-only-owner-mode-signing-key";
  const now = Date.parse("2026-12-18T12:00:00.000Z");
  try {
    const token = createOwnerModeToken("user-a", "shop-a", now);
    assert.equal(verifyOwnerModeToken(token, "user-a", "shop-a", now), true);
    assert.equal(verifyOwnerModeToken(token, "user-b", "shop-a", now), false);
    assert.equal(verifyOwnerModeToken(token, "user-a", "shop-b", now), false);
    assert.equal(
      verifyOwnerModeToken(token, "user-a", "shop-a", now + 20 * 60_000),
      false
    );

    const [payload, signature] = token.split(".");
    const tampered = `${payload}.${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;
    assert.equal(verifyOwnerModeToken(tampered, "user-a", "shop-a", now), false);
  } finally {
    if (previousSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousSecret;
  }
});
