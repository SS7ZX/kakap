import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { readJsonBody, sanitizeNoSQL, toObjectId } from "@/lib/security";
import { Customer } from "@/models/Customer";
import { getCustomerList } from "@/lib/customer-list";

const CreateCustomerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phoneMasked: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(30).optional(),
});

const CustomerListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(80).default(""),
  filter: z.enum(["all", "debt", "paid"]).default("all"),
});

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const parsedQuery = CustomerListQuerySchema.safeParse(
    Object.fromEntries(searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json({ error: "Parameter daftar pelanggan tidak valid" }, { status: 400 });
  }
  const { page, pageSize, search, filter } = parsedQuery.data;

  await connectDB();
  const shopId = toObjectId(session.shopId);
  const data = await getCustomerList(shopId, {
    page,
    pageSize,
    search,
    filter,
  });
  return NextResponse.json(data);
}

export async function POST(req: Request) {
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
  const parsed = CreateCustomerSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data pelanggan tidak valid" },
      { status: 400 }
    );
  }

  await connectDB();
  const existing = await Customer.findOne({
    shopId: toObjectId(session.shopId),
    name: parsed.data.name,
  });
  if (existing) {
    return NextResponse.json({ ok: true, customer: existing });
  }

  const customer = await Customer.create({
    ...parsed.data,
    shopId: toObjectId(session.shopId),
    debtBalance: 0,
  });
  return NextResponse.json({ ok: true, customer }, { status: 201 });
}
