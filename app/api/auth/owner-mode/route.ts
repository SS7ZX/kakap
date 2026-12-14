import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, clearOwnerModeCookie } from "@/lib/auth";
import { sanitizeNoSQL } from "@/lib/security";

const OwnerModeSchema = z.object({
  action: z.literal("lock"),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }

  const parsed = OwnerModeSchema.safeParse(
    sanitizeNoSQL(await req.json())
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Permintaan mode tidak valid" }, { status: 400 });
  }

  await clearOwnerModeCookie();

  return NextResponse.json({ ok: true });
}
