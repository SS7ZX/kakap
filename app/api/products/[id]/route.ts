// app/api/products/[id]/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { getSession, getOwnerMode } from "@/lib/auth";
import {
  readJsonBody,
  sanitizeNoSQL,
} from "@/lib/security";
import { z as uuidSchema } from "zod";

const UpdateProductSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  aliases: z.array(z.string().max(50)).optional(),
  price: z.number().int().nonnegative().max(100000000).optional(),
  cost: z.number().int().nonnegative().max(100000000).optional(),
  stock: z.number().finite().nonnegative().max(100000000).optional(),
  unit: z.string().max(20).optional(),
  lowStockThreshold: z.number().nonnegative().optional(),
  isPublic: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!uuidSchema.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await readJsonBody(req);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = UpdateProductSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json({ error: "Input tidak valid" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from("products")
    .select("cost_revision")
    .eq("id", id)
    .eq("shop_id", session.shopId)
    .maybeSingle();
  if (existingError) {
    console.error("Product lookup before update failed", {
      code: existingError.code,
    });
    return NextResponse.json({ error: "Produk belum dapat diperiksa." }, { status: 500 });
  }
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const update: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) update.name = parsed.data.name;
  if (parsed.data.aliases !== undefined) update.aliases = parsed.data.aliases;
  if (parsed.data.price !== undefined) update.price = parsed.data.price;
  if (parsed.data.cost !== undefined) {
    update.cost = parsed.data.cost;
    update.cost_revision = Number(existing.cost_revision) + 1;
  }
  if (parsed.data.stock !== undefined) update.stock = parsed.data.stock;
  if (parsed.data.unit !== undefined) update.unit = parsed.data.unit;
  if (parsed.data.lowStockThreshold !== undefined) update.low_stock_threshold = parsed.data.lowStockThreshold;
  if (parsed.data.isPublic !== undefined) update.is_public = parsed.data.isPublic;
  const { data: updated, error } = await supabase
    .from("products")
    .update(update)
    .eq("id", id)
    .eq("shop_id", session.shopId)
    .select("*")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Gagal menyimpan produk" }, { status: 500 });

  if (!updated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, product: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!uuidSchema.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const supabase = createAdminClient();
  const { data: deleted, error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .eq("shop_id", session.shopId)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Gagal menghapus produk" }, { status: 500 });

  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}