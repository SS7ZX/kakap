import mongoose from "mongoose";

export function sanitizeNoSQL<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNoSQL(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const cleanObj: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      cleanObj[key] = sanitizeNoSQL(val);
    }
    return cleanObj as T;
  }
  if (typeof value === "string") {
    return value.replace(/\$/g, "") as unknown as T;
  }
  return value;
}

export function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}

export function toObjectId(id: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(id);
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}