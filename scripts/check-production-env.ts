import dotenv from "dotenv";

dotenv.config({ path: ".env.production" });
dotenv.config({ path: ".env.local" });
dotenv.config();

const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
] as const;
const missing = required.filter((name) => !process.env[name]?.trim());

if (missing.length > 0) {
  throw new Error(
    `Konfigurasi production tidak lengkap: ${missing.join(", ")}`
  );
}

const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
if (
  supabaseUrl.protocol !== "https:" ||
  supabaseUrl.hostname === "localhost" ||
  supabaseUrl.hostname === "127.0.0.1"
) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL production harus memakai HTTPS hosted.");
}

if (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!.startsWith("sb_secret_") ||
  process.env.SUPABASE_SECRET_KEY!.startsWith("sb_publishable_")
) {
  throw new Error("Tipe key Supabase tertukar; secret key harus tetap server-side.");
}

console.log("Konfigurasi Supabase production tersedia.");
