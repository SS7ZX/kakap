import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/supabase/pagination";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = slug.toLowerCase().trim();
  const supabase = createAdminClient();
  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id,name,slug,tagline,whatsapp_number")
    .eq("slug", cleanSlug)
    .eq("is_demo", false)
    .maybeSingle();
  if (shopError) {
    console.error("Storefront shop lookup failed", { code: shopError.code });
    return NextResponse.json(
      { error: "Etalase sementara tidak dapat dimuat." },
      { status: 503 }
    );
  }
  if (!shop) {
    return NextResponse.json({ error: "Warung tidak ditemukan" }, { status: 404 });
  }
  const { data: products, error: productsError } = await fetchAllPages(
    (from, to) =>
      supabase
        .from("products")
        .select("id,name,price,stock,unit")
        .eq("shop_id", shop.id)
        .eq("is_public", true)
        .order("name", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
  );
  if (productsError) {
    console.error("Storefront products lookup failed", {
      code: productsError.code,
    });
    return NextResponse.json(
      { error: "Etalase sementara tidak dapat dimuat." },
      { status: 503 }
    );
  }
  return NextResponse.json({
    shop: {
      name: shop.name,
      slug: shop.slug,
      tagline: shop.tagline,
      whatsappNumber: shop.whatsapp_number,
    },
    products: products ?? [],
  });
}
