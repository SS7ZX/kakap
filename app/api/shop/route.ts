import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { sanitizeNoSQL, toObjectId } from "@/lib/security";
import { Shop } from "@/models/Shop";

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

  await connectDB();
  const shop = await Shop.findOne({ _id: toObjectId(session.shopId) }).lean();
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

  const body = sanitizeNoSQL(await req.json());
  const parsed = ShopUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data profil tidak valid" },
      { status: 400 }
    );
  }

  await connectDB();
  const shop = await Shop.findOneAndUpdate(
    { _id: toObjectId(session.shopId) },
    { $set: parsed.data },
    { new: true, runValidators: true }
  ).lean();

  if (!shop) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, shop });
}
