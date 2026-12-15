import { createHash } from "node:crypto";
import { RateLimitBucket } from "@/models/RateLimitBucket";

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
  const windowStart = new Date(windowStartMs);
  const keyHash = createHash("sha256").update(key).digest("hex");
  const query = { keyHash, windowStart };
  const update = {
    $inc: { count: 1 },
    $setOnInsert: { expiresAt: new Date(windowStartMs + windowMs * 2) },
  };

  if (RateLimitBucket.db.readyState !== 1) {
    throw new Error("Persistent rate limiting requires a connected MongoDB.");
  }
  await RateLimitBucket.init();

  let bucket;
  try {
    bucket = await RateLimitBucket.findOneAndUpdate(query, update, {
      returnDocument: "after",
      upsert: true,
    }).lean();
  } catch (error) {
    if (
      typeof error !== "object" ||
      error === null ||
      !("code" in error) ||
      error.code !== 11000
    ) {
      throw error;
    }

    bucket = await RateLimitBucket.findOneAndUpdate(
      query,
      { $inc: { count: 1 } },
      { returnDocument: "after" }
    ).lean();
  }
  if (!bucket) {
    throw new Error("Rate-limit bucket could not be recorded.");
  }

  const retryAfterSec = Math.max(
    1,
    Math.ceil((windowStartMs + windowMs - now) / 1000)
  );
  const allowed = bucket.count <= maxRequests;
  return { allowed, retryAfterSec: allowed ? 0 : retryAfterSec };
}