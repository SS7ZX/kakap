// app/api/auth/login/route.ts
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { Shop } from "@/models/Shop";
import { setSessionCookie } from "@/lib/auth";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { checkPersistentRateLimit } from "@/lib/rate-limit";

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
    await connectDB();
    const globalLimit = await checkPersistentRateLimit(
      "login:global",
      300,
      60_000
    );
    if (!globalLimit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan masuk. Tunggu sebelum mencoba lagi." },
        { status: 429, headers: { "Retry-After": String(globalLimit.retryAfterSec) } }
      );
    }

    const parsedForLimit = LoginSchema.safeParse(rawBody);
    const limitKey =
      parsedForLimit.success
        ? `login:${parsedForLimit.data.email.toLowerCase()}`
        : `login:invalid`;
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

    const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
    if (!user) {
      return NextResponse.json(
        { error: "Email atau kata sandi salah." },
        { status: 401 }
      );
    }

    const match = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!match) {
      return NextResponse.json(
        { error: "Email atau kata sandi salah." },
        { status: 401 }
      );
    }

    const shop = await Shop.findById(user.shopId);
    if (!shop) {
      return NextResponse.json(
        { error: "Data toko tidak ditemukan." },
        { status: 404 }
      );
    }
    if (shop.isDemo) {
      return NextResponse.json(
        { error: "Gunakan tombol masuk demo agar data sesi tetap terisolasi." },
        { status: 403 }
      );
    }

    await setSessionCookie({
      userId: String(user._id),
      shopId: String(shop._id),
      email: user.email,
      shopName: shop.name,
      shopSlug: shop.slug || "warung-bu-sari",
      isDemo: shop.isDemo,
    });

    return NextResponse.json({ ok: true, shopName: shop.name });
  } catch (error) {
    console.error(
      "Login request failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    const databaseUnavailable = mongoose.connection.readyState !== 1;
    return NextResponse.json(
      {
        error: databaseUnavailable
          ? "Layanan database sedang tidak tersedia. Coba lagi setelah layanan pulih."
          : "Gagal memproses permintaan masuk. Coba lagi atau hubungi pengelola.",
      },
      { status: databaseUnavailable ? 503 : 500 }
    );
  }
}