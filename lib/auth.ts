import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE_NAME = "kara_session";
const OWNER_COOKIE_NAME = "kara_owner_mode";

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production" && (!secret || secret === "replace_with_a_long_random_secret")) {
    throw new Error("JWT_SECRET wajib diatur di production.");
  }
  return new TextEncoder().encode(
    secret || "kara_fallback_dev_secret_key_32_chars_min"
  );
}

export interface SessionPayload {
  userId: string;
  shopId: string;
  email: string;
  shopName: string;
  shopSlug: string;
  isDemo: boolean;
  demoInstanceId?: string;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  const secretKey = getSecretKey();
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey);
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await signSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;

    const secretKey = getSecretKey();
    const { payload } = await jwtVerify(token, secretKey);
    if (!payload.shopId || !payload.userId) return null;
    const isDemo = Boolean(payload.isDemo);
    if (isDemo && typeof payload.demoInstanceId !== "string") return null;

    return {
      userId: String(payload.userId),
      shopId: String(payload.shopId),
      email: String(payload.email || ""),
      shopName: String(payload.shopName || "Warung KaKap"),
      shopSlug: String(payload.shopSlug || "warung-bu-sari"),
      isDemo,
      ...(isDemo ? { demoInstanceId: String(payload.demoInstanceId) } : {}),
    };
  } catch {
    return null;
  }
}

export async function setOwnerModeCookie(shopId: string): Promise<void> {
  const secretKey = getSecretKey();
  const token = await new SignJWT({ shopId, mode: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secretKey);
  const cookieStore = await cookies();
  cookieStore.set(OWNER_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearOwnerModeCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(OWNER_COOKIE_NAME);
}

export async function getOwnerMode(shopId: string): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(OWNER_COOKIE_NAME)?.value;
    if (!token) return false;
    const secretKey = getSecretKey();
    const { payload } = await jwtVerify(token, secretKey);
    return payload.mode === "owner" && String(payload.shopId) === shopId;
  } catch {
    return false;
  }
}