import { pathToFileURL } from "node:url";
import { MongoClient } from "mongodb";
import { appFor } from "./app.js";
export async function serve(uri, demo, cleanup = async () => {}) {
  if (!uri) throw Error("Set MONGODB_URI in .env or run npm run demo.");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const app = await appFor(client.db(), demo);
  const server = app.listen(
    Number(process.env.PORT || 4100),
    !demo && process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
    () => console.log("Open http://127.0.0.1:" + server.address().port),
  );
  const stop = () =>
    server.close(async () => {
      await client.close();
      await cleanup();
    });
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  await serve(process.env.MONGODB_URI, false).catch((e) => {
    console.error(
      "Startup failed. Check MONGODB_URI and database access.",
      e.name,
    );
    process.exit(1);
  });
