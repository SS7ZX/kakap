import { NextResponse } from "next/server";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { getJakartaDayRange, getJakartaDateKey } from "@/lib/date";
import { evaluateBusinessHealth } from "@/lib/business-health";
import { isVoidCorrection } from "@/lib/close-day";
import { fetchAllPages } from "@/lib/supabase/pagination";
import { summarizeProductSales } from "@/lib/product-sales";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  let dayRange: ReturnType<typeof getJakartaDayRange>;
  try {
    dayRange = getJakartaDayRange(searchParams.get("date") || undefined);
  } catch {
    return NextResponse.json({ error: "Tanggal laporan tidak valid" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const ownerMode = await getOwnerMode(session.shopId);
  const thirtyDaysAgo = new Date(dayRange.start);
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [
    { data: shop, error: shopError },
    { data: transactions, error: transactionsError },
    { data: ledger, error: ledgerError },
    { data: products, error: productsError },
  ] = await Promise.all([
    supabase
      .from("shops")
      .select("name,slug,daily_target")
      .eq("id", session.shopId)
      .maybeSingle(),
    fetchAllPages((from, to) =>
      supabase
        .from("transactions")
        .select("id,type,total,paid_amount,customer_name,raw_transcript,source,was_edited,duration_ms,voided_at,created_at,transaction_items(name,qty,unit_price,unit_cost)")
        .eq("shop_id", session.shopId)
        .gte("created_at", thirtyDaysAgo.toISOString())
        .lte("created_at", dayRange.end.toISOString())
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("ledger_entries")
        .select("type,amount,created_at,idempotency_key")
        .eq("shop_id", session.shopId)
        .lte("created_at", dayRange.end.toISOString())
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("products")
        .select("id,name,stock,unit,low_stock_threshold,price,cost")
        .eq("shop_id", session.shopId)
        .order("id", { ascending: true })
        .range(from, to)
    ),
  ]);
  if (shopError || transactionsError || ledgerError || productsError) {
    console.error("Daily report query failed", {
      shop: shopError?.code,
      transactions: transactionsError?.code,
      ledger: ledgerError?.code,
      products: productsError?.code,
    });
    return NextResponse.json(
      { error: "Laporan belum dapat dimuat. Coba lagi." },
      { status: 500 }
    );
  }

  const allTransactions = (transactions ?? []).filter((tx) => !tx.voided_at);
  const todayTransactions = allTransactions.filter(
    (tx) =>
      new Date(tx.created_at).getTime() >= dayRange.start.getTime() &&
      new Date(tx.created_at).getTime() <= dayRange.end.getTime()
  );
  const todayLedger = (ledger ?? []).filter(
    (entry) =>
      new Date(entry.created_at).getTime() >= dayRange.start.getTime() &&
      new Date(entry.created_at).getTime() <= dayRange.end.getTime()
  );

  const revenue = todayTransactions
    .filter((tx) => tx.type !== "restock")
    .reduce((sum, tx) => sum + Number(tx.total), 0);
  const grossProfit = todayTransactions
    .filter((tx) => tx.type !== "restock")
    .reduce((sum, tx) => {
      const items = tx.transaction_items ?? [];
      return sum + items.reduce(
        (line, item) =>
          line + (Number(item.unit_price) - Number(item.unit_cost)) * Number(item.qty),
        0
      );
    }, 0);
  const saleCount = todayTransactions.filter((tx) => tx.type !== "restock").length;
  const newDebt = todayLedger
    .filter((entry) => entry.type === "debt")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const paidDebt = todayLedger
    .filter(
      (entry) =>
        entry.type === "payment" && !isVoidCorrection(entry.idempotency_key)
    )
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const totalDebt = (ledger ?? [])
    .filter((entry) => entry.type === "debt")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const totalPaid = (ledger ?? [])
    .filter((entry) => entry.type === "payment")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const totalReceivable = Math.max(0, totalDebt - totalPaid);

  const trendMap = new Map<
    string,
    { date: string; revenue: number; profit: number }
  >();
  for (let i = 6; i >= 0; i--) {
    const date = new Date(dayRange.start);
    date.setUTCDate(date.getUTCDate() - i);
    const key = getJakartaDateKey(date);
    trendMap.set(key, {
      date: date.toLocaleDateString("id-ID", {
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
  const activeDays = new Set<string>();
  const recentCutoff = new Date(dayRange.start);
  recentCutoff.setUTCDate(recentCutoff.getUTCDate() - 6);
  for (const tx of allTransactions) {
    const txDate = new Date(tx.created_at);
    if (tx.type === "restock" || txDate < recentCutoff) continue;
    const key = getJakartaDateKey(txDate);
    const slot = trendMap.get(key);
    const profit = (tx.transaction_items ?? []).reduce(
      (sum, item) =>
        sum + (Number(item.unit_price) - Number(item.unit_cost)) * Number(item.qty),
      0
    );
    if (slot) {
      slot.revenue += Number(tx.total);
      slot.profit += profit;
    }
    revenue7Days += Number(tx.total);
    grossProfit7Days += profit;
    activeDays.add(key);
  }

  const { soldByProduct: soldMap, soldInRecentPeriodByProduct: sold7Map } =
    summarizeProductSales(
      allTransactions.map((tx) => ({
        type: tx.type,
        createdAt: tx.created_at,
        items: tx.transaction_items ?? [],
      })),
      recentCutoff
    );
  const lowStockProducts = (products ?? [])
    .filter((product) => Number(product.stock) <= Number(product.low_stock_threshold))
    .map((product) => {
      const sold7 = sold7Map.get(product.name) ?? 0;
      const dailyVelocity = sold7 / 7;
      return {
        _id: product.id,
        name: product.name,
        stock: Number(product.stock),
        unit: product.unit,
        estimatedDaysLeft:
          dailyVelocity > 0 ? Math.floor(Number(product.stock) / dailyVelocity) : null,
      };
    });

  const totalProducts = (products ?? []).length;
  const businessHealth = evaluateBusinessHealth({
    revenue7Days,
    grossProfit7Days,
    activeDays7Days: activeDays.size,
    totalReceivable,
    lowStockCount: lowStockProducts.length,
    totalProducts,
    slowMovingProductNames: [],
  });

  const voiceTxCount = allTransactions.filter((tx) => tx.source === "voice").length;
  const typedTxCount = allTransactions.filter((tx) => tx.source === "typed").length;
  const txCount30Days = allTransactions.length;
  const revenue30Days = allTransactions
    .filter((tx) => tx.type !== "restock")
    .reduce((sum, tx) => sum + Number(tx.total), 0);
  const grossProfit30Days = allTransactions
    .filter((tx) => tx.type !== "restock")
    .reduce(
      (sum, tx) =>
        sum +
        (tx.transaction_items ?? []).reduce(
          (line, item) =>
            line +
            (Number(item.unit_price) - Number(item.unit_cost)) * Number(item.qty),
          0
        ),
      0
    );
  const topProducts = [...soldMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, qty]) => ({ name, qty }));

  const baseResponse = {
    ownerMode,
    shopMeta: {
      name: shop?.name || session.shopName,
      slug: shop?.slug || session.shopSlug,
      dailyTarget: shop?.daily_target || 350000,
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
          _id: tx.id,
          type: tx.type,
          total: Number(tx.total),
          paidAmount: Number(tx.paid_amount),
          customerName: tx.customer_name,
          rawTranscript: tx.raw_transcript,
          source: tx.source,
          createdAt: tx.created_at,
          items: (tx.transaction_items ?? []).map((item) => ({
            name: item.name,
            qty: Number(item.qty),
            unitPrice: Number(item.unit_price),
            unitCost: Number(item.unit_cost),
          })),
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
      txCount30Days,
      debtRecoveryPct:
        totalDebt > 0 ? Math.round((totalPaid / totalDebt) * 100) : 100,
      avgRecordSeconds:
        txCount30Days > 0
          ? Number(
              (
                allTransactions.reduce(
                  (sum, tx) => sum + Number(tx.duration_ms),
                  0
                ) /
                txCount30Days /
                1000
              ).toFixed(1)
            )
          : 4.1,
      zeroEditAccuracyPct:
        txCount30Days > 0
          ? Math.round(
              (allTransactions.filter((tx) => !tx.was_edited).length /
                txCount30Days) *
                100
            )
          : 94,
      voiceTxCount,
      typedTxCount,
    },
    businessHealth,
    topProducts,
  });
}
