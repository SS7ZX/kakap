import mongoose, { Schema, Document, Model } from "mongoose";

export interface ILedgerEntry extends Document {
  shopId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  type: "debt" | "payment";
  amount: number;
  transactionId?: mongoose.Types.ObjectId;
  note: string;
  idempotencyKey?: string;
  createdAt: Date;
}

const LedgerEntrySchema = new Schema<ILedgerEntry>({
  shopId: { type: Schema.Types.ObjectId, ref: "Shop", required: true },
  customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
  type: { type: String, enum: ["debt", "payment"], required: true },
  amount: { type: Number, required: true, min: 1 },
  transactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
  note: { type: String, default: "", maxlength: 200 },
  idempotencyKey: { type: String },
  createdAt: { type: Date, default: Date.now },
});

LedgerEntrySchema.index({ shopId: 1, customerId: 1, createdAt: -1 });
LedgerEntrySchema.index(
  { shopId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

export const LedgerEntry: Model<ILedgerEntry> =
  mongoose.models.LedgerEntry ||
  mongoose.model<ILedgerEntry>("LedgerEntry", LedgerEntrySchema);