import { cookies } from "next/headers";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  createOwnerModeToken,
  OWNER_MODE_COOKIE,
  OWNER_MODE_TTL_SECONDS,
  verifyOwnerModeToken,
} from "@/lib/owner-mode";

export interface SessionPayload {
  userId: string;
  shopId: string;
  email: string;
  shopName: string;
  shopSlug: string;
  isDemo: boolean;
  demoInstanceId?: string;
}

export async function getSession(): Promise<SessionPayload | null> {
  const supabase = await createClient();
  const { data: claimsResult, error: claimsError } =
    await supabase.auth.getClaims();
  if (claimsError) {
    if (
      claimsError.status === 401 ||
      claimsError.name === "AuthSessionMissingError" ||
      claimsError.code === "invalid_jwt"
    ) {
      return null;
    }
    console.error("Session verification failed", {
      name: claimsError.name,
      status: claimsError.status,
    });
    throw new Error("Session verification is temporarily unavailable.");
  }
  if (!claimsResult?.claims?.sub) return null;

  const userId = String(claimsResult.claims.sub);
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role, shop_id, demo_instance_id")
    .eq("id", userId)
    .maybeSingle();
  if (profileError) {
    console.error("Session profile lookup failed", { code: profileError.code });
    throw new Error("Session profile is temporarily unavailable.");
  }
  if (!profile?.shop_id) return null;

  const { data: shop, error: shopError } = await admin
    .from("shops")
    .select("id, name, slug, is_demo, owner_id")
    .eq("id", profile.shop_id)
    .maybeSingle();
  if (shopError) {
    console.error("Session shop lookup failed", { code: shopError.code });
    throw new Error("Session shop is temporarily unavailable.");
  }
  if (!shop) return null;

  const isDemo = Boolean(shop.is_demo);
  if (isDemo) {
    if (
      profile.role !== "demo" ||
      typeof profile.demo_instance_id !== "string" ||
      shop.owner_id !== null
    ) {
      return null;
    }
  } else if (profile.role !== "owner" || shop.owner_id !== userId) {
    return null;
  }

  return {
    userId,
    shopId: String(shop.id),
    email: String(claimsResult.claims.email || ""),
    shopName: shop.name,
    shopSlug: shop.slug,
    isDemo,
    ...(isDemo ? { demoInstanceId: String(profile.demo_instance_id) } : {}),
  };
}

export async function setOwnerModeCookie(
  shopId: string,
  userId: string
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(
    OWNER_MODE_COOKIE,
    createOwnerModeToken(userId, shopId),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: OWNER_MODE_TTL_SECONDS,
    }
  );
}

export async function clearOwnerModeCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(OWNER_MODE_COOKIE);
}

export async function getOwnerMode(shopId: string): Promise<boolean> {
  const session = await getSession();
  if (!session || session.shopId !== shopId) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(OWNER_MODE_COOKIE)?.value;
  if (!token) return false;
  return verifyOwnerModeToken(token, session.userId, shopId);
}