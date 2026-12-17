import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";

export async function GET() {
  try {
    await connectDB();
    const database = mongoose.connection.db;
    if (!database) throw new Error("MongoDB connection is not ready.");
    await database.admin().ping();
    return NextResponse.json({ status: "ok" });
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
