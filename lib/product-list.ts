import mongoose from "mongoose";
import { Product } from "@/models/Product";
import { escapeRegex } from "@/lib/security";

export interface ProductListQuery {
  page: number;
  pageSize: number;
  search: string;
  filter: "all" | "low" | "public";
}

export async function getProductList(
  shopId: mongoose.Types.ObjectId,
  query: ProductListQuery,
  includeCost: boolean
) {
  const { page, pageSize, search, filter } = query;
  const productMatch: Record<string, unknown> = { shopId };

  if (search) {
    const pattern = { $regex: escapeRegex(search), $options: "i" };
    productMatch.$or = [{ name: pattern }, { aliases: pattern }];
  }
  if (filter === "low") {
    productMatch.$expr = {
      $lte: [
        { $ifNull: ["$stock", 0] },
        { $ifNull: ["$lowStockThreshold", 5] },
      ],
    };
  } else if (filter === "public") {
    productMatch.isPublic = true;
  }

  const [listResult, summaryResult] = await Promise.all([
    Product.aggregate([
      { $match: productMatch },
      {
        $facet: {
          metadata: [{ $count: "total" }],
          products: [
            { $sort: { name: 1, _id: 1 } },
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize },
            {
              $project: {
                _id: 1,
                name: 1,
                aliases: 1,
                price: 1,
                ...(includeCost ? { cost: 1 } : {}),
                stock: 1,
                unit: 1,
                lowStockThreshold: 1,
                isPublic: 1,
              },
            },
          ],
        },
      },
    ]),
    Product.aggregate([
      { $match: { shopId } },
      {
        $group: {
          _id: null,
          lowStockCount: {
            $sum: {
              $cond: [
                {
                  $lte: [
                    { $ifNull: ["$stock", 0] },
                    { $ifNull: ["$lowStockThreshold", 5] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          inventoryValue: {
            $sum: {
              $multiply: [
                { $ifNull: ["$stock", 0] },
                { $ifNull: ["$cost", 0] },
              ],
            },
          },
        },
      },
    ]),
  ]);

  const list = listResult[0];
  const total = list?.metadata[0]?.total ?? 0;
  const summary = summaryResult[0];

  return {
    products: list?.products ?? [],
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
    lowStockCount: summary?.lowStockCount ?? 0,
    inventoryValue: includeCost ? summary?.inventoryValue ?? 0 : null,
  };
}
