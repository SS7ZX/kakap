import mongoose from "mongoose";
import { Transaction } from "@/models/Transaction";

interface DailySummary {
  revenue: number;
  saleCount: number;
  grossProfit: number;
}

interface ProductSummary {
  name: string;
  qty: number;
  revenue: number;
}

interface DailyAggregationResult {
  summary: DailySummary[];
  topProducts?: ProductSummary[];
}

interface MonthlyAggregationResult {
  sources: { _id: string; count: number }[];
  monthlyTotals: {
    revenue: number;
    grossProfit: number;
    transactionCount: number;
    durationMs: number;
    uneditedCount: number;
  }[];
  trend: {
    _id: string;
    revenue: number;
    profit: number;
    saleCount: number;
  }[];
  products: { _id: string; qty: number }[];
}

const lineProfitExpression = {
  $sum: {
    $map: {
      input: "$items",
      as: "item",
      in: {
        $subtract: [
          {
            $round: [
              { $multiply: ["$$item.qty", "$$item.unitPrice"] },
              0,
            ],
          },
          {
            $round: [
              { $multiply: ["$$item.qty", "$$item.unitCost"] },
              0,
            ],
          },
        ],
      },
    },
  },
};

export async function getTodaySalesMetrics(input: {
  shopId: mongoose.Types.ObjectId;
  start: Date;
  end: Date;
  includeTopProducts: boolean;
}) {
  const [result] = await Transaction.aggregate<DailyAggregationResult>([
    {
      $match: {
        shopId: input.shopId,
        voidedAt: { $exists: false },
        createdAt: { $gte: input.start, $lte: input.end },
        type: { $in: ["sale", "sale_credit"] },
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              revenue: { $sum: "$total" },
              saleCount: { $sum: 1 },
              grossProfit: { $sum: lineProfitExpression },
            },
          },
        ],
        ...(input.includeTopProducts
          ? {
              topProducts: [
                { $unwind: "$items" },
                {
                  $group: {
                    _id: "$items.name",
                    qty: { $sum: "$items.qty" },
                    revenue: {
                      $sum: {
                        $round: [
                          {
                            $multiply: [
                              "$items.qty",
                              "$items.unitPrice",
                            ],
                          },
                          0,
                        ],
                      },
                    },
                  },
                },
                { $sort: { qty: -1, _id: 1 } },
                { $limit: 5 },
                {
                  $project: {
                    _id: 0,
                    name: "$_id",
                    qty: 1,
                    revenue: 1,
                  },
                },
              ],
            }
          : {}),
      },
    },
  ]);
  const summary = result?.summary[0];
  return {
    revenue: summary?.revenue || 0,
    saleCount: summary?.saleCount || 0,
    grossProfit: summary?.grossProfit || 0,
    topProducts: result?.topProducts || [],
  };
}

export async function getMonthlyReportMetrics(input: {
  shopId: mongoose.Types.ObjectId;
  start: Date;
  sevenDaysAgo: Date;
  end: Date;
}) {
  const [result] = await Transaction.aggregate<MonthlyAggregationResult>([
    {
      $match: {
        shopId: input.shopId,
        voidedAt: { $exists: false },
        createdAt: { $gte: input.start, $lte: input.end },
      },
    },
    {
      $facet: {
        sources: [
          {
            $group: {
              _id: "$source",
              count: { $sum: 1 },
            },
          },
        ],
        monthlyTotals: [
          { $match: { type: { $in: ["sale", "sale_credit"] } } },
          {
            $set: {
              grossProfit: lineProfitExpression,
            },
          },
          {
            $group: {
              _id: null,
              revenue: { $sum: "$total" },
              grossProfit: { $sum: "$grossProfit" },
              transactionCount: { $sum: 1 },
              durationMs: {
                $sum: {
                  $cond: [
                    { $gt: [{ $ifNull: ["$durationMs", 0] }, 0] },
                    "$durationMs",
                    4000,
                  ],
                },
              },
              uneditedCount: {
                $sum: {
                  $cond: [
                    { $eq: [{ $ifNull: ["$wasEdited", false] }, false] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        trend: [
          {
            $match: {
              type: { $in: ["sale", "sale_credit"] },
              createdAt: { $gte: input.sevenDaysAgo },
            },
          },
          {
            $set: {
              dateKey: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: "Asia/Jakarta",
                },
              },
              grossProfit: lineProfitExpression,
            },
          },
          {
            $group: {
              _id: "$dateKey",
              revenue: { $sum: "$total" },
              profit: { $sum: "$grossProfit" },
              saleCount: { $sum: 1 },
            },
          },
        ],
        products: [
          {
            $match: {
              type: { $in: ["sale", "sale_credit"] },
              createdAt: { $gte: input.sevenDaysAgo },
            },
          },
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.name",
              qty: { $sum: "$items.qty" },
            },
          },
        ],
      },
    },
  ]);

  const totals = result?.monthlyTotals[0];
  const sources: Record<string, number> = {};
  for (const source of result?.sources || []) {
    sources[source._id] = source.count;
  }

  return {
    revenue: totals?.revenue || 0,
    grossProfit: totals?.grossProfit || 0,
    transactionCount: totals?.transactionCount || 0,
    durationMs: totals?.durationMs || 0,
    uneditedCount: totals?.uneditedCount || 0,
    voiceTxCount: sources.voice || 0,
    typedTxCount: sources.typed || 0,
    trend: result?.trend || [],
    products: result?.products || [],
  };
}
