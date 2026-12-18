export interface ProductSalesTransaction {
  type: string;
  createdAt: Date | string;
  items: Array<{ name: string; qty: number | string }>;
}

export function summarizeProductSales(
  transactions: ProductSalesTransaction[],
  recentSince: Date
) {
  const soldByProduct = new Map<string, number>();
  const soldInRecentPeriodByProduct = new Map<string, number>();

  for (const transaction of transactions) {
    if (transaction.type === "restock") continue;
    const isRecent = new Date(transaction.createdAt).getTime() >= recentSince.getTime();

    for (const item of transaction.items) {
      const quantity = Number(item.qty);
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      soldByProduct.set(
        item.name,
        (soldByProduct.get(item.name) ?? 0) + quantity
      );
      if (isRecent) {
        soldInRecentPeriodByProduct.set(
          item.name,
          (soldInRecentPeriodByProduct.get(item.name) ?? 0) + quantity
        );
      }
    }
  }

  return { soldByProduct, soldInRecentPeriodByProduct };
}
