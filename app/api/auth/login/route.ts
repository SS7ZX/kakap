// app/api/auth/login/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { createAdminClient, createClient } from "@/lib/supabase/server";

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

    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("shop_id,role")
      .eq("id", data.user.id)
      .maybeSingle();
    if (profileError) {
      return NextResponse.json(
        { error: "Profil akun belum dapat diperiksa." },
        { status: 500 }
      );
    }
    if (profile?.shop_id) {
      const { data: shop, error: shopError } = await admin
        .from("shops")
        .select("name,owner_id,is_demo")
        .eq("id", profile.shop_id)
        .maybeSingle();
      if (shopError) {
        return NextResponse.json(
          { error: "Profil toko belum dapat dimuat." },
          { status: 500 }
        );
      }
      const validDemoProfile =
        shop?.is_demo === true &&
        profile.role === "demo" &&
        shop.owner_id === null;
      const validOwnerProfile =
        shop?.is_demo === false &&
        profile.role === "owner" &&
        shop.owner_id === data.user.id;
      if (!shop || (!validDemoProfile && !validOwnerProfile)) {
        return NextResponse.json(
          { error: "Akun ini perlu pemulihan akses toko sebelum dapat digunakan." },
          { status: 403 }
        );
      }
      return NextResponse.json({
        ok: true,
        shopName: shop.name || "Warung KaKap",
      });
    } else {
      const userName =
        typeof data.user.user_metadata?.shop_name === "string"
          ? data.user.user_metadata.shop_name
          : "Warung KaKap";
      const baseSlug = userName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "warung";
      const { data: shop, error: shopError } = await admin
        .from("shops")
        .insert({
          name: userName,
          slug: `${baseSlug}-${crypto.randomUUID().slice(0, 8)}`,
          owner_id: data.user.id,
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
      const { error: profileInsertError } = await admin
        .from("profiles")
        .upsert(
          { id: data.user.id, shop_id: shop.id, role: "owner" },
          { onConflict: "id" }
        );
      if (profileInsertError) {
        const { error: cleanupError } = await admin
          .from("shops")
          .delete()
          .eq("id", shop.id);
        if (cleanupError) {
          console.error("Login provisioning cleanup failed", {
            code: cleanupError.code,
          });
        }
        return NextResponse.json(
          { error: "Login berhasil, tetapi profil toko belum tersedia." },
          { status: 500 }
        );
      }
      return NextResponse.json({ ok: true, shopName: shop.name });
    }
  } catch (error) {
    console.error(
      "Login processing failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    return NextResponse.json(
      { error: "Gagal memproses permintaan masuk." },
      { status: 500 }
    );
  }
}