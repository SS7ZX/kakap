import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { validateRequestOrigin } from "@/lib/security";

const PROTECTED_PREFIXES = [
  "/kasir",
  "/katalog",
  "/kasbon",
  "/laporan",
  "/pengaturan",
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/api/") &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)
  ) {
    const originValidation = validateRequestOrigin(
      request.headers.get("origin"),
      request.url
    );
    if (!originValidation.ok) {
      return NextResponse.json(
        { error: originValidation.error },
        { status: originValidation.status }
      );
    }
  }
  const supabaseResponse = NextResponse.next({ request });
  if (pathname.startsWith("/api/")) return supabaseResponse;

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const { data: claimsResult } = await supabase.auth.getClaims();
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isProtected && !claimsResult?.claims) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/api/:path*",
    "/kasir/:path*",
    "/katalog/:path*",
    "/kasbon/:path*",
    "/laporan/:path*",
    "/pengaturan/:path*",
  ],
};