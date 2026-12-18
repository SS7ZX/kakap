import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { spawn, type ChildProcess } from "node:child_process";
import { seedDemoShop } from "../lib/seed-data";

async function main() {
  const replset = await MongoMemoryReplSet.create({
    replSet: { count: 1, name: "kara-audit" },
  });
  const uri = replset.getUri("kara-audit");
  await mongoose.connect(uri);
  await seedDemoShop();

  const child: ChildProcess = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", "3003"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        MONGODB_URI: uri,
        JWT_SECRET: "kara-production-audit-secret-32-chars",
        NEXT_PUBLIC_APP_URL: "http://localhost:3003",
        GEMINI_API_KEY: "",
      },
      stdio: "inherit",
    }
  );

  const stop = async () => {
    child.kill("SIGTERM");
    await mongoose.disconnect();
    await replset.stop();
  };

  process.on("SIGINT", () => void stop().then(() => process.exit(0)));
  process.on("SIGTERM", () => void stop().then(() => process.exit(0)));
  child.on("exit", (code) => {
    void stop().then(() => process.exit(code ?? 1));
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
