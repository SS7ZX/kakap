// app/api/demo/reset/route.ts
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { seedDemoShop } from "@/lib/seed-data";

export async function POST() {
  const session = await getSession();
  if (!session || !session.isDemo) {
    return NextResponse.json(
      { error: "Reset data hanya tersedia untuk akun demo." },
      { status: 403 }
    );
  }

  await connectDB();
  await seedDemoShop();
  return NextResponse.json({ ok: true });
}