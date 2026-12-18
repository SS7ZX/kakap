import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";

const ShopUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  tagline: z.string().trim().max(140).optional(),
  whatsappNumber: z.string().trim().max(25).optional(),
  dailyTarget: z.number().min(0).optional(),
});

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const supabase = createAdminClient();
  const { data: shop, error } = await supabase
    .from("shops")
    .select("id,name,slug,tagline,whatsapp_number,daily_target,is_demo,created_at,updated_at,owner_id")
    .eq("id", session.shopId)
    .maybeSingle();
  if (error) {
    console.error("Shop profile lookup failed", { code: error.code });
    return NextResponse.json(
      { error: "Profil toko belum dapat dimuat." },
      { status: 500 }
    );
  }
  if (!shop) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ shop });
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const body = await readJsonBody(req);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = ShopUpdateSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data profil tidak valid" },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const update: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) update.name = parsed.data.name;
  if (parsed.data.tagline !== undefined) update.tagline = parsed.data.tagline;
  if (parsed.data.whatsappNumber !== undefined) update.whatsapp_number = parsed.data.whatsappNumber;
  if (parsed.data.dailyTarget !== undefined) update.daily_target = parsed.data.dailyTarget;
  const { data: shop, error } = await supabase
    .from("shops")
    .update(update)
    .eq("id", session.shopId)
    .select("id,name,slug,tagline,whatsapp_number,daily_target,is_demo,created_at,updated_at,owner_id")
    .maybeSingle();
  if (error) {
    return NextResponse.json({ error: "Gagal menyimpan profil toko" }, { status: 500 });
  }

  if (!shop) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, shop });
}
