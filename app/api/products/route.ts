// app/api/products/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Product } from "@/models/Product";
import { sanitizeNoSQL, toObjectId } from "@/lib/security";

const CreateProductSchema = z.object({
  name: z.string().min(1).max(80),
  aliases: z.array(z.string().max(50)).default([]),
  price: z.number().finite().nonnegative().max(100000000),
  cost: z.number().finite().nonnegative().max(100000000).default(0),
  stock: z.number().finite().nonnegative().max(100000000).default(0),
  unit: z.string().max(20).default("pcs"),
  lowStockThreshold: z.number().nonnegative().default(5),
  isPublic: z.boolean().default(true),
});

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  const ownerMode = await getOwnerMode(session.shopId);
  const products = ownerMode
    ? await Product.find({ shopId: toObjectId(session.shopId) })
        .sort({ name: 1 })
        .lean()
    : await Product.find({ shopId: toObjectId(session.shopId) })
        .select("_id name aliases price stock unit lowStockThreshold isPublic")
        .sort({ name: 1 })
        .lean();

  return NextResponse.json({ products });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  try {
    const body = sanitizeNoSQL(await req.json());
    const parsed = CreateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data produk tidak valid" },
        { status: 400 }
      );
    }

    await connectDB();
    const product = await Product.create({
      ...parsed.data,
      shopId: toObjectId(session.shopId),
    });

    return NextResponse.json({ ok: true, product }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Gagal menambah produk (pastikan nama tidak duplikat)." },
      { status: 400 }
    );
  }
}