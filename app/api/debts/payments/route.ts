import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB, runWithOptionalTransaction } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Customer } from "@/models/Customer";
import type { ICustomer } from "@/models/Customer";
import { LedgerEntry } from "@/models/LedgerEntry";
import {
  escapeRegex,
  isValidObjectId,
  sanitizeNoSQL,
  toObjectId,
} from "@/lib/security";

const DebtPaymentSchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  amount: z.number().finite().positive("Nominal pembayaran harus lebih dari 0").max(100000000),
  note: z.string().max(200).optional(),
  idempotencyKey: z.string().min(8).max(100).optional(),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const body = sanitizeNoSQL(await req.json());
  const parsed = DebtPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data pembayaran tidak valid" },
      { status: 400 }
    );
  }

  await connectDB();
  const shopObjId = toObjectId(session.shopId);
  let customer: ICustomer | null = null;

  try {
    await runWithOptionalTransaction(async (dbSession) => {
      if (parsed.data.idempotencyKey) {
        const existing = await LedgerEntry.findOne({
          shopId: shopObjId,
          idempotencyKey: parsed.data.idempotencyKey,
        }).lean();
        if (existing) {
          customer = await Customer.findOne({
            _id: existing.customerId,
            shopId: shopObjId,
          });
          return;
        }
      }

      if (parsed.data.customerId && isValidObjectId(parsed.data.customerId)) {
        const customerQuery = Customer.findOne({
          _id: toObjectId(parsed.data.customerId),
          shopId: shopObjId,
        });
        customer = await (dbSession
          ? customerQuery.session(dbSession)
          : customerQuery);
      } else if (parsed.data.customerName) {
        const customerQuery = Customer.findOne({
          shopId: shopObjId,
          name: {
            $regex: new RegExp(
              `^${escapeRegex(parsed.data.customerName.trim())}$`,
              "i"
            ),
          },
        });
        customer = await (dbSession
          ? customerQuery.session(dbSession)
          : customerQuery);
      }

      if (!customer) {
        throw new Error("Pelanggan tidak ditemukan di buku kasbon");
      }

      const entries = await LedgerEntry.find({
        shopId: shopObjId,
        customerId: customer._id,
      }).lean();
      const balance = entries.reduce(
        (sum, entry) =>
          sum + (entry.type === "debt" ? entry.amount : -entry.amount),
        0
      );
      if (parsed.data.amount > Math.max(0, balance)) {
        throw new Error(
          `Pembayaran Rp ${parsed.data.amount.toLocaleString("id-ID")} melebihi saldo kasbon Rp ${Math.max(0, balance).toLocaleString("id-ID")}.`
        );
      }

      await LedgerEntry.create(
        [
          {
            shopId: shopObjId,
            customerId: customer._id,
            type: "payment",
            amount: parsed.data.amount,
            note: parsed.data.note || "Pembayaran kasbon",
            idempotencyKey: parsed.data.idempotencyKey,
          },
        ],
        dbSession ? { session: dbSession } : undefined
      );
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mencatat pembayaran";
    if (message.includes("Pelanggan tidak ditemukan")) {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
