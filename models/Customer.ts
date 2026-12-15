import mongoose, { Schema, Document, Model } from "mongoose";

export interface ICustomer extends Document {
  shopId: mongoose.Types.ObjectId;
  name: string;
  phoneMasked?: string;
  phone?: string;
  debtBalance?: number;
  createdAt: Date;
}

const CustomerSchema = new Schema<ICustomer>({
  shopId: { type: Schema.Types.ObjectId, ref: "Shop", required: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  phoneMasked: { type: String, trim: true, maxlength: 30 },
  phone: { type: String, trim: true, maxlength: 30 },
  debtBalance: { type: Number, min: 0 },
  createdAt: { type: Date, default: Date.now },
});

CustomerSchema.index({ shopId: 1, name: 1 });

export const Customer: Model<ICustomer> =
  mongoose.models.Customer || mongoose.model<ICustomer>("Customer", CustomerSchema);