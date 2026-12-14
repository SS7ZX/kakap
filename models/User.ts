import mongoose, { Schema, Document, Model } from "mongoose";

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  shopId: mongoose.Types.ObjectId;
  role: "owner" | "demo";
  createdAt: Date;
}

const UserSchema = new Schema<IUser>({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: { type: String, required: true },
  shopId: { type: Schema.Types.ObjectId, ref: "Shop", required: true, index: true },
  role: { type: String, enum: ["owner", "demo"], default: "owner" },
  createdAt: { type: Date, default: Date.now },
});

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);