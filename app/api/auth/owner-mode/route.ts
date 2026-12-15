import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession, clearOwnerModeCookie } from "@/lib/auth";
import { readJsonBody, sanitizeNoSQL } from "@/lib/security";

const OwnerModeSchema = z.object({
  action: z.literal("lock"),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sesi tidak sah" }, { status: 401 });
  }

  const body = await readJsonBody(req, 4 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const parsed = OwnerModeSchema.safeParse(sanitizeNoSQL(body.value));
  if (!parsed.success) {
    return NextResponse.json({ error: "Permintaan mode tidak valid" }, { status: 400 });
  }

  await clearOwnerModeCookie();

  return NextResponse.json({ ok: true });
}
