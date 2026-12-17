// app/api/auth/demo/route.ts
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Shop } from "@/models/Shop";
import { User } from "@/models/User";
import { Product } from "@/models/Product";
import {
  createDemoShopSession,
  removeExpiredDemoShops,
  seedDemoShop,
} from "@/lib/seed-data";
import { getSession, setSessionCookie } from "@/lib/auth";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { toObjectId } from "@/lib/security";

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

    const currentSession = await getSession();
    if (currentSession?.isDemo && currentSession.demoInstanceId) {
      const currentShop = await Shop.findOne({
        _id: toObjectId(currentSession.shopId),
        slug: currentSession.shopSlug,
        isDemo: true,
      }).lean();
      if (currentShop) {
        await Shop.updateOne(
          { _id: currentShop._id, isDemo: true },
          { $set: { createdAt: new Date() } }
        );
        await setSessionCookie(currentSession);
        return NextResponse.json({ ok: true, shopName: currentShop.name });
      }
    }

    let demoUser = await User.findOne({ email: "demo@kara.id" });
    let demoShop = demoUser ? await Shop.findById(demoUser.shopId) : null;
    let productCount = demoShop
      ? await Product.countDocuments({ shopId: demoShop._id })
      : 0;

    if (!demoUser || !demoShop || productCount === 0) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          {
            error:
              "Template demo belum disiapkan. Jalankan provisioning demo terpisah dari deployment production.",
          },
          { status: 503 }
        );
      }

      await seedDemoShop();
      const refreshedUser = await User.findOne({ email: "demo@kara.id" });
      if (!refreshedUser) throw new Error("Demo user seeding failed.");
      const refreshedShop = await Shop.findById(refreshedUser.shopId);
      if (!refreshedShop) throw new Error("Demo shop seeding failed.");
      demoUser = refreshedUser;
      demoShop = refreshedShop;
      productCount = await Product.countDocuments({ shopId: demoShop._id });
    }

    if (!demoUser || !demoShop || productCount === 0) {
      throw new Error("Demo template is incomplete.");
    }
    const expiredBefore = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    await removeExpiredDemoShops(demoShop._id, expiredBefore);
    const activeDemoShops = await Shop.countDocuments({
      isDemo: true,
      _id: { $ne: demoShop._id },
      createdAt: { $gte: expiredBefore },
    });
    if (activeDemoShops >= 100) {
      return NextResponse.json(
        { error: "Demo sedang ramai. Coba lagi beberapa saat." },
        { status: 503, headers: { "Retry-After": "60" } }
      );
    }

    const sessionData = await createDemoShopSession(
      demoShop._id,
      demoUser._id
    );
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
    const databaseUnavailable = mongoose.connection.readyState !== 1;
    return NextResponse.json(
      {
        error: databaseUnavailable
          ? "Layanan database sedang tidak tersedia. Sesi demo belum dapat dibuka; coba lagi setelah layanan pulih."
          : "Gagal membuka sesi demo. Coba lagi atau hubungi pengelola.",
      },
      { status: databaseUnavailable ? 503 : 500 }
    );
  }
}