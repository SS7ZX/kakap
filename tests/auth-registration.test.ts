import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("registration does not mark unverified email addresses as confirmed", () => {
  const registration = fs.readFileSync(
    path.join(process.cwd(), "app/api/auth/register/route.ts"),
    "utf8"
  );
  const callback = fs.readFileSync(
    path.join(process.cwd(), "app/auth/callback/route.ts"),
    "utf8"
  );

  assert.match(registration, /supabase\.auth\.signUp/);
  assert.match(registration, /emailRedirectTo/);
  assert.match(registration, /requiresEmailConfirmation/);
  assert.doesNotMatch(registration, /email_confirm:\s*true/);
  assert.match(callback, /exchangeCodeForSession/);
});
