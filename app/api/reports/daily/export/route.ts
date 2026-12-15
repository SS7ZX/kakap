import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { getJakartaDateKey, getJakartaDayRange } from "@/lib/date";
import { escapeCsvCell } from "@/lib/csv";
import { toObjectId } from "@/lib/security";
import { Transaction } from "@/models/Transaction";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json(
      { error: "Ekspor CSV hanya tersedia dalam mode pemilik." },
      { status: 403 }
    );
  }

  const requestedDate = new URL(req.url).searchParams.get("date");
  const dateKey = requestedDate || getJakartaDateKey();
  let dayRange: ReturnType<typeof getJakartaDayRange>;
  try {
    dayRange = getJakartaDayRange(dateKey);
  } catch {
    return NextResponse.json(
      { error: "Tanggal laporan tidak valid" },
      { status: 400 }
    );
  }

  await connectDB();
  const cursor = Transaction.find({
    shopId: toObjectId(session.shopId),
    createdAt: { $gte: dayRange.start, $lte: dayRange.end },
  })
    .select(
      "_id createdAt type customerName items.name items.qty total paidAmount source voidedAt voidReason"
    )
    .sort({ createdAt: -1 })
    .lean()
    .cursor();
  const encoder = new TextEncoder();
  const header = [
    "ID transaksi",
    "Waktu (UTC)",
    "Jenis",
    "Pelanggan",
    "Barang",
    "Total",
    "Dibayar",
    "Sumber",
    "Status",
    "Alasan pembatalan",
  ];
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(
          encoder.encode(
            `\uFEFF${header.map(escapeCsvCell).join(",")}\r\n`
          )
        );
        for await (const transaction of cursor) {
          const row = [
            String(transaction._id),
            transaction.createdAt.toISOString(),
            transaction.type,
            transaction.customerName || "",
            transaction.items
              .map((item) => `${item.name} x${item.qty}`)
              .join("; "),
            transaction.total,
            transaction.paidAmount,
            transaction.source,
            transaction.voidedAt ? "Dibatalkan" : "Aktif",
            transaction.voidReason || "",
          ];
          controller.enqueue(
            encoder.encode(`${row.map(escapeCsvCell).join(",")}\r\n`)
          );
        }
        controller.close();
      } catch (error) {
        console.error(
          "CSV report stream failed",
          error instanceof Error ? error.name : "UnknownError"
        );
        await cursor.close().catch((closeError: unknown) => {
          console.error(
            "CSV report cursor close failed",
            closeError instanceof Error ? closeError.name : "UnknownError"
          );
        });
        controller.error(error);
      }
    },
    async cancel() {
      await cursor.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="kara-transaksi-${dateKey}.csv"`,
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
