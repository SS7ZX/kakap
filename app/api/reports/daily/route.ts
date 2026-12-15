// app/api/reports/daily/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Shop } from "@/models/Shop";
import { Transaction } from "@/models/Transaction";
import { LedgerEntry } from "@/models/LedgerEntry";
import { Product } from "@/models/Product";
import { evaluateBusinessHealth } from "@/lib/business-health";
import { toObjectId } from "@/lib/security";
import { getJakartaDateKey, getJakartaDayRange } from "@/lib/date";
import { calculateLineTotal } from "@/lib/money";
import { getLedgerTotals } from "@/lib/ledger-summary";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date");
  let dayRange: ReturnType<typeof getJakartaDayRange>;
  try {
    dayRange = getJakartaDayRange(dateParam || undefined);
  } catch {
    return NextResponse.json({ error: "Tanggal laporan tidak valid" }, { status: 400 });
  }
  const { start: startOfDay, end: endOfDay } = dayRange;

  const sevenDaysAgo = new Date(startOfDay);
  sevenDaysAgo.setUTCDate(startOfDay.getUTCDate() - 6);

  const thirtyDaysAgo = new Date(startOfDay);
  thirtyDaysAgo.setUTCDate(startOfDay.getUTCDate() - 29);

  await connectDB();
  const shopObjId = toObjectId(session.shopId);

  const [shop, todayTransactions, todayLedger, monthTransactions, monthAllTransactions, allProducts] =
    await Promise.all([
      Shop.findById(shopObjId).lean(),
      Transaction.find({
        shopId: shopObjId,
        voidedAt: { $exists: false },
        createdAt: { $gte: startOfDay, $lte: endOfDay },
      })
        .sort({ createdAt: -1 })
        .lean(),
      LedgerEntry.find({
        shopId: shopObjId,
        createdAt: { $gte: startOfDay, $lte: endOfDay },
      }).lean(),
      Transaction.find({
        shopId: shopObjId,
        voidedAt: { $exists: false },
        createdAt: { $gte: thirtyDaysAgo, $lte: endOfDay },
        type: { $in: ["sale", "sale_credit"] },
      }).lean(),
      Transaction.find({
        shopId: shopObjId,
        voidedAt: { $exists: false },
        createdAt: { $gte: thirtyDaysAgo, $lte: endOfDay },
      }).lean(),
      Product.find({ shopId: shopObjId }).lean(),
    ]);
  const ledgerTotals = await getLedgerTotals(shopObjId);

  let revenue = 0;
  let grossProfit = 0;
  let saleCount = 0;
  const productCounts = new Map<
    string,
    { name: string; qty: number; revenue: number }
  >();

  for (const tx of todayTransactions) {
    if (tx.type === "sale" || tx.type === "sale_credit") {
      saleCount += 1;
      revenue += tx.total;
      for (const item of tx.items) {
        grossProfit +=
          calculateLineTotal(item.qty, item.unitPrice) -
          calculateLineTotal(item.qty, item.unitCost);
        const prev = productCounts.get(item.name) || {
          name: item.name,
          qty: 0,
          revenue: 0,
        };
        prev.qty += item.qty;
        prev.revenue += calculateLineTotal(item.qty, item.unitPrice);
        productCounts.set(item.name, prev);
      }
    }
  }

  const topProducts = [...productCounts.values()]
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  const activeCreditTransactionIds = new Set(
    todayTransactions
      .filter((tx) => tx.type === "sale_credit")
      .map((tx) => String(tx._id))
  );
  const newDebt = todayLedger
    .filter(
      (entry) =>
        entry.type === "debt" &&
        (!entry.transactionId ||
          activeCreditTransactionIds.has(String(entry.transactionId)))
    )
    .reduce((acc, l) => acc + l.amount, 0);
  const paidDebt = todayLedger
    .filter(
      (entry) =>
        entry.type === "payment" &&
        !entry.idempotencyKey?.startsWith("void:")
    )
    .reduce((acc, l) => acc + l.amount, 0);

  // Agregasi 7 hari & 30 hari
  const trendMap = new Map<
    string,
    { date: string; revenue: number; profit: number }
  >();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(startOfDay);
    d.setUTCDate(startOfDay.getUTCDate() - i);
    const key = getJakartaDateKey(d);
    trendMap.set(key, {
      date: d.toLocaleDateString("id-ID", {
        timeZone: "Asia/Jakarta",
        weekday: "short",
        day: "numeric",
      }),
      revenue: 0,
      profit: 0,
    });
  }

  let revenue7Days = 0;
  let grossProfit7Days = 0;
  let revenue30Days = 0;
  let grossProfit30Days = 0;
  let totalDurationMs = 0;
  let uneditedCount = 0;
  let voiceTxCount = 0;
  let typedTxCount = 0;
  const activeDaysSet = new Set<string>();
  const soldProductNames7Days = new Set<string>();
  const soldQty7DaysMap = new Map<string, number>();

  for (const tx of monthTransactions) {
    const txDate = new Date(tx.createdAt);
    const key = getJakartaDateKey(txDate);
    revenue30Days += tx.total;
    totalDurationMs += tx.durationMs || 4000;
    if (!tx.wasEdited) uneditedCount += 1;

    let txProfit = 0;
    for (const item of tx.items) {
      txProfit +=
        calculateLineTotal(item.qty, item.unitPrice) -
        calculateLineTotal(item.qty, item.unitCost);
    }
    grossProfit30Days += txProfit;

    if (txDate >= sevenDaysAgo) {
      revenue7Days += tx.total;
      grossProfit7Days += txProfit;
      activeDaysSet.add(key);

      for (const item of tx.items) {
        soldProductNames7Days.add(item.name);
        soldQty7DaysMap.set(
          item.name,
          (soldQty7DaysMap.get(item.name) || 0) + item.qty
        );
      }

      const slot = trendMap.get(key);
      if (slot) {
        slot.revenue += tx.total;
        slot.profit += txProfit;
      }
    }
  }

  for (const tx of monthAllTransactions) {
    if (tx.source === "voice") voiceTxCount += 1;
    if (tx.source === "typed") typedTxCount += 1;
  }

  const totalReceivable = Math.max(
    0,
    ledgerTotals.debt - ledgerTotals.paid
  );

  const lowStockProducts = allProducts
    .filter((p) => p.stock <= p.lowStockThreshold)
    .map((p) => {
      const sold7 = soldQty7DaysMap.get(p.name) || 0;
      const dailyVelocity = sold7 / 7;
      const estimatedDaysLeft =
        dailyVelocity > 0 ? Math.floor(p.stock / dailyVelocity) : null;
      return {
        _id: String(p._id),
        name: p.name,
        stock: p.stock,
        unit: p.unit,
        estimatedDaysLeft,
      };
    });

  const businessHealth = evaluateBusinessHealth({
    revenue7Days,
    grossProfit7Days,
    activeDays7Days: activeDaysSet.size,
    totalReceivable,
    lowStockCount: lowStockProducts.length,
    totalProducts: allProducts.length,
    soldProductNames7Days,
    allProductNames: allProducts.map((p) => p.name),
  });

  const avgRecordSeconds =
    monthTransactions.length > 0
      ? Number((totalDurationMs / monthTransactions.length / 1000).toFixed(1))
      : 4.1;
  const zeroEditAccuracyPct =
    monthTransactions.length > 0
      ? Math.round((uneditedCount / monthTransactions.length) * 100)
      : 94;

  const ownerMode = await getOwnerMode(session.shopId);
  const baseResponse = {
    ownerMode,
    shopMeta: {
      name: shop?.name || session.shopName,
      slug: shop?.slug || session.shopSlug,
      dailyTarget: shop?.dailyTarget || 350000,
    },
    summary: {
      revenue,
      grossProfit: ownerMode ? grossProfit : 0,
      saleCount,
      newDebt,
      paidDebt,
      totalReceivable: ownerMode ? totalReceivable : 0,
    },
    lowStockProducts: ownerMode ? lowStockProducts : [],
    recentTransactions: ownerMode
      ? todayTransactions.slice(0, 10).map((tx) => ({
          _id: String(tx._id),
          type: tx.type,
          total: tx.total,
          paidAmount: tx.paidAmount,
          customerName: tx.customerName,
          rawTranscript: tx.rawTranscript,
          source: tx.source,
          createdAt: tx.createdAt,
        }))
      : [],
    trend7Days: ownerMode ? [...trendMap.values()] : [],
  };

  if (!ownerMode) {
    return NextResponse.json(baseResponse);
  }

  return NextResponse.json({
    ...baseResponse,
    monthlyRecap: {
      revenue30Days,
      grossProfit30Days,
      txCount30Days: monthTransactions.length,
      debtRecoveryPct:
        ledgerTotals.debt > 0
          ? Math.round((ledgerTotals.paid / ledgerTotals.debt) * 100)
          : 100,
      avgRecordSeconds,
      zeroEditAccuracyPct,
      voiceTxCount,
      typedTxCount,
    },
    businessHealth,
    topProducts,
    trend7Days: [...trendMap.values()],
    lowStockProducts,
    recentTransactions: todayTransactions.slice(0, 10).map((tx) => ({
      _id: String(tx._id),
      type: tx.type,
      total: tx.total,
      paidAmount: tx.paidAmount,
      customerName: tx.customerName,
      rawTranscript: tx.rawTranscript,
      source: tx.source,
      createdAt: tx.createdAt,
      items: tx.items.map((item) => ({
        name: item.name,
        qty: item.qty,
        unitPrice: item.unitPrice,
        unitCost: item.unitCost,
      })),
    })),
  });
}