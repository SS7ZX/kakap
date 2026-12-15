import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB, runWithOptionalTransaction } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Transaction } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Product } from "@/models/Product";
import { Customer } from "@/models/Customer";
import { ensureDebtBalance } from "@/lib/debt-balance";
import {
  isValidObjectId,
  readJsonBody,
  sanitizeNoSQL,
  toObjectId,
} from "@/lib/security";

const VoidSchema = z.object({
  reason: z.string().trim().min(1).max(200),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json({ error: "Aktifkan mode pemilik terlebih dahulu" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: "Transaksi tidak ditemukan" }, { status: 404 });
  }

  const body = await readJsonBody(req, 16 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = VoidSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json({ error: "Alasan koreksi wajib diisi" }, { status: 400 });
  }

  await connectDB();
  const shopId = toObjectId(session.shopId);
  const txId = toObjectId(id);
  let cashInReversal = 0;
  let cashOutReversal = 0;

  try {
    await runWithOptionalTransaction(async (dbSession) => {
    const txQuery = Transaction.findOneAndUpdate(
      {
        _id: txId,
        shopId,
        voidedAt: { $exists: false },
      },
      {
        $set: {
          voidedAt: new Date(),
          voidReason: parsed.data.reason,
        },
      },
      {
        returnDocument: "before",
        ...(dbSession ? { session: dbSession } : {}),
      }
    );
    const tx = await txQuery;
    if (!tx) {
      throw new Error("Transaksi tidak ditemukan atau sudah dikoreksi.");
    }

    if (tx.type === "restock") {
      cashInReversal =
        tx.paidAmount > 0 ? tx.paidAmount : tx.total;
    } else {
      cashOutReversal = tx.paidAmount;
    }

    for (const item of tx.items) {
      if (!item.productId) continue;
      const productQuery = Product.findOne({
        _id: item.productId,
        shopId,
      });
      const product = await (dbSession
        ? productQuery.session(dbSession)
        : productQuery);
      if (!product) {
        throw new Error("Barang transaksi sudah tidak ada di stok; koreksi dibatalkan.");
      }
      if (tx.type === "restock") {
        if (product.stock < item.qty) {
          throw new Error(
            `Stok ${product.name} sudah terpakai; kembalikan stok tersebut sebelum membatalkan kulakan.`
          );
        }
        product.stock -= item.qty;
        if (
          item.previousCost !== undefined &&
          item.costRevisionAfter !== undefined &&
          product.costRevision === item.costRevisionAfter
        ) {
          product.cost = item.previousCost;
          product.costRevision += 1;
        }
      } else {
        product.stock += item.qty;
      }
      await product.save(dbSession ? { session: dbSession } : undefined);
    }

    if (tx.type === "sale_credit" && tx.customerId) {
      const remainingDebt = tx.total - tx.paidAmount;
      if (remainingDebt > 0) {
        const laterPaymentQuery = LedgerEntry.findOne({
          shopId,
          customerId: tx.customerId,
          type: "payment",
          createdAt: { $gt: tx.createdAt },
          idempotencyKey: { $not: /^void:/ },
        });
        const laterPayment = await (dbSession
          ? laterPaymentQuery.session(dbSession)
          : laterPaymentQuery);
        if (laterPayment) {
          throw new Error(
            "Kasbon sudah dicicil setelah transaksi ini; selesaikan rekonsiliasi pelanggan sebelum membatalkan."
          );
        }
        const customerQuery = Customer.findOne({
          _id: tx.customerId,
          shopId,
        });
        const customer = await (dbSession
          ? customerQuery.session(dbSession)
          : customerQuery);
        if (!customer) {
          throw new Error("Pelanggan transaksi tidak ditemukan.");
        }
        const balance = await ensureDebtBalance(customer, shopId, dbSession);
        if (balance < remainingDebt) {
          throw new Error(
            "Saldo kasbon tidak cocok dengan transaksi ini; koreksi dibatalkan agar saldo tidak rusak."
          );
        }
        const reversedDebt = remainingDebt;
        if (reversedDebt > 0) {
          const updatedCustomer = await Customer.findOneAndUpdate(
            {
              _id: tx.customerId,
              shopId,
              debtBalance: { $gte: reversedDebt },
            },
            { $inc: { debtBalance: -reversedDebt } },
            dbSession
              ? { returnDocument: "after", session: dbSession }
              : { returnDocument: "after" }
          );
          if (!updatedCustomer) {
            throw new Error("Saldo kasbon berubah. Coba koreksi transaksi lagi.");
          }
          await LedgerEntry.create(
            [{
              shopId,
              customerId: tx.customerId,
              type: "payment",
              amount: reversedDebt,
              transactionId: tx._id,
              note: `Pembatalan transaksi: ${parsed.data.reason}`,
              idempotencyKey: `void:${tx.idempotencyKey}`,
            }],
            dbSession ? { session: dbSession } : undefined
          );
        }
      }
    }

    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengoreksi transaksi.";
    const status =
      message.includes("Transaksi tidak ditemukan") ? 404 :
      message.includes("sudah dicicil") ||
      message.includes("sudah terpakai") ||
      message.includes("tidak cocok") ||
      message.includes("sudah tidak ada") ||
      message.includes("Saldo kasbon berubah")
        ? 409
        : 400;
    return NextResponse.json({ error: message }, { status });
  }

  return NextResponse.json({
    ok: true,
    cashInReversal,
    cashOutReversal,
  });
}
