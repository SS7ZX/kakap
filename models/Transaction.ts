import mongoose, { Schema, Document, Model } from "mongoose";

export interface ITransactionItem {
  productId?: mongoose.Types.ObjectId;
  name: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
  previousCost?: number;
  costRevisionAfter?: number;
}

export interface ITransaction extends Document {
  shopId: mongoose.Types.ObjectId;
  type: "sale" | "sale_credit" | "restock";
  items: ITransactionItem[];
  total: number;
  customerId?: mongoose.Types.ObjectId;
  customerName?: string;
  paidAmount: number;
  source: "voice" | "typed";
  rawTranscript: string;
  parserSource: "gemini" | "rule_fallback";
  wasEdited: boolean;
  durationMs: number;
  idempotencyKey: string;
  requestFingerprint?: string;
  voidedAt?: Date;
  voidReason?: string;
  createdAt: Date;
}

const TransactionItemSchema = new Schema<ITransactionItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product" },
    name: { type: String, required: true },
    qty: { type: Number, required: true, min: 0.01 },
    unitPrice: { type: Number, required: true, min: 0 },
    unitCost: { type: Number, required: true, min: 0 },
    previousCost: { type: Number, min: 0 },
    costRevisionAfter: { type: Number, min: 0 },
  },
  { _id: false }
);

const TransactionSchema = new Schema<ITransaction>({
  shopId: { type: Schema.Types.ObjectId, ref: "Shop", required: true },
  type: {
    type: String,
    enum: ["sale", "sale_credit", "restock"],
    required: true,
  },
  items: { type: [TransactionItemSchema], required: true },
  total: { type: Number, required: true, min: 0 },
  customerId: { type: Schema.Types.ObjectId, ref: "Customer" },
  customerName: { type: String },
  paidAmount: { type: Number, default: 0, min: 0 },
  source: { type: String, enum: ["voice", "typed"], default: "voice" },
  rawTranscript: { type: String, default: "", maxlength: 500 },
  parserSource: {
    type: String,
    enum: ["gemini", "rule_fallback"],
    default: "gemini",
  },
  wasEdited: { type: Boolean, default: false },
  durationMs: { type: Number, default: 4200, min: 0 },
  idempotencyKey: { type: String, required: true },
  requestFingerprint: { type: String, match: /^[a-f0-9]{64}$/ },
  voidedAt: { type: Date },
  voidReason: { type: String, maxlength: 200 },
  createdAt: { type: Date, default: Date.now },
});

TransactionSchema.index({ shopId: 1, createdAt: -1 });
TransactionSchema.index({ shopId: 1, idempotencyKey: 1 }, { unique: true });

export const Transaction: Model<ITransaction> =
  mongoose.models.Transaction ||
  mongoose.model<ITransaction>("Transaction", TransactionSchema);