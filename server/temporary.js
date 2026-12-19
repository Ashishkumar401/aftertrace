import { MongoMemoryServer } from "mongodb-memory-server-core";
export function temporaryDatabase() {
  return MongoMemoryServer.create({
    instance: { args: process.platform === "win32" ? [] : ["--nounixsocket"] },
    binary: { version: "7.0.24" },
  });
}
