// app/api/reports/daily/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { Shop } from "@/models/Shop";
import { Transaction } from "@/models/Transaction";
import { evaluateBusinessHealth } from "@/lib/business-health";
import { toObjectId } from "@/lib/security";
import { getJakartaDateKey, getJakartaDayRange } from "@/lib/date";
import { getLedgerTotals } from "@/lib/ledger-summary";
import { getProductReportMetrics } from "@/lib/product-report-metrics";
import {
  getMonthlyReportMetrics,
  getTodaySalesMetrics,
} from "@/lib/daily-report-metrics";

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
  const ownerMode = await getOwnerMode(session.shopId);

  const [shop, todayMetrics, dailyLedgerTotals, recentTransactions, reportMetrics, ledgerTotals] =
    await Promise.all([
      Shop.findById(shopObjId).lean(),
      getTodaySalesMetrics({
        shopId: shopObjId,
        start: startOfDay,
        end: endOfDay,
        includeTopProducts: ownerMode,
      }),
      getLedgerTotals(shopObjId, { start: startOfDay, end: endOfDay }),
      ownerMode
        ? Transaction.find({
            shopId: shopObjId,
            voidedAt: { $exists: false },
            createdAt: { $gte: startOfDay, $lte: endOfDay },
          })
            .sort({ createdAt: -1, _id: -1 })
            .limit(10)
            .lean()
        : Promise.resolve([]),
      ownerMode
        ? getMonthlyReportMetrics({
            shopId: shopObjId,
            start: thirtyDaysAgo,
            sevenDaysAgo,
            end: endOfDay,
          })
        : Promise.resolve(null),
      ownerMode
        ? getLedgerTotals(shopObjId)
        : Promise.resolve({ debt: 0, paid: 0 }),
    ]);
  const soldProducts = reportMetrics?.products || [];
  const productReportMetrics = ownerMode
    ? await getProductReportMetrics(
        shopObjId,
        soldProducts.map((product) => product._id)
      )
    : null;

  const revenue = todayMetrics.revenue;
  const grossProfit = todayMetrics.grossProfit;
  const saleCount = todayMetrics.saleCount;
  const topProducts = todayMetrics.topProducts;
  const newDebt = dailyLedgerTotals.debt;
  const paidDebt = dailyLedgerTotals.paid;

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
  const activeDaysSet = new Set<string>();
  const soldQty7DaysMap = new Map<string, number>();
  for (const metric of reportMetrics?.trend || []) {
    const slot = trendMap.get(metric._id);
    if (!slot) continue;
    slot.revenue = metric.revenue;
    slot.profit = metric.profit;
    revenue7Days += metric.revenue;
    grossProfit7Days += metric.profit;
    if (metric.saleCount > 0) activeDaysSet.add(metric._id);
  }
  for (const product of soldProducts) {
    soldQty7DaysMap.set(product._id, product.qty);
  }

  const totalReceivable = Math.max(0, ledgerTotals.debt - ledgerTotals.paid);

  const lowStockProducts = (productReportMetrics?.lowStockProducts || [])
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
    lowStockCount: productReportMetrics?.lowStockCount || 0,
    totalProducts: productReportMetrics?.totalProducts || 0,
    slowMovingProductNames: productReportMetrics?.slowMovingProductNames || [],
  });

  const avgRecordSeconds =
    (reportMetrics?.transactionCount || 0) > 0
      ? Number(
          (
            (reportMetrics?.durationMs || 0) /
            (reportMetrics?.transactionCount || 1) /
            1000
          ).toFixed(1)
        )
      : 4.1;
  const zeroEditAccuracyPct =
    (reportMetrics?.transactionCount || 0) > 0
      ? Math.round(
          ((reportMetrics?.uneditedCount || 0) /
            (reportMetrics?.transactionCount || 1)) *
            100
        )
      : 94;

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
    ? recentTransactions.map((tx) => ({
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
      revenue30Days: reportMetrics?.revenue || 0,
      grossProfit30Days: reportMetrics?.grossProfit || 0,
      txCount30Days: reportMetrics?.transactionCount || 0,
      debtRecoveryPct:
        ledgerTotals.debt > 0
          ? Math.round((ledgerTotals.paid / ledgerTotals.debt) * 100)
          : 100,
      avgRecordSeconds,
      zeroEditAccuracyPct,
      voiceTxCount: reportMetrics?.voiceTxCount || 0,
      typedTxCount: reportMetrics?.typedTxCount || 0,
    },
    businessHealth,
    topProducts,
    trend7Days: [...trendMap.values()],
    lowStockProducts,
    recentTransactions: recentTransactions.map((tx) => ({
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