import mongoose, { Schema, Document, Model } from "mongoose";

export interface IRateLimitBucket extends Document {
  keyHash: string;
  windowStart: Date;
  count: number;
  expiresAt: Date;
}

const RateLimitBucketSchema = new Schema<IRateLimitBucket>({
  keyHash: { type: String, required: true },
  windowStart: { type: Date, required: true },
  count: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
});

RateLimitBucketSchema.index(
  { keyHash: 1, windowStart: 1 },
  { unique: true }
);
RateLimitBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimitBucket: Model<IRateLimitBucket> =
  mongoose.models.RateLimitBucket ||
  mongoose.model<IRateLimitBucket>("RateLimitBucket", RateLimitBucketSchema);
