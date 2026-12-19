import { triageRoutes } from "./triage.js";
import helmet from "helmet";
import { protect } from "./auth.js";
import express from "express";
import { fileURLToPath } from "node:url";
import { incident, change, apply, fail, fresh } from "./domain.js";
import { example } from "./seed.js";
export async function appFor(db, demo = false) {
  const col = db.collection("incidents");
  await col.createIndex({ workspace: 1, updated: -1 });
  if (demo) {
    const { _id, ...record } = example();
    await col.updateOne(
      { _id },
      { $setOnInsert: { ...record, workspace: "sample" } },
      { upsert: true },
    );
  }
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests:
            process.env.NODE_ENV === "production" ? [] : null,
        },
      },
    }),
  );
  if (process.env.RENDER === "true") app.set("trust proxy", 1);
  app.get("/healthz", async (req, res) => {
    await db.command({ ping: 1 });
    res.json({ ok: true });
  });
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (!["GET", "HEAD"].includes(req.method) && !req.is("application/json"))
        return res.status(415).json({ error: "Send JSON." });
      next();
    },
    express.json({ limit: "24kb" }),
  );
  if (demo) {
    app.get("/api/session", (req, res) =>
      res.json({ username: "Sample", demo: true }),
    );
    app.use("/api", (req, res, next) => {
      req.workspace = "sample";
      next();
    });
  } else await protect(app, db);
  const parse = (schema, body) => {
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      const i = parsed.error.issues[0];
      fail((i.path.join(".") || "Input") + ": " + i.message, 400);
    }
    return parsed.data;
  };
  triageRoutes(app, db, col, parse);
  const get = async (key, workspace) =>
    (await col.findOne({ _id: key, workspace })) ??
    fail("Incident not found.", 404);
  app.get("/api/incidents", async (req, res) => {
    const rows = await col
      .find(
        { workspace: req.workspace },
        { projection: { events: 0, history: 0, factors: 0 } },
      )
      .sort({ updated: -1 })
      .limit(100)
      .toArray();
    res.json(rows);
  });
  app.post("/api/incidents", async (req, res) => {
    const record = fresh(parse(incident, req.body));
    record.workspace = req.workspace;
    await col.insertOne(record);
    res.status(201).json(record);
  });
  app.get("/api/incidents/:id", async (req, res) =>
    res.json(await get(req.params.id, req.workspace)),
  );
  app.patch("/api/incidents/:id", async (req, res) => {
    const { version, change: c } = parse(change, req.body);
    const prior = await get(req.params.id, req.workspace);
    const conflict = () =>
      fail("This review has changed. Refresh and try again.", 409);
    if (prior.version !== version) conflict();
    const next = apply(prior, c);
    // Check at write time too. A second editor may have saved after our read.
    const result = await col.replaceOne(
      { _id: prior._id, version, workspace: req.workspace },
      next,
    );
    if (!result.matchedCount) conflict();
    res.json(next);
  });
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "Unknown API route." }),
  );
  app.use(express.static(fileURLToPath(new URL("../dist/", import.meta.url))));
  app.use((err, req, res, next) => {
    if (err.publicMessage)
      return res.status(err.status).json({ error: err.publicMessage });
    if (err.type === "entity.parse.failed")
      return res.status(400).json({ error: "Malformed JSON." });
    if (err.status === 413)
      return res.status(413).json({ error: "Request too large." });
    console.error(err.name);
    res.status(503).json({ error: "Storage unavailable. Try again." });
  });
  return app;
}
