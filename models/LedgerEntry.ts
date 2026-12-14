import mongoose, { Schema, Document, Model } from "mongoose";

export interface ILedgerEntry extends Document {
  shopId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  type: "debt" | "payment";
  amount: number;
  transactionId?: mongoose.Types.ObjectId;
  note: string;
  createdAt: Date;
}

const LedgerEntrySchema = new Schema<ILedgerEntry>({
  shopId: { type: Schema.Types.ObjectId, ref: "Shop", required: true },
  customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
  type: { type: String, enum: ["debt", "payment"], required: true },
  amount: { type: Number, required: true, min: 1 },
  transactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
  note: { type: String, default: "", maxlength: 200 },
  createdAt: { type: Date, default: Date.now },
});

LedgerEntrySchema.index({ shopId: 1, customerId: 1, createdAt: -1 });

export const LedgerEntry: Model<ILedgerEntry> =
  mongoose.models.LedgerEntry ||
  mongoose.model<ILedgerEntry>("LedgerEntry", LedgerEntrySchema);