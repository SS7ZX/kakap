import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(
      new URL("/login?confirmation=failed", requestUrl.origin)
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("Email confirmation exchange failed", {
      name: error.name,
      status: error.status,
    });
    return NextResponse.redirect(
      new URL("/login?confirmation=failed", requestUrl.origin)
    );
  }

  return NextResponse.redirect(
    new URL("/login?confirmed=1", requestUrl.origin)
  );
}
