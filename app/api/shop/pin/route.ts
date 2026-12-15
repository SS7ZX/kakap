import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode, setOwnerModeCookie, clearOwnerModeCookie } from "@/lib/auth";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { readJsonBody, sanitizeNoSQL, toObjectId } from "@/lib/security";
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

  const shop = await Shop.findOne({ _id: toObjectId(session.shopId) });
  if (!shop) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (parsed.data.action === "set") {
    const ownerMode = await getOwnerMode(session.shopId);
    const isInitialOwnerSetup =
      !shop.ownerPinHash && String(shop.ownerId) === session.userId;
    if (!ownerMode && !isInitialOwnerSetup) {
      return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu." }, { status: 403 });
    }

    const ownerPinHash = await bcrypt.hash(parsed.data.pin, 10);
    if (isInitialOwnerSetup) {
      const initialized = await Shop.findOneAndUpdate(
        {
          _id: shop._id,
          ownerId: toObjectId(session.userId),
          ownerPinHash: { $exists: false },
        },
        { $set: { ownerPinHash } },
        { returnDocument: "after" }
      );
      if (!initialized) {
        return NextResponse.json(
          { error: "PIN sudah diatur. Verifikasi PIN untuk melanjutkan." },
          { status: 409 }
        );
      }
      await setOwnerModeCookie(session.shopId);
    } else {
      shop.ownerPinHash = ownerPinHash;
      await shop.save();
    }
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
