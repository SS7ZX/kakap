// app/api/customers/[id]/ledger/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Customer } from "@/models/Customer";
import { LedgerEntry } from "@/models/LedgerEntry";
import { isValidObjectId, toObjectId } from "@/lib/security";

export async function GET(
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
  const shopObjId = toObjectId(session.shopId);
  const custObjId = toObjectId(id);

  const customer = await Customer.findOne({
    _id: custObjId,
    shopId: shopObjId,
  }).lean();

  if (!customer) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const entries = await LedgerEntry.find({
    shopId: shopObjId,
    customerId: custObjId,
  })
    .sort({ createdAt: -1 })
    .lean();

  const balance = entries.reduce(
    (acc, item) => (item.type === "debt" ? acc + item.amount : acc - item.amount),
    0
  );

  return NextResponse.json({ customer, balance, entries });
}