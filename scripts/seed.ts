import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

async function main() {
  const { connectDB } = await import("../lib/db");
  const { seedDemoShop } = await import("../lib/seed-data");
  await connectDB();
  const result = await seedDemoShop();
  console.log("Seed demo KaKap (Kasir Lengkap) berhasil:", result);
  process.exit(0);
}

main().catch((err) => {
  console.error("Gagal menjalankan seed:", err);
  process.exit(1);
});