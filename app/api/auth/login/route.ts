// app/api/auth/login/route.ts
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { Shop } from "@/models/Shop";
import { setSessionCookie, setOwnerModeCookie } from "@/lib/auth";
import { sanitizeNoSQL } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "local";
    const limit = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan masuk. Tunggu 1 menit." },
        { status: 429 }
      );
    }

    const rawBody = sanitizeNoSQL(await req.json());
    const parsed = LoginSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Email atau kata sandi tidak valid." },
        { status: 400 }
      );
    }

    await connectDB();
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

    await setSessionCookie({
      userId: String(user._id),
      shopId: String(shop._id),
      email: user.email,
      shopName: shop.name,
      shopSlug: shop.slug || "warung-bu-sari",
      isDemo: shop.isDemo,
    });
    await setOwnerModeCookie(String(shop._id));

    return NextResponse.json({ ok: true, shopName: shop.name });
  } catch {
    return NextResponse.json(
      { error: "Gagal memproses permintaan masuk." },
      { status: 500 }
    );
  }
}