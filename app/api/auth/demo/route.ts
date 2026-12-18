// app/api/auth/demo/route.ts
import { NextResponse } from "next/server";
import {
  createAdminClient,
  createClient,
} from "@/lib/supabase/server";
import { checkPersistentRateLimit } from "@/lib/rate-limit";

export async function POST() {
  try {
    const limit = await checkPersistentRateLimit("demo:global", 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan demo. Coba lagi sebentar." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }

    let supabase = await createClient();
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
      return NextResponse.json(
        { error: "Sesi demo tidak menghasilkan token." },
        { status: 503 }
      );
    }
    const admin = createAdminClient();

    const { data: shop, error: shopError } = await admin
      .from("shops")
      .insert({
        name: "Warung Bu Sari (Demo)",
        slug: `warung-bu-sari-${demoInstanceId}`,
        owner_id: null,
        is_demo: true,
      })
      .select("id,name")
      .single();
    if (shopError) {
      console.error("Demo shop insert failed", {
        code: shopError.code,
        message: shopError.message,
        details: shopError.details,
        hint: shopError.hint,
      });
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
      return NextResponse.json(
        { error: "Toko demo dibuat, tetapi profil demo belum dapat disimpan." },
        { status: 500 }
      );
    }

    await admin.from("products").insert([
      { shop_id: shop.id, name: "Nasi Goreng", aliases: ["nasgor"], price: 15000, cost: 9000, stock: 28, unit: "porsi", is_public: true },
      { shop_id: shop.id, name: "Mie Goreng", aliases: ["mie"], price: 12000, cost: 7000, stock: 24, unit: "porsi", is_public: true },
      { shop_id: shop.id, name: "Ayam Goreng", aliases: ["ayam"], price: 14000, cost: 8500, stock: 4, unit: "potong", is_public: true },
      { shop_id: shop.id, name: "Es Teh", aliases: ["teh es"], price: 5000, cost: 1500, stock: 50, unit: "gelas", is_public: true },
      { shop_id: shop.id, name: "Gorengan", aliases: ["bakwan"], price: 2000, cost: 1000, stock: 45, unit: "pcs", is_public: true },
    ]);

    return NextResponse.json({ ok: true, shopName: shop.name });
  } catch (error) {
    console.error(
      "Demo setup failed",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Gagal membuka sesi demo. Coba lagi." },
      { status: 500 }
    );
  }
}