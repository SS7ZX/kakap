import { createClient } from "@/lib/supabase/server";

export interface SessionPayload {
  userId: string;
  shopId: string;
  email: string;
  shopName: string;
  shopSlug: string;
  isDemo: boolean;
  demoInstanceId?: string;
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  void payload;
}

export async function clearSessionCookie(): Promise<void> {
  return;
}

export async function getSession(): Promise<SessionPayload | null> {
  try {
    const supabase = await createClient();
    const { data: claimsResult, error: claimsError } =
      await supabase.auth.getClaims();
    if (claimsError || !claimsResult?.claims?.sub) return null;

    const userId = String(claimsResult.claims.sub);
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, shop_id")
      .eq("id", userId)
      .maybeSingle();
    if (!profile?.shop_id) return null;

    const { data: shop } = await supabase
      .from("shops")
      .select("id, name, slug, is_demo")
      .eq("id", profile.shop_id)
      .maybeSingle();
    if (!shop) return null;

    const payload = claimsResult.claims as Record<string, unknown>;
    const isDemo = Boolean(shop.is_demo);
    if (isDemo && typeof payload.demoInstanceId !== "string") return null;

    return {
      userId,
      shopId: String(shop.id),
      email: String(claimsResult.claims.email || ""),
      shopName: shop.name,
      shopSlug: shop.slug,
      isDemo,
      ...(isDemo ? { demoInstanceId: String(payload.demoInstanceId) } : {}),
    };
  } catch {
    return null;
  }
}

export async function setOwnerModeCookie(shopId: string): Promise<void> {
  void shopId;
}

export async function clearOwnerModeCookie(): Promise<void> {
  return;
}

export async function getOwnerMode(shopId: string): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { data: claimsResult } = await supabase.auth.getClaims();
    const userId = claimsResult?.claims?.sub;
    if (!userId) return false;
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, shop_id")
      .eq("id", String(userId))
      .eq("shop_id", shopId)
      .maybeSingle();
    return profile?.role === "owner";
  } catch {
    return false;
  }
}