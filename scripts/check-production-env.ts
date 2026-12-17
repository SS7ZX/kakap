import dotenv from "dotenv";

// npm lifecycle scripts run outside Next.js, so Next.js's environment
// loader is not available to prestart.
dotenv.config({ path: ".env.production" });
dotenv.config({ path: ".env.local" });
dotenv.config();

const uri = process.env.MONGODB_URI;
const jwtSecret = process.env.JWT_SECRET;
const invalidLocalMongoUris = [
  "mongodb://127.0.0.1",
  "mongodb://localhost",
  "mongodb://0.0.0.0",
];

const missing: string[] = [];
if (!uri) missing.push("MONGODB_URI");
if (!jwtSecret || jwtSecret === "replace_with_a_long_random_secret") {
  missing.push("JWT_SECRET");
}

if (
  uri &&
  invalidLocalMongoUris.some((localUri) => uri.toLowerCase().startsWith(localUri))
) {
  throw new Error(
    "MONGODB_URI production tidak boleh menunjuk ke localhost/loopback."
  );
}

if (missing.length > 0) {
  throw new Error(
    `Konfigurasi production tidak lengkap: ${missing.join(", ")}`
  );
}

console.log("Konfigurasi production dasar tersedia.");
