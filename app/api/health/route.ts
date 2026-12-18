import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("shops")
      .select("id", { head: true, count: "exact" });
    if (error) throw error;
    return NextResponse.json({ status: "ok", backend: "supabase" });
  } catch (error) {
    console.error(
      "Health check failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    return NextResponse.json(
      {
        status: "unavailable",
        error: "Layanan database belum siap. Login, pendaftaran, dan demo sementara tidak tersedia.",
      },
      { status: 503 }
    );
  }
}
