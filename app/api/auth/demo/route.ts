// app/api/auth/demo/route.ts
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import {
  createAdminClient,
  createClient,
} from "@/lib/supabase/server";
import { checkPersistentRateLimit } from "@/lib/rate-limit";

async function cleanupDemoProvisioning(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  shopId?: string
) {
  const shopCleanup = shopId
    ? await admin.from("shops").delete().eq("id", shopId)
    : null;
  const userCleanup = await admin.auth.admin.deleteUser(userId);
  if (shopCleanup?.error || userCleanup.error) {
    console.error("Demo provisioning cleanup failed", {
      shopCode: shopCleanup?.error?.code,
      userCode: userCleanup.error?.code,
    });
  }
}

export async function POST() {
  try {
    const limit = await checkPersistentRateLimit("demo:global", 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan demo. Coba lagi sebentar." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }

    const supabase = await createClient();
    const demoInstanceId = crypto.randomUUID();
    const anonymous = await supabase.auth.signInAnonymously();
    let user = anonymous.data.user;
    if (anonymous.data.session) {
      await supabase.auth.setSession({
        access_token: anonymous.data.session.access_token,
        refresh_token: anonymous.data.session.refresh_token,
      });
    }
    if (anonymous.error || !user) {
      const email = `demo-${demoInstanceId}@kakap.id`;
      const password = crypto.randomUUID();
      const signUp = await supabase.auth.signUp({
        email,
        password,
        options: { data: { shop_name: "Warung Bu Sari (Demo)" } },
      });
      user = signUp.data.session?.user ?? null;
      if (signUp.error || !user) {
        if (signUp.data.user) {
          const admin = createAdminClient();
          await cleanupDemoProvisioning(admin, signUp.data.user.id);
        }
        console.error("Demo Supabase signup failed", {
          status: signUp.error?.status,
          code: signUp.error?.code,
        });
        return NextResponse.json(
          {
            error:
              "Sesi demo belum dapat dibuat. Aktifkan Anonymous sign-ins atau nonaktifkan konfirmasi email Auth.",
          },
          { status: 503 }
        );
      }
    }
    if (!user) {
      return NextResponse.json(
        {
          error: "Sesi demo belum dapat dibuat.",
        },
        { status: 503 }
      );
    }
    const session = anonymous.data.session ??
      (await supabase.auth.getSession()).data.session;
    if (!session) {
      const admin = createAdminClient();
      await cleanupDemoProvisioning(admin, user.id);
      return NextResponse.json(
        { error: "Sesi demo tidak menghasilkan token." },
        { status: 503 }
      );
    }
    const admin = createAdminClient();
    const ownerPinHash = await bcrypt.hash("1234", 10);

    const { data: shop, error: shopError } = await admin
      .from("shops")
      .insert({
        name: "Warung Bu Sari (Demo)",
        slug: `warung-bu-sari-${demoInstanceId}`,
        owner_id: null,
        is_demo: true,
        owner_pin_hash: ownerPinHash,
      })
      .select("id,name")
      .single();
    if (shopError) {
      console.error("Demo shop insert failed", {
        code: shopError.code,
      });
      await cleanupDemoProvisioning(admin, user.id);
      return NextResponse.json(
        { error: "Sesi demo berhasil autentikasi, tetapi toko demo belum dibuat." },
        { status: 500 }
      );
    }

    const { error: profileError } = await admin
      .from("profiles")
      .insert({
        id: user.id,
        shop_id: shop.id,
        role: "demo",
        demo_instance_id: demoInstanceId,
      });
    if (profileError) {
      await cleanupDemoProvisioning(admin, user.id, shop.id);
      return NextResponse.json(
        { error: "Toko demo dibuat, tetapi profil demo belum dapat disimpan." },
        { status: 500 }
      );
    }

    const { error: productsError } = await admin.from("products").insert([
      { shop_id: shop.id, name: "Nasi Goreng", aliases: ["nasgor"], price: 15000, cost: 9000, stock: 28, unit: "porsi", is_public: true },
      { shop_id: shop.id, name: "Mie Goreng", aliases: ["mie"], price: 12000, cost: 7000, stock: 24, unit: "porsi", is_public: true },
      { shop_id: shop.id, name: "Ayam Goreng", aliases: ["ayam"], price: 14000, cost: 8500, stock: 4, unit: "potong", is_public: true },
      { shop_id: shop.id, name: "Es Teh", aliases: ["teh es"], price: 5000, cost: 1500, stock: 50, unit: "gelas", is_public: true },
      { shop_id: shop.id, name: "Gorengan", aliases: ["bakwan"], price: 2000, cost: 1000, stock: 45, unit: "pcs", is_public: true },
    ]);
    if (productsError) {
      console.error("Demo products insert failed", { code: productsError.code });
      await cleanupDemoProvisioning(admin, user.id, shop.id);
      return NextResponse.json(
        { error: "Toko demo berhasil dibuat, tetapi katalog demo belum dapat disiapkan." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, shopName: shop.name });
  } catch (error) {
    console.error(
      "Demo setup failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    return NextResponse.json(
      { error: "Gagal membuka sesi demo. Coba lagi." },
      { status: 500 }
    );
  }
}