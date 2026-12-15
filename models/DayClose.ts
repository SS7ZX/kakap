import mongoose, { Schema, Document, Model } from "mongoose";

export interface IDayClose extends Document {
  shopId: mongoose.Types.ObjectId;
  dateKey: string;
  openingCash: number;
  cashIn: number;
  cashOut?: number;
  cashFlowComplete?: boolean;
  debtNew: number;
  debtPaid: number;
  closingCash: number;
  difference: number;
  note?: string;
  createdAt: Date;
}

const DayCloseSchema = new Schema<IDayClose>({
  shopId: { type: Schema.Types.ObjectId, ref: "Shop", required: true, index: true },
  dateKey: { type: String, required: true },
  openingCash: { type: Number, required: true, min: 0 },
  cashIn: { type: Number, required: true, min: 0 },
  cashOut: { type: Number, min: 0 },
  cashFlowComplete: { type: Boolean },
  debtNew: { type: Number, required: true, min: 0 },
  debtPaid: { type: Number, required: true, min: 0 },
  closingCash: { type: Number, required: true, min: 0 },
  difference: { type: Number, required: true },
  note: { type: String, maxlength: 200 },
  createdAt: { type: Date, default: Date.now },
});

DayCloseSchema.index({ shopId: 1, dateKey: 1 }, { unique: true });

export const DayClose: Model<IDayClose> =
  mongoose.models.DayClose || mongoose.model<IDayClose>("DayClose", DayCloseSchema);
