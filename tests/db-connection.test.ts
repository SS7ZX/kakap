import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";

test("connectDB retries after a failed MongoDB connection promise", async () => {
  const previousUri = process.env.MONGODB_URI;
  const originalConnect = mongoose.connect.bind(mongoose);
  let connectionAttempts = 0;
  process.env.MONGODB_URI = "mongodb://retry.test:27017/kara";

  Object.defineProperty(mongoose, "connect", {
    configurable: true,
    value: () => {
      connectionAttempts += 1;
      return connectionAttempts === 1
        ? Promise.reject(new Error("temporary connection failure"))
        : Promise.resolve(mongoose);
    },
  });

  try {
    const { connectDB } = await import("../lib/db");
    await assert.rejects(connectDB(), /temporary connection failure/);
    assert.equal(await connectDB(), mongoose);
    assert.equal(connectionAttempts, 2);
  } finally {
    Object.defineProperty(mongoose, "connect", {
      configurable: true,
      value: originalConnect,
    });
    if (previousUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previousUri;
    delete global.mongooseCache;
  }
});
