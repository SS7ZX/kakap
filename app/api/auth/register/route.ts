// app/api/auth/register/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import {
  createAdminClient,
  createClient,
} from "@/lib/supabase/server";

const RegisterSchema = z.object({
  shopName: z.string().min(2, "Nama warung minimal 2 karakter").max(80),
  email: z.string().max(254).email("Format email tidak valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter").max(100),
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
    const globalLimit = await checkPersistentRateLimit(
      "register:global",
      100,
      60 * 60_000
    );
    if (!globalLimit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan pendaftaran. Coba lagi nanti." },
        { status: 429, headers: { "Retry-After": String(globalLimit.retryAfterSec) } }
      );
    }
    const parsedForLimit = RegisterSchema.safeParse(rawBody);
    const limitKey =
      parsedForLimit.success
        ? `register:${parsedForLimit.data.email.toLowerCase()}`
        : "register:invalid";
    const limit = await checkPersistentRateLimit(limitKey, 10, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan. Coba lagi sebentar." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }
    const parsed = RegisterSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    void parsedForLimit;
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { shop_name: parsed.data.shopName.trim() },
    });
    if (error) {
      return NextResponse.json(
        { error: error.message.includes("registered")
          ? "Email sudah terdaftar. Silakan masuk."
          : "Pendaftaran belum dapat diproses." },
        { status: error.status === 429 ? 429 : 400 }
      );
    }
    if (!data.user) {
      return NextResponse.json(
        { error: "Akun Supabase belum dapat dibuat." },
        { status: 500 }
      );
    }

    const baseSlug = parsed.data.shopName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "warung";
    const uniqueSlug = `${baseSlug}-${crypto.randomUUID().slice(0, 8)}`;

    const { data: shop, error: shopError } = await admin
      .from("shops")
      .insert({
        name: parsed.data.shopName.trim(),
        slug: uniqueSlug,
        owner_id: null,
        is_demo: false,
      })
      .select("id,name,slug")
      .single();
    if (shopError) {
      return NextResponse.json(
        { error: "Akun dibuat, tetapi toko belum dapat dibuat." },
        { status: 500 }
      );
    }

    const { error: profileError } = await admin
      .from("profiles")
      .insert({ id: data.user!.id, shop_id: shop.id, role: "owner" });
    if (profileError) {
      return NextResponse.json(
        { error: "Akun dibuat, tetapi profil toko belum dapat dibuat." },
        { status: 500 }
      );
    }
    await admin
      .from("shops")
      .update({ owner_id: data.user!.id })
      .eq("id", shop.id);

    const supabase = await createClient();
    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
    });
    if (loginError) {
      return NextResponse.json(
        { error: "Akun dan toko berhasil dibuat, tetapi sesi belum dapat dibuka." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, shopName: shop.name });
  } catch (error) {
    console.error(
      "Registration setup failed",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Terjadi kendala saat mendaftar. Coba lagi." },
      { status: 500 }
    );
  }
}