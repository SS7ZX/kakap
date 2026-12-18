import { createHmac, timingSafeEqual } from "node:crypto";

export const OWNER_MODE_COOKIE = "kara_owner_mode";
export const OWNER_MODE_TTL_SECONDS = 20 * 60;

interface OwnerModeClaims {
  version: 1;
  userId: string;
  shopId: string;
  expiresAt: number;
}

function getSigningKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) {
    throw new Error("SUPABASE_SECRET_KEY belum diatur.");
  }
  return key;
}

export function createOwnerModeToken(
  userId: string,
  shopId: string,
  now = Date.now()
): string {
  const claims: OwnerModeClaims = {
    version: 1,
    userId,
    shopId,
    expiresAt: Math.floor(now / 1000) + OWNER_MODE_TTL_SECONDS,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyOwnerModeToken(
  token: string,
  userId: string,
  shopId: string,
  now = Date.now()
): boolean {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;

  const expected = createHmac("sha256", getSigningKey())
    .update(payload)
    .digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return false;
  }

  let claims: OwnerModeClaims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) return false;
    throw error;
  }

  return (
    claims.version === 1 &&
    claims.userId === userId &&
    claims.shopId === shopId &&
    Number.isInteger(claims.expiresAt) &&
    claims.expiresAt > Math.floor(now / 1000)
  );
}
