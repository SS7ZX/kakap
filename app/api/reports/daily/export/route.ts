import { NextResponse } from "next/server";
import { getSession, getOwnerMode } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { getJakartaDayRange, getJakartaDateKey } from "@/lib/date";
import { fetchAllPages } from "@/lib/supabase/pagination";
import { escapeCsvCell } from "@/lib/csv";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json(
      { error: "Aktifkan mode pemilik untuk mengunduh laporan." },
      { status: 403 }
    );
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
      .select("created_at,type,total,paid_amount,customer_name,source,raw_transcript,voided_at,transaction_items(name)")
      .eq("shop_id", session.shopId)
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
    ["Waktu", "Jenis", "Barang", "Total", "Dibayar", "Pelanggan", "Sumber", "Transkrip", "Status"],
    ...(transactions ?? []).map((tx) => [
      tx.created_at,
      tx.type,
      (tx.transaction_items ?? []).map((item) => item.name).join("; "),
      tx.total,
      tx.paid_amount,
      tx.customer_name ?? "",
      tx.source,
      tx.raw_transcript ?? "",
      tx.voided_at ? "Dibatalkan" : "Tersimpan",
    ]),
  ];
  const csv = csvRows
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");
  const filenameDate = date ?? getJakartaDateKey(new Date());
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="kara-transaksi-${filenameDate}.csv"`,
    },
  });
}
