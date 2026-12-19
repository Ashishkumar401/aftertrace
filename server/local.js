import { MongoMemoryServer } from "mongodb-memory-server-core";
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { serve } from "./start.js";
if (process.env.NODE_ENV === "production")
  throw Error("For hosting, configure MONGODB_URI and use npm start.");
const dbPath = join(homedir(), ".aftertrace", "data");
await mkdir(dbPath, { recursive: true });
const mongo = await MongoMemoryServer.create({
  instance: {
    dbPath,
    storageEngine: "wiredTiger",
    args: process.platform === "win32" ? [] : ["--nounixsocket"],
  },
  binary: { version: "7.0.24" },
});
console.log("Local MongoDB data directory:", dbPath);
await serve(mongo.getUri("aftertrace"), false, () =>
  mongo.stop({ doCleanup: false }),
);
