import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB, runWithOptionalTransaction } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Transaction } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Product } from "@/models/Product";
import { Customer } from "@/models/Customer";
import { ensureDebtBalance } from "@/lib/debt-balance";
import { isValidObjectId, sanitizeNoSQL, toObjectId } from "@/lib/security";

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

  const parsed = VoidSchema.safeParse(sanitizeNoSQL(await req.json()));
  if (!parsed.success) {
    return NextResponse.json({ error: "Alasan koreksi wajib diisi" }, { status: 400 });
  }

  await connectDB();
  const shopId = toObjectId(session.shopId);
  const txId = toObjectId(id);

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
        new: false,
        ...(dbSession ? { session: dbSession } : {}),
      }
    );
    const tx = await txQuery;
    if (!tx) {
      throw new Error("Transaksi tidak ditemukan atau sudah dikoreksi.");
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
      if (!product) continue;
      if (tx.type === "restock") {
        product.stock = Math.max(0, product.stock - item.qty);
        if (item.previousCost !== undefined) {
          product.cost = item.previousCost;
        }
      } else {
        product.stock += item.qty;
      }
      await product.save(dbSession ? { session: dbSession } : undefined);
    }

    if (tx.type === "sale_credit" && tx.customerId) {
      const remainingDebt = tx.total - tx.paidAmount;
      if (remainingDebt > 0) {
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
        const reversedDebt = Math.min(remainingDebt, balance);
        if (reversedDebt > 0) {
          const updatedCustomer = await Customer.findOneAndUpdate(
            {
              _id: tx.customerId,
              shopId,
              debtBalance: { $gte: reversedDebt },
            },
            { $inc: { debtBalance: -reversedDebt } },
            dbSession ? { new: true, session: dbSession } : { new: true }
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

  return NextResponse.json({ ok: true });
}
