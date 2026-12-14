import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE_NAME = "kara_session";
const secretKey = new TextEncoder().encode(
  process.env.JWT_SECRET || "kara_fallback_dev_secret_key_32_chars_min"
);

export interface SessionPayload {
  userId: string;
  shopId: string;
  email: string;
  shopName: string;
  shopSlug: string;
  isDemo: boolean;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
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

    const { payload } = await jwtVerify(token, secretKey);
    if (!payload.shopId || !payload.userId) return null;

    return {
      userId: String(payload.userId),
      shopId: String(payload.shopId),
      email: String(payload.email || ""),
      shopName: String(payload.shopName || "Warung Kara"),
      shopSlug: String(payload.shopSlug || "warung-bu-sari"),
      isDemo: Boolean(payload.isDemo),
    };
  } catch {
    return null;
  }
}