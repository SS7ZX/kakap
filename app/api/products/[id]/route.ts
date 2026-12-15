// app/api/products/[id]/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Product } from "@/models/Product";
import {
  isValidObjectId,
  readJsonBody,
  sanitizeNoSQL,
  toObjectId,
} from "@/lib/security";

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
  if (!isValidObjectId(id)) {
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

  await connectDB();
  const update = {
    $set: parsed.data,
    ...(parsed.data.cost !== undefined ? { $inc: { costRevision: 1 } } : {}),
  };
  const updated = await Product.findOneAndUpdate(
    { _id: toObjectId(id), shopId: toObjectId(session.shopId) },
    update,
    { returnDocument: "after" }
  ).lean();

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
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await connectDB();
  const deleted = await Product.findOneAndDelete({
    _id: toObjectId(id),
    shopId: toObjectId(session.shopId),
  }).lean();

  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}