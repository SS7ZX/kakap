// app/api/auth/logout/route.ts
import { NextResponse } from "next/server";
import { clearSessionCookie, clearOwnerModeCookie } from "@/lib/auth";

export async function POST() {
  await clearSessionCookie();
  await clearOwnerModeCookie();
  return NextResponse.json({ ok: true });
}