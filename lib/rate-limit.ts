import { createHash } from "node:crypto";

const memoryBuckets = new Map<
  string,
  { count: number; expiresAt: number }
>();

export async function checkPersistentRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  now = Date.now()
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  if (!Number.isInteger(maxRequests) || maxRequests < 1) {
    throw new RangeError("maxRequests harus bilangan bulat positif");
  }
  if (!Number.isInteger(windowMs) || windowMs < 1) {
    throw new RangeError("windowMs harus bilangan bulat positif");
  }

  const windowStartMs = Math.floor(now / windowMs) * windowMs;
  const windowStart = new Date(windowStartMs).toISOString();
  const expiresAt = new Date(windowStartMs + windowMs * 2).toISOString();
  const keyHash = createHash("sha256").update(key).digest("hex");

  if (
    !process.env.SUPABASE_SECRET_KEY ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL
  ) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Persistent rate limiting requires Supabase server credentials.");
    }
    const bucketKey = `${keyHash}:${windowStart}`;
    const bucket = memoryBuckets.get(bucketKey);
    const count = bucket ? bucket.count + 1 : 1;
    memoryBuckets.set(bucketKey, {
      count,
      expiresAt: windowStartMs + windowMs * 2,
    });
    const allowed = count <= maxRequests;
    return {
      allowed,
      retryAfterSec: allowed
        ? 0
        : Math.max(1, Math.ceil((windowStartMs + windowMs - now) / 1000)),
    };
  }
  const { createAdminClient } = await import("@/lib/supabase/server");
  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("consume_rate_limit", {
    p_key_hash: keyHash,
    p_window_start: windowStart,
    p_expires_at: expiresAt,
    p_max_requests: maxRequests,
  });
  if (error || !data?.[0]) {
    console.error("Persistent rate-limit RPC failed", { code: error?.code });
    throw new Error("Rate-limit bucket could not be recorded.");
  }

  const retryAfterSec = Math.max(
    1,
    Math.ceil((windowStartMs + windowMs - now) / 1000)
  );
  const allowed = Boolean(data[0].allowed);
  return { allowed, retryAfterSec: allowed ? 0 : retryAfterSec };
}