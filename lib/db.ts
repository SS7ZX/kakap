import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? {
  conn: null,
  promise: null,
};
global.mongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (!MONGODB_URI) {
    throw new Error("Variabel MONGODB_URI belum diatur di .env.local");
  }

  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: process.env.NODE_ENV === "production" ? 8_000 : 30_000,
    });
  }

  const pendingConnection = cached.promise;
  try {
    cached.conn = await pendingConnection;
    return cached.conn;
  } catch (error) {
    if (cached.promise === pendingConnection) {
      cached.promise = null;
      cached.conn = null;
    }
    throw error;
  }
}

export async function runWithOptionalTransaction<T>(
  work: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  let sessionEnded = false;
  try {
    try {
      let result: T;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result!;
    } catch (error) {
      const err = error as { code?: number; message?: string };
      const standalone =
        err.code === 20 ||
        (typeof err.message === "string" &&
          err.message.includes(
            "Transaction numbers are only allowed on a replica set"
          ));
      if (process.env.NODE_ENV === "production" && standalone) {
        throw new Error(
          "Database produksi wajib memakai replica set agar transaksi atomik."
        );
      }
      if (standalone) {
        await session.endSession();
        sessionEnded = true;
        return work(null);
      }
      throw error;
    }
  } finally {
    if (!sessionEnded) {
      await session.endSession();
    }
  }
}