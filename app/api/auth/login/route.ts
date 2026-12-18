// app/api/auth/login/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const LoginSchema = z.object({
  email: z.string().max(254).email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await readJsonBody(req);
    if (!body.ok) {
      return NextResponse.json(
        { error: body.error },
        { status: body.status }
      );
    }
    const rawBody = sanitizeNoSQL(body.value);
    const parsedForLimit = LoginSchema.safeParse(rawBody);
    const limitKey =
      parsedForLimit.success
        ? `login:${parsedForLimit.data.email.toLowerCase()}`
        : "login:invalid";
    const limit = await checkPersistentRateLimit(limitKey, 15, 15 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan masuk. Tunggu sebelum mencoba lagi." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }
    const parsed = LoginSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Email atau kata sandi tidak valid." },
        { status: 400 }
      );
    }

    void parsedForLimit;
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
    });
    if (error || !data.user) {
      return NextResponse.json(
        { error: "Email atau kata sandi salah." },
        { status: error?.status === 429 ? 429 : 401 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("shop_id")
      .eq("id", data.user.id)
      .maybeSingle();
    if (!profile?.shop_id) {
      const userName =
        typeof data.user.user_metadata?.shop_name === "string"
          ? data.user.user_metadata.shop_name
          : "Warung KaKap";
      const baseSlug = userName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "warung";
      const { data: shop, error: shopError } = await supabase
        .from("shops")
        .insert({
          name: userName,
          slug: `${baseSlug}-${crypto.randomUUID().slice(0, 8)}`,
          owner_id: null,
          is_demo: false,
        })
        .select("id,name")
        .single();
      if (shopError) {
        return NextResponse.json(
          { error: "Login berhasil, tetapi profil toko belum tersedia." },
          { status: 500 }
        );
      }
      await supabase
        .from("profiles")
        .insert({ id: data.user.id, shop_id: shop.id, role: "owner" });
      await supabase
        .from("shops")
        .update({ owner_id: data.user.id })
        .eq("id", shop.id);
      return NextResponse.json({ ok: true, shopName: shop.name });
    }

    const { data: shop } = await supabase
      .from("shops")
      .select("name")
      .eq("id", profile.shop_id)
      .maybeSingle();
    return NextResponse.json({ ok: true, shopName: shop?.name || "Warung KaKap" });
  } catch (error) {
    return NextResponse.json(
      { error: "Gagal memproses permintaan masuk." },
      { status: 500 }
    );
  }
}