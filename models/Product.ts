import mongoose, { Schema, Document, Model } from "mongoose";

export interface IProduct extends Document {
  shopId: mongoose.Types.ObjectId;
  name: string;
  aliases: string[];
  price: number;
  cost: number;
  costRevision: number;
  stock: number;
  unit: string;
  lowStockThreshold: number;
  isPublic: boolean;
  createdAt: Date;
}

const ProductSchema = new Schema<IProduct>({
  shopId: { type: Schema.Types.ObjectId, ref: "Shop", required: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  aliases: { type: [String], default: [] },
  price: { type: Number, required: true, min: 0 },
  cost: { type: Number, required: true, min: 0 },
  costRevision: { type: Number, default: 0, min: 0 },
  stock: { type: Number, required: true, default: 0 },
  unit: { type: String, default: "pcs", maxlength: 20 },
  lowStockThreshold: { type: Number, default: 5, min: 0 },
  isPublic: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

ProductSchema.index({ shopId: 1, name: 1 }, { unique: true });

export const Product: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>("Product", ProductSchema);