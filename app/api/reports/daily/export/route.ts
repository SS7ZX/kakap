import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { getJakartaDayRange } from "@/lib/date";
import { fetchAllPages } from "@/lib/supabase/pagination";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const date = new URL(req.url).searchParams.get("date") || undefined;
  let range: ReturnType<typeof getJakartaDayRange>;
  try {
    range = getJakartaDayRange(date);
  } catch {
    return NextResponse.json({ error: "Tanggal laporan tidak valid" }, { status: 400 });
  }
  const supabase = createAdminClient();
  const { data: transactions, error } = await fetchAllPages((from, to) =>
    supabase
      .from("transactions")
      .select("created_at,type,total,paid_amount,customer_name,source,raw_transcript")
      .eq("shop_id", session.shopId)
      .is("voided_at", null)
      .gte("created_at", range.start.toISOString())
      .lte("created_at", range.end.toISOString())
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to)
  );
  if (error) {
    console.error("Daily CSV export query failed", { code: error.code });
    return NextResponse.json(
      { error: "Laporan belum dapat diekspor." },
      { status: 500 }
    );
  }
  const csvRows = [
    ["Waktu", "Jenis", "Total", "Dibayar", "Pelanggan", "Sumber", "Transkrip"],
    ...(transactions ?? []).map((tx) => [
      tx.created_at,
      tx.type,
      tx.total,
      tx.paid_amount,
      tx.customer_name ?? "",
      tx.source,
      tx.raw_transcript ?? "",
    ]),
  ];
  const csv = csvRows
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="laporan-${date ?? "hari-ini"}.csv"`,
    },
  });
}
