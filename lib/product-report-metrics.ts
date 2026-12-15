import mongoose from "mongoose";
import { Product } from "@/models/Product";

interface ProductSummary {
  totalProducts: number;
  lowStockCount: number;
}

interface ProductReportAggregation {
  summary: ProductSummary[];
  lowStockProducts: {
    _id: mongoose.Types.ObjectId;
    name: string;
    stock: number;
    unit: string;
  }[];
}

export async function getProductReportMetrics(
  shopId: mongoose.Types.ObjectId,
  soldProductNames: string[]
) {
  const [results, slowMovingProducts] = await Promise.all([
    Product.aggregate<ProductReportAggregation>([
      { $match: { shopId } },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalProducts: { $sum: 1 },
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
              },
            },
            { $project: { _id: 0, totalProducts: 1, lowStockCount: 1 } },
          ],
          lowStockProducts: [
            {
              $match: {
                $expr: {
                  $lte: [
                    { $ifNull: ["$stock", 0] },
                    { $ifNull: ["$lowStockThreshold", 5] },
                  ],
                },
              },
            },
            { $sort: { stock: 1, name: 1, _id: 1 } },
            {
              $project: {
                _id: 1,
                name: 1,
                stock: { $ifNull: ["$stock", 0] },
                unit: { $ifNull: ["$unit", "pcs"] },
              },
            },
          ],
        },
      },
    ]),
    Product.find({
      shopId,
      name: { $nin: soldProductNames },
    })
      .sort({ name: 1, _id: 1 })
      .limit(3)
      .select("name")
      .lean(),
  ]);
  const result = results[0];
  const summary = result?.summary[0];

  return {
    totalProducts: summary?.totalProducts ?? 0,
    lowStockCount: summary?.lowStockCount ?? 0,
    lowStockProducts: result?.lowStockProducts ?? [],
    slowMovingProductNames: slowMovingProducts.map((product) => product.name),
  };
}
