// app/api/auth/logout/route.ts
import { NextResponse } from "next/server";
import { clearOwnerModeCookie } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    return NextResponse.json({ error: "Sesi belum dapat diakhiri." }, { status: 500 });
  }
  await clearOwnerModeCookie();
  return NextResponse.json({ ok: true });
}