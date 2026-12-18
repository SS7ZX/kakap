import test from "node:test";
import assert from "node:assert/strict";
import { checkPersistentRateLimit } from "../lib/rate-limit";

test("production rate limiting fails closed without persistent Supabase credentials", async () => {
  const previous = {
    nodeEnv: process.env.NODE_ENV,
    secretKey: process.env.SUPABASE_SECRET_KEY,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  };
  Reflect.set(process.env, "NODE_ENV", "production");
  Reflect.deleteProperty(process.env, "SUPABASE_SECRET_KEY");
  Reflect.deleteProperty(process.env, "NEXT_PUBLIC_SUPABASE_URL");

  try {
    await assert.rejects(
      checkPersistentRateLimit("test:production", 1, 60_000),
      /Persistent rate limiting requires Supabase server credentials/
    );
  } finally {
    if (previous.nodeEnv === undefined) {
      Reflect.deleteProperty(process.env, "NODE_ENV");
    } else {
      Reflect.set(process.env, "NODE_ENV", previous.nodeEnv);
    }
    if (previous.secretKey === undefined) {
      Reflect.deleteProperty(process.env, "SUPABASE_SECRET_KEY");
    } else {
      Reflect.set(process.env, "SUPABASE_SECRET_KEY", previous.secretKey);
    }
    if (previous.supabaseUrl === undefined) {
      Reflect.deleteProperty(process.env, "NEXT_PUBLIC_SUPABASE_URL");
    } else {
      Reflect.set(process.env, "NEXT_PUBLIC_SUPABASE_URL", previous.supabaseUrl);
    }
  }
});
