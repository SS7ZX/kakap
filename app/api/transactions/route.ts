// app/api/transactions/route.ts
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB, runWithOptionalTransaction } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Product } from "@/models/Product";
import { Customer } from "@/models/Customer";
import { Transaction } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { ensureDebtBalance } from "@/lib/debt-balance";
import {
  calculateLineTotal,
  hasAtMostTwoDecimalPlaces,
  MAX_TRANSACTION_TOTAL,
} from "@/lib/money";
import {
  escapeRegex,
  isValidObjectId,
  readJsonBody,
  sanitizeNoSQL,
  toObjectId,
} from "@/lib/security";

const SaveTransactionSchema = z.object({
  type: z.enum(["sale", "sale_credit", "restock"]),
  items: z
    .array(
      z.object({
        productId: z.string().nullable().optional(),
        name: z.string().min(1, "Nama barang wajib diisi.").max(80),
        qty: z.number().finite().positive().max(100000)
          .refine(hasAtMostTwoDecimalPlaces, "Qty maksimal 2 desimal"),
        unitPrice: z.number().int().nonnegative().max(100000000),
        unitCost: z.number().int().nonnegative().max(100000000).optional(),
      })
    )
    .max(100)
    .min(1, "Minimal 1 barang dalam transaksi"),
  customerId: z.string().nullable().optional(),
  customerName: z.string().max(80).nullable().optional(),
  paidAmount: z.number().int().nonnegative().max(100000000).optional(),
  source: z.enum(["voice", "typed"]).default("voice"),
  rawTranscript: z.string().max(500).default(""),
  parserSource: z.enum(["gemini", "rule_fallback"]).default("gemini"),
  wasEdited: z.boolean().default(false),
  durationMs: z.number().nonnegative().default(4000),
  idempotencyKey: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah." }, { status: 401 });
  }

  let idempotencyContext: {
    shopId: mongoose.Types.ObjectId;
    key: string;
    requestFingerprint: string;
  } | null = null;

  try {
    const body = await readJsonBody(req);
    if (!body.ok) {
      return NextResponse.json({ error: body.error }, { status: body.status });
    }
    const rawBody = sanitizeNoSQL(body.value);
    const parsed = SaveTransactionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data transaksi tidak valid" },
        { status: 400 }
      );
    }
    if (
      parsed.data.type === "restock" &&
      !(await getOwnerMode(session.shopId))
    ) {
      return NextResponse.json(
        { error: "Kulakan hanya tersedia dalam mode pemilik." },
        { status: 403 }
      );
    }

    await connectDB();
    const shopObjId = toObjectId(session.shopId);
    const requestFingerprint = createHash("sha256")
      .update(JSON.stringify(parsed.data))
      .digest("hex");
    idempotencyContext = {
      shopId: shopObjId,
      key: parsed.data.idempotencyKey,
      requestFingerprint,
    };

    const existingTx = await Transaction.findOne({
      shopId: shopObjId,
      idempotencyKey: parsed.data.idempotencyKey,
    }).lean();

    if (existingTx) {
      if (existingTx.requestFingerprint !== requestFingerprint) {
        return NextResponse.json(
          {
            error:
              "Kunci idempotensi sudah digunakan untuk transaksi berbeda. Periksa riwayat sebelum mencoba lagi.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ ok: true, transaction: existingTx, duplicate: true });
    }

    let createdTx: mongoose.FlattenMaps<unknown> | null = null;
    await runWithOptionalTransaction(async (dbSession) => {
      const processedItems = [];
      let computedTotal = 0;

      for (const item of parsed.data.items) {
        let productDoc = null;
        let previousCost: number | undefined;
        let costRevisionAfter: number | undefined;

        if (item.productId && isValidObjectId(item.productId)) {
          const productQuery = Product.findOne({
            _id: toObjectId(item.productId),
            shopId: shopObjId,
          });
          productDoc = await (dbSession
            ? productQuery.session(dbSession)
            : productQuery);
        }

        if (!productDoc) {
          const productQuery = Product.findOne({
            shopId: shopObjId,
            name: { $regex: new RegExp(`^${escapeRegex(item.name.trim())}$`, "i") },
          });
          productDoc = await (dbSession
            ? productQuery.session(dbSession)
            : productQuery);
        }

        if (!productDoc) {
          if (parsed.data.type !== "restock") {
            throw new Error(`Produk "${item.name}" belum ada di katalog dan tidak dapat dijual.`);
          }
          const defaultCost =
            parsed.data.type === "restock"
              ? item.unitPrice
              : item.unitCost ?? Math.round(item.unitPrice * 0.7);
          const created = await Product.create(
            [
              {
                shopId: shopObjId,
                name: item.name.trim(),
                aliases: [],
                price: item.unitPrice,
                cost: defaultCost,
                stock: parsed.data.type === "restock" ? item.qty : 0,
                unit: "pcs",
                lowStockThreshold: 5,
                isPublic: true,
              },
            ],
            dbSession ? { session: dbSession } : undefined
          );
          productDoc = created[0];
        } else {
          if (parsed.data.type === "restock") {
            previousCost = productDoc.cost;
            productDoc.stock += item.qty;
            if (item.unitPrice > 0) {
              productDoc.cost = item.unitPrice;
              productDoc.costRevision += 1;
              costRevisionAfter = productDoc.costRevision;
            }
          } else {
            const stockQuery = Product.findOneAndUpdate(
              {
                _id: productDoc._id,
                shopId: shopObjId,
                stock: { $gte: item.qty },
              },
              { $inc: { stock: -item.qty } },
              {
                returnDocument: "after",
                ...(dbSession ? { session: dbSession } : {}),
              }
            );
            const decremented = await stockQuery;
            if (!decremented) {
              throw new Error(
                `Stok ${productDoc.name} tidak cukup. Tersedia ${productDoc.stock}, diminta ${item.qty}.`
              );
            }
            productDoc = decremented;
          }
          if (parsed.data.type === "restock") {
            await productDoc.save(dbSession ? { session: dbSession } : undefined);
          }
        }

        const unitCost =
          parsed.data.type === "restock"
            ? item.unitPrice
            : productDoc.cost;
        const resolvedUnitPrice =
          parsed.data.type === "restock"
            ? item.unitPrice
            : productDoc.price;
        const lineTotal = calculateLineTotal(item.qty, resolvedUnitPrice);
        computedTotal += lineTotal;
        if (
          !Number.isSafeInteger(computedTotal) ||
          computedTotal > MAX_TRANSACTION_TOTAL
        ) {
          throw new Error(
            `Total transaksi melebihi batas Rp ${MAX_TRANSACTION_TOTAL.toLocaleString("id-ID")}.`
          );
        }

        processedItems.push({
          productId: productDoc._id,
          name: productDoc.name,
          qty: item.qty,
          unitPrice: resolvedUnitPrice,
          unitCost,
          ...(parsed.data.type === "restock"
            ? { previousCost, costRevisionAfter }
            : {}),
        });
      }

      let resolvedCustomerId: mongoose.Types.ObjectId | undefined;
      let resolvedCustomerName: string | undefined;

      if (parsed.data.type === "sale_credit") {
        if (!parsed.data.customerName?.trim() && !parsed.data.customerId) {
          throw new Error("Nama pelanggan wajib diisi untuk transaksi kasbon.");
        }

        let customerDoc = null;
        if (parsed.data.customerId && isValidObjectId(parsed.data.customerId)) {
          const customerQuery = Customer.findOne({
            _id: toObjectId(parsed.data.customerId),
            shopId: shopObjId,
          });
          customerDoc = await (dbSession
            ? customerQuery.session(dbSession)
            : customerQuery);
        }

        if (!customerDoc && parsed.data.customerName) {
          const customerQuery = Customer.findOne({
            shopId: shopObjId,
            name: {
              $regex: new RegExp(`^${escapeRegex(parsed.data.customerName.trim())}$`, "i"),
            },
          });
          customerDoc = await (dbSession
            ? customerQuery.session(dbSession)
            : customerQuery);
        }

        if (!customerDoc && parsed.data.customerName) {
          const createdCust = await Customer.create(
            [
              {
                shopId: shopObjId,
                name: parsed.data.customerName.trim(),
                debtBalance: 0,
              },
            ],
            dbSession ? { session: dbSession } : undefined
          );
          customerDoc = createdCust[0];
        }

        if (customerDoc) {
          resolvedCustomerId = customerDoc._id as mongoose.Types.ObjectId;
          resolvedCustomerName = customerDoc.name;
        }
      }

      const finalPaid =
        parsed.data.type === "sale"
          ? computedTotal
          : parsed.data.type === "sale_credit"
            ? Math.min(computedTotal, parsed.data.paidAmount ?? 0)
            : computedTotal;

      if (
        parsed.data.type === "sale_credit" &&
        (parsed.data.paidAmount ?? 0) > computedTotal
      ) {
        throw new Error("Pembayaran kasbon tidak boleh melebihi total penjualan.");
      }

      const [tx] = await Transaction.create(
        [
          {
            shopId: shopObjId,
            type: parsed.data.type,
            items: processedItems,
            total: computedTotal,
            customerId: resolvedCustomerId,
            customerName: resolvedCustomerName,
            paidAmount: finalPaid,
            source: parsed.data.source,
            rawTranscript: parsed.data.rawTranscript,
            parserSource: parsed.data.parserSource,
            wasEdited: parsed.data.wasEdited,
            durationMs: parsed.data.durationMs,
            idempotencyKey: parsed.data.idempotencyKey,
            requestFingerprint,
          },
        ],
        dbSession ? { session: dbSession } : undefined
      );

      const remainingDebt = computedTotal - finalPaid;
      if (
        parsed.data.type === "sale_credit" &&
        resolvedCustomerId &&
        remainingDebt > 0
      ) {
        const debtCustomer = await Customer.findOne({
          _id: resolvedCustomerId,
          shopId: shopObjId,
        }).session(dbSession);
        if (!debtCustomer) {
          throw new Error("Pelanggan tidak ditemukan di buku kasbon.");
        }
        await ensureDebtBalance(debtCustomer, shopObjId, dbSession);

        const ringkasan = processedItems
          .map((i) => `${i.qty} ${i.name}`)
          .join(", ");
        const notePrefix =
          finalPaid > 0
            ? `Sisa kasbon (DP Rp ${finalPaid.toLocaleString("id-ID")})`
            : "Kasbon";
        await LedgerEntry.create(
          [
            {
              shopId: shopObjId,
              customerId: resolvedCustomerId,
              type: "debt",
              amount: remainingDebt,
              transactionId: tx._id,
              note: `${notePrefix}: ${ringkasan}`,
            },
          ],
          dbSession ? { session: dbSession } : undefined
        );
        const balanceUpdated = await Customer.updateOne(
          { _id: resolvedCustomerId, shopId: shopObjId },
          { $inc: { debtBalance: remainingDebt } },
          dbSession ? { session: dbSession } : undefined
        );
        if (balanceUpdated.matchedCount !== 1) {
          throw new Error("Gagal memperbarui saldo kasbon pelanggan.");
        }
      }

      createdTx = tx.toObject() as mongoose.FlattenMaps<unknown>;
    });

    return NextResponse.json({ ok: true, transaction: createdTx });
  } catch (err) {
    if (
      idempotencyContext &&
      err instanceof mongoose.mongo.MongoServerError &&
      err.code === 11000
    ) {
      const duplicate = await Transaction.findOne({
        shopId: idempotencyContext.shopId,
        idempotencyKey: idempotencyContext.key,
      }).lean();
      if (duplicate) {
        if (duplicate.requestFingerprint !== idempotencyContext.requestFingerprint) {
          return NextResponse.json(
            {
              error:
                "Kunci idempotensi sudah digunakan untuk transaksi berbeda. Periksa riwayat sebelum mencoba lagi.",
            },
            { status: 409 }
          );
        }
        return NextResponse.json({ ok: true, transaction: duplicate, duplicate: true });
      }
    }
    const message =
      err instanceof Error ? err.message : "Gagal menyimpan transaksi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}