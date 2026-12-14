import mongoose, { Schema, Document, Model } from "mongoose";

export interface IShop extends Document {
  name: string;
  slug: string;
  tagline: string;
  whatsappNumber?: string;
  dailyTarget: number;
  ownerPinHash?: string;
  ownerId?: mongoose.Types.ObjectId;
  isDemo: boolean;
  createdAt: Date;
}

const ShopSchema = new Schema<IShop>({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  slug: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    index: true,
  },
  tagline: {
    type: String,
    default: "Melayani sepenuh hati, pesan mudah lewat WhatsApp",
    maxlength: 140,
  },
  whatsappNumber: { type: String, default: "6281234567890", maxlength: 25 },
  dailyTarget: { type: Number, default: 350000, min: 0 },
  ownerPinHash: { type: String },
  ownerId: { type: Schema.Types.ObjectId, ref: "User" },
  isDemo: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

export const Shop: Model<IShop> =
  mongoose.models.Shop || mongoose.model<IShop>("Shop", ShopSchema);