import "dotenv/config";
import mongoose from "mongoose";
import { LedgerEntry } from "../models/LedgerEntry";

const apply = process.argv.includes("--apply");

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI belum diatur.");
  if (!/^mongodb(\+srv)?:\/\/(127\.0\.0\.1|localhost)([:/]|$)/.test(uri) &&
      process.env.ALLOW_DATABASE_MIGRATION !== "yes") {
    throw new Error("Migrasi ditolak: gunakan MongoDB localhost atau ALLOW_DATABASE_MIGRATION=yes.");
  }

  await mongoose.connect(uri);
  const collection = LedgerEntry.collection;
  const indexes = await collection.indexes();
  const oldIndex = indexes.find((index) => index.name === "shopId_1_idempotencyKey_1");

  const duplicateGroups = await LedgerEntry.aggregate([
    { $match: { idempotencyKey: { $type: "string" } } },
    { $group: { _id: { shopId: "$shopId", idempotencyKey: "$idempotencyKey" }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ]);

  console.log(JSON.stringify({
    mode: apply ? "apply" : "dry-run",
    oldIndexFound: Boolean(oldIndex),
    duplicateIdempotencyGroups: duplicateGroups.length,
  }, null, 2));

  if (!apply) {
    await mongoose.disconnect();
    return;
  }

  if (duplicateGroups.length > 0) {
    throw new Error("Ditemukan duplikat idempotencyKey. Tidak ada index lama yang dihapus.");
  }

  if (oldIndex) {
    await collection.dropIndex("shopId_1_idempotencyKey_1");
  }

  await LedgerEntry.syncIndexes();
  console.log("Migrasi index ledger selesai.");
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
