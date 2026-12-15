import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { sanitizeNoSQL, toObjectId } from "@/lib/security";
import { Customer } from "@/models/Customer";
import { LedgerEntry } from "@/models/LedgerEntry";

const CreateCustomerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phoneMasked: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(30).optional(),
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
  const shopId = toObjectId(session.shopId);
  const customers = await Customer.find({ shopId }).sort({ name: 1 }).lean();

  const data = await Promise.all(
    customers.map(async (customer) => {
      const entries = await LedgerEntry.find({
        shopId,
        customerId: customer._id,
      })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean();
      const allEntries = await LedgerEntry.find({
        shopId,
        customerId: customer._id,
      })
        .select("type amount")
        .lean();
      const balance = allEntries.reduce(
        (sum, entry) =>
          sum + (entry.type === "debt" ? entry.amount : -entry.amount),
        0
      );
      return { ...customer, balance, recentEntries: entries };
    })
  );

  return NextResponse.json({ customers: data });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const body = sanitizeNoSQL(await req.json());
  const parsed = CreateCustomerSchema.safeParse(body);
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
