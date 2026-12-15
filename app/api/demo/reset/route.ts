// app/api/demo/reset/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  getOwnerMode,
  getSession,
  setOwnerModeCookie,
  setSessionCookie,
} from "@/lib/auth";
import {
  createDemoShopSession,
  removeDemoShopSession,
  removeExpiredDemoShops,
} from "@/lib/seed-data";
import { Shop } from "@/models/Shop";
import { User } from "@/models/User";
import { Product } from "@/models/Product";
import { toObjectId } from "@/lib/security";

export async function POST() {
  const session = await getSession();
  if (!session?.isDemo || !session.demoInstanceId) {
    return NextResponse.json(
      { error: "Reset hanya tersedia untuk sesi demo yang terisolasi." },
      { status: 403 }
    );
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json(
      { error: "Aktifkan mode pemilik terlebih dahulu." },
      { status: 403 }
    );
  }

  await connectDB();
  const demoShopId = toObjectId(session.shopId);
  const currentShop = await Shop.findOne({
    _id: demoShopId,
    slug: session.shopSlug,
    isDemo: true,
  }).lean();
  if (!currentShop || session.shopSlug !== `warung-bu-sari-${session.demoInstanceId}`) {
    return NextResponse.json({ error: "Toko demo tidak ditemukan." }, { status: 404 });
  }

  const demoUser = await User.findOne({ email: "demo@kara.id" });
  const templateShop = demoUser ? await Shop.findById(demoUser.shopId) : null;
  if (!demoUser || !templateShop || !(await Product.exists({ shopId: templateShop._id }))) {
    return NextResponse.json(
      { error: "Data contoh demo belum tersedia." },
      { status: 503 }
    );
  }

  const expiredBefore = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  await removeExpiredDemoShops(templateShop._id, expiredBefore);
  const replacement = await createDemoShopSession(templateShop._id, demoUser._id);
  const removed = await removeDemoShopSession(demoShopId, templateShop._id);
  if (!removed) {
    await removeDemoShopSession(toObjectId(replacement.shopId), templateShop._id);
    return NextResponse.json({ error: "Toko demo tidak dapat direset." }, { status: 409 });
  }

  await setSessionCookie({ ...replacement, isDemo: true });
  await setOwnerModeCookie(replacement.shopId);
  return NextResponse.json({ ok: true });
}