import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("shops")
      .select("id", { head: true })
      .limit(1);

    if (error) {
      console.error("Supabase health check failed", { code: error.code });
      return NextResponse.json(
        { status: "unavailable", error: "Layanan database belum siap." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      status: "ok",
      backend: "supabase",
    });
  } catch (error) {
    console.error(
      "Supabase health check failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    return NextResponse.json(
      {
        status: "unavailable",
        error: "Layanan database belum siap.",
      },
      { status: 503 }
    );
  }
}
