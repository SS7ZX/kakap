// app/api/products/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Product } from "@/models/Product";
import { getProductList } from "@/lib/product-list";
import { readJsonBody, sanitizeNoSQL, toObjectId } from "@/lib/security";

const CreateProductSchema = z.object({
  name: z.string().min(1).max(80),
  aliases: z.array(z.string().max(50)).default([]),
  price: z.number().int().nonnegative().max(100000000),
  cost: z.number().int().nonnegative().max(100000000).default(0),
  stock: z.number().finite().nonnegative().max(100000000).default(0),
  unit: z.string().max(20).default("pcs"),
  lowStockThreshold: z.number().nonnegative().default(5),
  isPublic: z.boolean().default(true),
});

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  const ownerMode = await getOwnerMode(session.shopId);
  const { searchParams } = new URL(req.url);
  if (searchParams.has("page") || searchParams.has("pageSize")) {
    const pageValue = Number(searchParams.get("page") ?? 1);
    const pageSizeValue = Number(searchParams.get("pageSize") ?? 25);
    if (
      !Number.isInteger(pageValue) ||
      pageValue < 1 ||
      pageValue > 100_000 ||
      !Number.isInteger(pageSizeValue) ||
      pageSizeValue < 1 ||
      pageSizeValue > 100
    ) {
      return NextResponse.json({ error: "Parameter halaman tidak valid" }, { status: 400 });
    }

    const filterValue = searchParams.get("filter");
    const filter = filterValue === "low" || filterValue === "public"
      ? filterValue
      : "all";
    const result = await getProductList(
      toObjectId(session.shopId),
      {
        page: pageValue,
        pageSize: pageSizeValue,
        search: (searchParams.get("search") ?? "").trim().slice(0, 80),
        filter,
      },
      ownerMode
    );
    return NextResponse.json(result);
  }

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
    const body = await readJsonBody(req);
    if (!body.ok) {
      return NextResponse.json({ error: body.error }, { status: body.status });
    }
    const parsed = CreateProductSchema.safeParse(sanitizeNoSQL(body.value));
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