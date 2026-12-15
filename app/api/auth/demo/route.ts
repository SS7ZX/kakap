// app/api/auth/demo/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Shop } from "@/models/Shop";
import { User } from "@/models/User";
import { Product } from "@/models/Product";
import { seedDemoShop } from "@/lib/seed-data";
import { setSessionCookie } from "@/lib/auth";
import { checkPersistentRateLimit } from "@/lib/rate-limit";

export async function POST() {
  try {
    await connectDB();
    const limit = await checkPersistentRateLimit("demo:global", 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan demo. Coba lagi sebentar." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }
    const demoUser = await User.findOne({ email: "demo@kara.id" });
    const demoShop = demoUser ? await Shop.findById(demoUser.shopId) : null;
    const productCount = demoShop
      ? await Product.countDocuments({ shopId: demoShop._id })
      : 0;

    let sessionData;
    if (!demoUser || !demoShop || productCount === 0) {
      sessionData = await seedDemoShop();
    } else {
      sessionData = {
        userId: String(demoUser._id),
        shopId: String(demoShop._id),
        email: demoUser.email,
        shopName: demoShop.name,
        shopSlug: demoShop.slug || "warung-bu-sari",
      };
    }

    await setSessionCookie({
      ...sessionData,
      isDemo: true,
    });

    return NextResponse.json({ ok: true, shopName: sessionData.shopName });
  } catch (error) {
    console.error(
      "Demo session request failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    return NextResponse.json(
      { error: "Gagal membuka sesi demo." },
      { status: 500 }
    );
  }
}