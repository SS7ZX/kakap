import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";

const CreateProductSchema = z.object({
  name: z.string().trim().min(1).max(80),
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
  const supabase = await createClient();
  const ownerMode = await getOwnerMode(session.shopId);
  const { searchParams } = new URL(req.url);

  let query = supabase
    .from("products")
    .select(
      ownerMode
        ? "*"
        : "id,name,aliases,price,stock,unit,low_stock_threshold,is_public",
      searchParams.has("page") || searchParams.has("pageSize")
        ? { count: "exact" }
        : undefined
    )
    .eq("shop_id", session.shopId)
    .order("name", { ascending: true });

  if (searchParams.has("page") || searchParams.has("pageSize")) {
    const page = Number(searchParams.get("page") ?? 1);
    const pageSize = Number(searchParams.get("pageSize") ?? 25);
    if (!Number.isInteger(page) || page < 1 || page > 100000 ||
        !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      return NextResponse.json({ error: "Parameter halaman tidak valid" }, { status: 400 });
    }
    const filter = searchParams.get("filter");
    if (filter === "public") {
      query = query.eq("is_public", true);
    }
    const search = searchParams.get("search")?.trim().slice(0, 80);
    if (search) query = query.ilike("name", `%${search}%`);
    query = query.range((page - 1) * pageSize, page * pageSize - 1);
  }

  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Gagal mengambil produk." }, { status: 500 });
  }
  if (searchParams.has("page") || searchParams.has("pageSize")) {
    return NextResponse.json({
      products: data ?? [],
      page: Number(searchParams.get("page") ?? 1),
      pageSize: Number(searchParams.get("pageSize") ?? 25),
      total: count ?? 0,
    });
  }
  return NextResponse.json({ products: data ?? [] });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .insert({
      shop_id: session.shopId,
      name: parsed.data.name,
      aliases: parsed.data.aliases,
      price: parsed.data.price,
      cost: parsed.data.cost,
      stock: parsed.data.stock,
      unit: parsed.data.unit,
      low_stock_threshold: parsed.data.lowStockThreshold,
      is_public: parsed.data.isPublic,
    })
    .select("*")
    .single();
  if (error) {
    return NextResponse.json(
      { error: "Gagal menambah produk (pastikan nama tidak duplikat)." },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true, product: data }, { status: 201 });
}
