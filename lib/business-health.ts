export interface HealthInput {
  revenue7Days: number;
  grossProfit7Days: number;
  activeDays7Days: number;
  totalReceivable: number;
  lowStockCount: number;
  totalProducts: number;
  soldProductNames7Days: Set<string>;
  allProductNames: string[];
}

export interface BusinessHealthReport {
  score: number;
  status: "Sangat Sehat" | "Stabil" | "Perlu Perhatian";
  grossMarginPct: number;
  receivableRatioPct: number;
  bookkeepingDisciplinePct: number;
  slowMovingProducts: string[];
  advice: string[];
}

export function evaluateBusinessHealth(input: HealthInput): BusinessHealthReport {
  const advice: string[] = [];

  // 1. Margin Laba Kotor (maksimal 35 poin)
  const grossMarginPct =
    input.revenue7Days > 0
      ? Math.round((input.grossProfit7Days / input.revenue7Days) * 100)
      : 0;
  const marginScore = Math.min(35, Math.round((grossMarginPct / 35) * 35));

  if (input.revenue7Days > 0 && grossMarginPct < 20) {
    advice.push(
      `Margin untung kotor minggu ini ${grossMarginPct}%. Tawarkan paket makan dengan minuman untuk menaikkan laba harian.`
    );
  }

  // 2. Rasio Piutang/Kasbon terhadap Omzet Mingguan (maksimal 30 poin)
  const receivableRatioPct =
    input.revenue7Days > 0
      ? Math.round((input.totalReceivable / input.revenue7Days) * 100)
      : 0;
  const debtScore =
    receivableRatioPct <= 25
      ? 30
      : receivableRatioPct <= 50
        ? 20
        : receivableRatioPct <= 80
          ? 12
          : 5;

  if (input.totalReceivable > 0 && receivableRatioPct > 35) {
    advice.push(
      `Total kasbon aktif mencapai ${receivableRatioPct}% dari omzet 7 hari. Gunakan tombol Tagih Sopan via WA di menu Kasbon agar perputaran modal tetap lancar.`
    );
  }

  // 3. Ketersediaan Stok Aman (maksimal 20 poin)
  const healthyStockRatio =
    input.totalProducts > 0
      ? (input.totalProducts - input.lowStockCount) / input.totalProducts
      : 1;
  const stockScore = Math.round(healthyStockRatio * 20);

  if (input.lowStockCount > 0) {
    advice.push(
      `Ada ${input.lowStockCount} barang dengan stok menipis. Catat kulakan lewat suara sebelum stok habis saat jam ramai.`
    );
  }

  // 4. Disiplin Pencatatan Harian (maksimal 15 poin)
  const bookkeepingDisciplinePct = Math.min(
    100,
    Math.round((input.activeDays7Days / 7) * 100)
  );
  const disciplineScore = Math.round((bookkeepingDisciplinePct / 100) * 15);

  const slowMovingProducts = input.allProductNames.filter(
    (name) => !input.soldProductNames7Days.has(name)
  );

  if (slowMovingProducts.length > 0) {
    advice.push(
      `Barang belum terjual 7 hari terakhir: ${slowMovingProducts.slice(0, 3).join(", ")}. Pastikan tampil di Etalase Warung.`
    );
  }

  if (advice.length === 0) {
    advice.push(
      "Arus kas, stok barang, dan rasio kasbon warung berada dalam kondisi baik minggu ini."
    );
  }

  const score = Math.min(
    100,
    Math.max(0, marginScore + debtScore + stockScore + disciplineScore)
  );

  const status =
    score >= 78 ? "Sangat Sehat" : score >= 50 ? "Stabil" : "Perlu Perhatian";

  return {
    score,
    status,
    grossMarginPct,
    receivableRatioPct,
    bookkeepingDisciplinePct,
    slowMovingProducts,
    advice,
  };
}