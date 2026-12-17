// app/api/auth/register/route.ts
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Shop } from "@/models/Shop";
import { User } from "@/models/User";
import { setSessionCookie } from "@/lib/auth";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { checkPersistentRateLimit } from "@/lib/rate-limit";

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
    await connectDB();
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

    const existing = await User.findOne({ email: parsed.data.email.toLowerCase() });
    if (existing) {
      return NextResponse.json(
        { error: "Email sudah terdaftar. Silakan masuk." },
        { status: 409 }
      );
    }

    const baseSlug = parsed.data.shopName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const uniqueSlug = `${baseSlug || "warung"}-${Date.now().toString().slice(-4)}`;

    const shop = await Shop.create({
      name: parsed.data.shopName.trim(),
      slug: uniqueSlug,
      isDemo: false,
    });

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await User.create({
      email: parsed.data.email.toLowerCase(),
      passwordHash,
      shopId: shop._id,
      role: "owner",
    });

    shop.ownerId = user._id;
    await shop.save();

    await setSessionCookie({
      userId: String(user._id),
      shopId: String(shop._id),
      email: user.email,
      shopName: shop.name,
      shopSlug: shop.slug,
      isDemo: false,
    });

    return NextResponse.json({ ok: true, shopName: shop.name });
  } catch (error) {
    console.error(
      "Registration request failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    const databaseUnavailable = mongoose.connection.readyState !== 1;
    return NextResponse.json(
      {
        error: databaseUnavailable
          ? "Layanan database sedang tidak tersedia. Pendaftaran belum dapat diproses; coba lagi setelah layanan pulih."
          : "Terjadi kendala saat mendaftar. Coba lagi atau hubungi pengelola.",
      },
      { status: databaseUnavailable ? 503 : 500 }
    );
  }
}