import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { getSession, getOwnerMode, setOwnerModeCookie, clearOwnerModeCookie } from "@/lib/auth";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";

const PinSchema = z.object({
  action: z.enum(["set", "verify"]),
  pin: z.string().regex(/^\d{4}$/),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limit = await checkPersistentRateLimit(
    `pin:${session.shopId}`,
    12,
    15 * 60_000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan PIN. Tunggu sebelum mencoba lagi." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const body = await readJsonBody(req, 4 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = PinSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "PIN harus terdiri dari 4 angka" },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id,owner_id,owner_pin_hash")
    .eq("id", session.shopId)
    .maybeSingle();
  if (shopError) {
    console.error("Owner PIN lookup failed", { code: shopError.code });
    return NextResponse.json(
      { error: "PIN pemilik belum dapat diperiksa." },
      { status: 500 }
    );
  }
  if (!shop) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (parsed.data.action === "set") {
    const ownerMode = await getOwnerMode(session.shopId);
    const isInitialOwnerSetup =
      !shop.owner_pin_hash && String(shop.owner_id) === session.userId;
    if (!ownerMode && !isInitialOwnerSetup) {
      return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu." }, { status: 403 });
    }

    const ownerPinHash = await bcrypt.hash(parsed.data.pin, 10);
    if (isInitialOwnerSetup) {
      const { data: updated, error } = await supabase
        .from("shops")
        .update({ owner_pin_hash: ownerPinHash })
        .eq("id", session.shopId)
        .eq("owner_id", session.userId)
        .is("owner_pin_hash", null)
        .select("id")
        .maybeSingle();
      if (error) {
        return NextResponse.json({ error: "PIN belum dapat disimpan." }, { status: 500 });
      }
      if (!updated) {
        return NextResponse.json(
          { error: "PIN sudah diatur. Verifikasi PIN untuk melanjutkan." },
          { status: 409 }
        );
      }
      await setOwnerModeCookie(session.shopId, session.userId);
    } else {
      const { error } = await supabase
        .from("shops")
        .update({ owner_pin_hash: ownerPinHash })
        .eq("id", session.shopId);
      if (error) {
        return NextResponse.json({ error: "PIN belum dapat diperbarui." }, { status: 500 });
      }
    }
    return NextResponse.json({ ok: true, hasPin: true });
  }

  if (!shop.owner_pin_hash) {
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  const valid = await bcrypt.compare(parsed.data.pin, shop.owner_pin_hash);
  if (valid) {
    await setOwnerModeCookie(session.shopId, session.userId);
  } else {
    await clearOwnerModeCookie();
  }
  return NextResponse.json({ valid });
}
