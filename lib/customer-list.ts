import mongoose from "mongoose";
import { Customer } from "@/models/Customer";
import { LedgerEntry } from "@/models/LedgerEntry";
import { escapeRegex } from "@/lib/security";

export interface CustomerListQuery {
  page: number;
  pageSize: number;
  search: string;
  filter: "all" | "debt" | "paid";
}

export async function getCustomerList(
  shopId: mongoose.Types.ObjectId,
  query: CustomerListQuery
) {
  const { page, pageSize, search, filter } = query;
  const customerMatch: Record<string, unknown> = { shopId };
  if (search) {
    customerMatch.name = { $regex: escapeRegex(search), $options: "i" };
  }

  const [listResult, receivableResult] = await Promise.all([
    Customer.aggregate([
      { $match: customerMatch },
      {
        $lookup: {
          from: LedgerEntry.collection.name,
          let: { customerId: "$_id", customerShopId: "$shopId" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$customerId", "$$customerId"] },
                    { $eq: ["$shopId", "$$customerShopId"] },
                  ],
                },
              },
            },
            {
              $facet: {
                totals: [
                  {
                    $group: {
                      _id: "$type",
                      total: { $sum: "$amount" },
                    },
                  },
                ],
                recent: [
                  { $sort: { createdAt: -1, _id: -1 } },
                  { $limit: 5 },
                  {
                    $project: {
                      _id: 1,
                      type: 1,
                      amount: 1,
                      note: 1,
                      createdAt: 1,
                    },
                  },
                ],
              },
            },
          ],
          as: "ledgerSummary",
        },
      },
      {
        $set: {
          ledgerSummary: { $arrayElemAt: ["$ledgerSummary", 0] },
        },
      },
      {
        $set: {
          balance: {
            $reduce: {
              input: { $ifNull: ["$ledgerSummary.totals", []] },
              initialValue: 0,
              in: {
                $add: [
                  "$$value",
                  {
                    $cond: [
                      { $eq: ["$$this._id", "debt"] },
                      "$$this.total",
                      { $multiply: ["$$this.total", -1] },
                    ],
                  },
                ],
              },
            },
          },
          recentEntries: { $ifNull: ["$ledgerSummary.recent", []] },
        },
      },
      ...(filter === "debt" ? [{ $match: { balance: { $gt: 0 } } }] : []),
      ...(filter === "paid" ? [{ $match: { balance: { $lte: 0 } } }] : []),
      {
        $facet: {
          metadata: [{ $count: "total" }],
          customers: [
            { $sort: { name: 1, _id: 1 } },
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize },
            { $project: { ledgerSummary: 0 } },
          ],
        },
      },
    ]),
    LedgerEntry.aggregate([
      { $match: { shopId } },
      {
        $group: {
          _id: "$customerId",
          balance: {
            $sum: {
              $cond: [
                { $eq: ["$type", "debt"] },
                "$amount",
                { $multiply: ["$amount", -1] },
              ],
            },
          },
        },
      },
      { $match: { balance: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          totalReceivable: { $sum: "$balance" },
        },
      },
    ]),
  ]);
  const metadata = listResult[0]?.metadata[0];
  const customers = listResult[0]?.customers || [];
  const total = metadata?.total || 0;

  return {
    customers,
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
    totalReceivable: receivableResult[0]?.totalReceivable || 0,
  };
}
