// app/api/customers/[id]/ledger/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Customer } from "@/models/Customer";
import { LedgerEntry } from "@/models/LedgerEntry";
import { isValidObjectId, toObjectId } from "@/lib/security";

const LedgerListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export async function GET(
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

  const parsedQuery = LedgerListQuerySchema.safeParse(
    Object.fromEntries(new URL(req.url).searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json({ error: "Parameter riwayat kasbon tidak valid" }, { status: 400 });
  }
  const { page, pageSize } = parsedQuery.data;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await connectDB();
  const shopObjId = toObjectId(session.shopId);
  const custObjId = toObjectId(id);

  const customer = await Customer.findOne({
    _id: custObjId,
    shopId: shopObjId,
  }).lean();

  if (!customer) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ledgerFilter = {
    shopId: shopObjId,
    customerId: custObjId,
  };
  const [entries, total, totals] = await Promise.all([
    LedgerEntry.find(ledgerFilter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    LedgerEntry.countDocuments(ledgerFilter),
    LedgerEntry.aggregate([
      { $match: ledgerFilter },
      {
        $group: {
          _id: "$type",
          total: { $sum: "$amount" },
        },
      },
    ]),
  ]);
  const balance = totals.reduce(
    (sum, entry) =>
      sum + (entry._id === "debt" ? entry.total : -entry.total),
    0
  );

  return NextResponse.json({
    customer,
    balance,
    entries,
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  });
}