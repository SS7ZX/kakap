// app/api/parse/route.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Product } from "@/models/Product";
import { Customer } from "@/models/Customer";
import { Transaction } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { parseTranscript } from "@/lib/parser";
import { readJsonBody, sanitizeNoSQL, toObjectId } from "@/lib/security";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { getJakartaDayRange } from "@/lib/date";
import { calculateLineTotal } from "@/lib/money";

const ParseRequestSchema = z.object({
  transcript: z.string().min(1, "Ucapan kosong").max(350, "Ucapan terlalu panjang"),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi berakhir. Silakan masuk." }, { status: 401 });
  }

  try {
    await connectDB();
    const limit = await checkPersistentRateLimit(
      `parse:${session.shopId}`,
      40,
      60_000
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan suara dalam 1 menit." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }

    const body = await readJsonBody(req, 4 * 1024);
    if (!body.ok) {
      return NextResponse.json(
        { error: body.error },
        { status: body.status }
      );
    }
    const sanitizedBody = sanitizeNoSQL(body.value);
    const parsed = ParseRequestSchema.safeParse(sanitizedBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Transkrip tidak valid" },
        { status: 400 }
      );
    }

    const shopObjId = toObjectId(session.shopId);

    const [products, customers] = await Promise.all([
      Product.find({ shopId: shopObjId })
        .select("_id name aliases price cost stock unit")
        .lean(),
      Customer.find({ shopId: shopObjId }).select("_id name").lean(),
    ]);

    const result = await parseTranscript(
      parsed.data.transcript,
      products.map((p) => ({
        _id: String(p._id),
        name: p.name,
        aliases: p.aliases || [],
        price: p.price,
        cost: p.cost,
        stock: p.stock,
        unit: p.unit,
      })),
      customers.map((c) => ({
        _id: String(c._id),
        name: c.name,
      }))
    );

    const ownerMode = await getOwnerMode(session.shopId);
    if (!ownerMode) {
      result.items = result.items.map((item) => ({
        ...item,
        unitCost: 0,
        stockAvailable: null,
      }));
    }

    let queryAnswer: string | null = null;
    if (result.intent === "query") {
      const { start: startOfDay, end: endOfDay } = getJakartaDayRange();

      const todayTx = await Transaction.find({
        shopId: shopObjId,
        voidedAt: { $exists: false },
        createdAt: { $gte: startOfDay, $lte: endOfDay },
        type: { $in: ["sale", "sale_credit"] },
      }).lean();

      let revenue = 0;
      let grossProfit = 0;
      for (const tx of todayTx) {
        revenue += tx.total;
        if (ownerMode) {
          for (const it of tx.items) {
            grossProfit += calculateLineTotal(
              it.qty,
              it.unitPrice - it.unitCost
            );
          }
        }
      }

      queryAnswer = ownerMode
        ? `Hari ini tercatat ${todayTx.length} transaksi dengan omzet Rp ${revenue.toLocaleString("id-ID")} dan perkiraan untung kasar Rp ${grossProfit.toLocaleString("id-ID")}.`
        : `Hari ini tercatat ${todayTx.length} transaksi dengan omzet Rp ${revenue.toLocaleString("id-ID")}.`;
    }

    let currentCustomerDebt: number | null = null;
    if (result.intent === "debt_payment" && result.customerId) {
      const entries = await LedgerEntry.find({
        shopId: shopObjId,
        customerId: toObjectId(result.customerId),
      }).lean();
      currentCustomerDebt = ownerMode ? entries.reduce(
        (acc, e) => (e.type === "debt" ? acc + e.amount : acc - e.amount),
        0
      ) : null;
      if (
        result.amount &&
        currentCustomerDebt !== null &&
        result.amount > currentCustomerDebt
      ) {
        result.notes.push(
          `Peringatan: Pembayaran Rp ${result.amount.toLocaleString("id-ID")} melebihi saldo kasbon saat ini (Rp ${currentCustomerDebt.toLocaleString("id-ID")}).`
        );
      }
    }

    return NextResponse.json({
      ...result,
      queryAnswer,
      currentCustomerDebt,
    });
  } catch (error) {
    console.error(
      "Transcript parsing request failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    return NextResponse.json(
      { error: "Gagal menafsirkan ucapan. Silakan coba lagi." },
      { status: 500 }
    );
  }
}