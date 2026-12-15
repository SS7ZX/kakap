interface RateRecord {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateRecord>();
const MAX_TRACKED_KEYS = 10_000;
const CLEANUP_INTERVAL_MS = 60_000;
let nextCleanupAt = 0;

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (now >= nextCleanupAt || store.size >= MAX_TRACKED_KEYS) {
    for (const [storedKey, record] of store) {
      if (record.resetAt <= now) store.delete(storedKey);
    }
    nextCleanupAt = now + CLEANUP_INTERVAL_MS;
  }

  let existing = store.get(key);
  if (existing && existing.resetAt <= now) {
    store.delete(key);
    existing = undefined;
  }

  if (!existing) {
    if (store.size >= MAX_TRACKED_KEYS) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil(CLEANUP_INTERVAL_MS / 1000),
      };
    }
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((existing.resetAt - now) / 1000),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}