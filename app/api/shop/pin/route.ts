import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode, setOwnerModeCookie, clearOwnerModeCookie } from "@/lib/auth";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { sanitizeNoSQL, toObjectId } from "@/lib/security";
import { Shop } from "@/models/Shop";

const PinSchema = z.object({
  action: z.enum(["set", "verify"]),
  pin: z.string().regex(/^\d{4}$/),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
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

  const body = sanitizeNoSQL(await req.json());
  const parsed = PinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "PIN harus terdiri dari 4 angka" },
      { status: 400 }
    );
  }

  const shop = await Shop.findOne({ _id: toObjectId(session.shopId) });
  if (!shop) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (parsed.data.action === "set") {
    if (!(await getOwnerMode(session.shopId))) {
      return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu." }, { status: 403 });
    }
    shop.ownerPinHash = await bcrypt.hash(parsed.data.pin, 10);
    await shop.save();
    return NextResponse.json({ ok: true, hasPin: true });
  }

  if (!shop.ownerPinHash) {
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  const valid = await bcrypt.compare(parsed.data.pin, shop.ownerPinHash);
  if (valid) {
    await setOwnerModeCookie(session.shopId);
  } else {
    await clearOwnerModeCookie();
  }
  return NextResponse.json({ valid });
}
