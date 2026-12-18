import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { parseTranscript } from "@/lib/parser";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { getJakartaDayRange } from "@/lib/date";
import { fetchAllPages } from "@/lib/supabase/pagination";

const ParseRequestSchema = z.object({
  transcript: z.string().min(1, "Ucapan kosong").max(350, "Ucapan terlalu panjang"),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi berakhir. Silakan masuk." }, { status: 401 });
  }
  try {
    const limit = await checkPersistentRateLimit(`parse:${session.shopId}`, 40, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan suara dalam 1 menit." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }
    const body = await readJsonBody(req, 4 * 1024);
    if (!body.ok) {
      return NextResponse.json({ error: body.error }, { status: body.status });
    }
    const parsed = ParseRequestSchema.safeParse(sanitizeNoSQL(body.value));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Transkrip tidak valid" },
        { status: 400 }
      );
    }
    const supabase = createAdminClient();
    const [
      { data: products, error: productsError },
      { data: customers, error: customersError },
    ] = await Promise.all([
      fetchAllPages((from, to) =>
        supabase
          .from("products")
          .select("id,name,aliases,price,cost,stock,unit")
          .eq("shop_id", session.shopId)
          .order("id", { ascending: true })
          .range(from, to)
      ),
      fetchAllPages((from, to) =>
        supabase
          .from("customers")
          .select("id,name")
          .eq("shop_id", session.shopId)
          .order("id", { ascending: true })
          .range(from, to)
      ),
    ]);
    if (productsError || customersError) {
      console.error("Parser catalog lookup failed", {
        products: productsError?.code,
        customers: customersError?.code,
      });
      return NextResponse.json(
        { error: "Katalog belum dapat dimuat untuk menafsirkan ucapan." },
        { status: 500 }
      );
    }
    const result = await parseTranscript(
      parsed.data.transcript,
      (products ?? []).map((product) => ({
        _id: product.id,
        name: product.name,
        aliases: product.aliases ?? [],
        price: Number(product.price),
        cost: Number(product.cost),
        stock: Number(product.stock),
        unit: product.unit,
      })),
      (customers ?? []).map((customer) => ({
        _id: customer.id,
        name: customer.name,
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
      const range = getJakartaDayRange();
      const { data: todayTransactions, error: transactionsError } =
        await fetchAllPages((from, to) =>
          supabase
            .from("transactions")
            .select("id,total,transaction_items(unit_price,unit_cost,qty)")
            .eq("shop_id", session.shopId)
            .is("voided_at", null)
            .in("type", ["sale", "sale_credit"])
            .gte("created_at", range.start.toISOString())
            .lte("created_at", range.end.toISOString())
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to)
        );
      if (transactionsError) {
        console.error("Parser report lookup failed", {
          code: transactionsError.code,
        });
        return NextResponse.json(
          { error: "Ringkasan transaksi belum dapat dimuat." },
          { status: 500 }
        );
      }
      let revenue = 0;
      let grossProfit = 0;
      for (const tx of todayTransactions ?? []) {
        revenue += Number(tx.total);
        if (ownerMode) {
          for (const item of tx.transaction_items ?? []) {
            grossProfit +=
              (Number(item.unit_price) - Number(item.unit_cost)) *
              Number(item.qty);
          }
        }
      }
      queryAnswer = ownerMode
        ? `Hari ini tercatat ${(todayTransactions ?? []).length} transaksi dengan omzet Rp ${revenue.toLocaleString("id-ID")} dan perkiraan untung kasar Rp ${grossProfit.toLocaleString("id-ID")}.`
        : `Hari ini tercatat ${(todayTransactions ?? []).length} transaksi dengan omzet Rp ${revenue.toLocaleString("id-ID")}.`;
    }

    let currentCustomerDebt: number | null = null;
    if (result.intent === "debt_payment" && result.customerId) {
      const { data: entries, error: ledgerError } = await fetchAllPages(
        (from, to) =>
          supabase
            .from("ledger_entries")
            .select("type,amount")
            .eq("shop_id", session.shopId)
            .eq("customer_id", result.customerId)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to)
      );
      if (ledgerError) {
        console.error("Parser debt lookup failed", { code: ledgerError.code });
        return NextResponse.json(
          { error: "Saldo kasbon belum dapat dimuat." },
          { status: 500 }
        );
      }
      currentCustomerDebt = ownerMode
        ? (entries ?? []).reduce(
            (sum, entry) =>
              sum +
              (entry.type === "debt"
                ? Number(entry.amount)
                : -Number(entry.amount)),
            0
          )
        : null;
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
    return NextResponse.json({ ...result, queryAnswer, currentCustomerDebt });
  } catch (error) {
    console.error(
      "Transcript parsing request failed",
      error instanceof Error ? error.message : "UnknownError"
    );
    return NextResponse.json(
      { error: "Gagal menafsirkan ucapan. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
