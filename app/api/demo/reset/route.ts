// app/api/demo/reset/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession, getOwnerMode } from "@/lib/auth";
import { seedDemoShop } from "@/lib/seed-data";

export async function POST() {
  if (process.env.DEMO_RESET_ENABLED !== "true") {
    return NextResponse.json(
      { error: "Reset demo publik dinonaktifkan." },
      { status: 403 }
    );
  }
  const session = await getSession();
  if (!session || !session.isDemo) {
    return NextResponse.json(
      { error: "Reset data hanya tersedia untuk akun demo." },
      { status: 403 }
    );
  }
  if (!(await getOwnerMode(session.shopId))) {
    return NextResponse.json(
      { error: "Aktifkan mode pemilik terlebih dahulu." },
      { status: 403 }
    );
  }

  await connectDB();
  await seedDemoShop();
  return NextResponse.json({ ok: true });
}