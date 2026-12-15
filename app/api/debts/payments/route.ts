import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB, runWithOptionalTransaction } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Customer } from "@/models/Customer";
import type { ICustomer } from "@/models/Customer";
import { LedgerEntry } from "@/models/LedgerEntry";
import { ensureDebtBalance } from "@/lib/debt-balance";
import {
  escapeRegex,
  isValidObjectId,
  readJsonBody,
  sanitizeNoSQL,
  toObjectId,
} from "@/lib/security";

const DebtPaymentSchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  amount: z.number().int().positive("Nominal pembayaran harus lebih dari 0").max(100000000),
  note: z.string().max(200).optional(),
  idempotencyKey: z.string().min(8).max(100),
}).refine(
  (value) =>
    Boolean(value.customerName?.trim()) ||
    Boolean(value.customerId && isValidObjectId(value.customerId)),
  { message: "Pilih pelanggan yang membayar.", path: ["customerId"] }
);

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
  const parsed = DebtPaymentSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data pembayaran tidak valid" },
      { status: 400 }
    );
  }

  await connectDB();
  const shopObjId = toObjectId(session.shopId);
  let customer: ICustomer | null = null;
  let duplicatePayment = false;

  const matchesExistingPayment = async (entry: {
    amount: number;
    customerId: mongoose.Types.ObjectId;
  }) => {
    if (entry.amount !== parsed.data.amount) return false;
    if (
      parsed.data.customerId &&
      isValidObjectId(parsed.data.customerId) &&
      entry.customerId.toString() !== parsed.data.customerId.toLowerCase()
    ) {
      return false;
    }
    if (parsed.data.customerName?.trim()) {
      const savedCustomer = await Customer.findOne({
        _id: entry.customerId,
        shopId: shopObjId,
      }).select("name").lean();
      if (
        savedCustomer?.name.trim().toLowerCase() !==
        parsed.data.customerName.trim().toLowerCase()
      ) {
        return false;
      }
    }
    return true;
  };

  try {
    await runWithOptionalTransaction(async (dbSession) => {
      const existing = await LedgerEntry.findOne({
        shopId: shopObjId,
        idempotencyKey: parsed.data.idempotencyKey,
      }).lean();
      if (existing) {
        if (!(await matchesExistingPayment(existing))) {
          throw new Error("Kunci idempotensi telah dipakai untuk pembayaran berbeda.");
        }
        duplicatePayment = true;
        return;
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

      const balance = await ensureDebtBalance(customer, shopObjId, dbSession);
      if (parsed.data.amount > balance) {
        throw new Error(
          `Pembayaran Rp ${parsed.data.amount.toLocaleString("id-ID")} melebihi saldo kasbon Rp ${balance.toLocaleString("id-ID")}.`
        );
      }
      const atomicCustomer = await Customer.findOneAndUpdate(
        {
          _id: customer._id,
          shopId: shopObjId,
          debtBalance: { $gte: parsed.data.amount },
        },
        { $inc: { debtBalance: -parsed.data.amount } },
        dbSession
          ? { returnDocument: "after", session: dbSession }
          : { returnDocument: "after" }
      );
      if (!atomicCustomer) {
        throw new Error("Saldo kasbon tidak cukup untuk pembayaran ini.");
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
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      const existing = await LedgerEntry.findOne({
        shopId: shopObjId,
        idempotencyKey: parsed.data.idempotencyKey,
      }).lean();
      if (existing && await matchesExistingPayment(existing)) {
        return NextResponse.json({ ok: true, duplicate: true });
      }
      return NextResponse.json(
        { error: "Kunci idempotensi telah dipakai untuk pembayaran berbeda." },
        { status: 409 }
      );
    }
    const message =
      error instanceof Error ? error.message : "Gagal mencatat pembayaran";
    if (message.includes("Kunci idempotensi")) {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    if (message.includes("Pelanggan tidak ditemukan")) {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, ...(duplicatePayment ? { duplicate: true } : {}) });
}
