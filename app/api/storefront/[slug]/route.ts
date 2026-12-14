// app/api/storefront/[slug]/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Shop } from "@/models/Shop";
import { Product } from "@/models/Product";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = slug.toLowerCase().trim();

  await connectDB();
  const shop = await Shop.findOne({ slug: cleanSlug })
    .select("name slug tagline whatsappNumber")
    .lean();

  if (!shop) {
    return NextResponse.json({ error: "Warung tidak ditemukan" }, { status: 404 });
  }

  const products = await Product.find({
    shopId: shop._id,
    isPublic: true,
  })
    .select("name price stock unit")
    .sort({ name: 1 })
    .lean();

  return NextResponse.json({ shop, products });
}