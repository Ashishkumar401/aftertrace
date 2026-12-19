import { z } from "zod";
import { apply, fresh, fail } from "./domain.js";
import { rateLimit } from "express-rate-limit";

const snapshot = z.strictObject({
  service: z.string().regex(/^[\w.-]{1,45}$/),
  owner: z.string().trim().min(1).max(50),
  source: z.enum(["Practice", "Import", "Probe"]),
  severity: z.enum(["SEV1", "SEV2", "SEV3"]),
  points: z
    .array(
      z.strictObject({
        at: z.iso.datetime(),
        count: z.int().min(1).max(10000),
        errors: z.int().min(0).max(10000),
        p95: z.int().min(0).max(600000),
        slow: z.boolean(),
      }),
    )
    .min(1)
    .max(24),
});
export function triageRoutes(app, db, col, parse) {
  app.get(
    "/api/incidents/probe",
    rateLimit({
      windowMs: 60000,
      limit: 60,
      message: { error: "Wait a minute before checking again." },
    }),
    async (req, res) => {
      const start = performance.now();
      await db.command({ ping: 1 });
      res
        .set("Cache-Control", "no-store")
        .json({
          at: new Date().toISOString(),
          dbMs: Math.round(performance.now() - start),
        });
    },
  );
  app.post("/api/incidents/triage", async (req, res) => {
    const { service, owner, source, severity, points } = parse(
      snapshot,
      req.body,
    );
    if (
      points.some(
        (p, i) =>
          p.errors > p.count ||
          (i > 0 && Date.parse(p.at) <= Date.parse(points[i - 1].at)),
      ) ||
      points.reduce((n, p) => n + p.count, 0) > 10000
    )
      fail("Inconsistent measurements.");
    const errors = points.reduce((n, p) => n + p.errors, 0);
    const first = points.find((p) => p.slow || p.errors) || points[0];
    const issue = errors
      ? "HTTP failures"
      : points.some((p) => p.slow)
        ? "Latency shift"
        : "Latency review";
    let x = fresh({
      service,
      owner,
      severity,
      started: first.at,
      title: issue + " · " + service,
    });
    x.workspace = req.workspace;
    x.source = source;
    for (const p of points) {
      x = apply(x, {
        type: "event",
        kind: p.errors || p.slow ? "Alert" : "Observation",
        at: p.at,
        latency: p.p95,
        detail:
          source +
          " · " +
          p.errors +
          " server errors / " +
          p.count +
          " requests" +
          (p.slow ? " · elevated latency cluster" : ""),
      });
    }
    const alerts = x.events.filter((e) => e.kind === "Alert");
    if (alerts.length) {
      x = apply(x, {
        type: "factor",
        label: errors
          ? "Upstream failures or timeouts"
          : "Possible capacity pressure",
        evidence: alerts.slice(0, 15).map((e) => e.id),
      });
    }
    x = apply(x, {
      type: "task",
      label: errors
        ? "Compare failing requests with upstream traces before assigning cause"
        : "Check capacity and release history against the latency timeline",
      owner,
      due: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    });
    await col.insertOne(x);
    res.status(201).json(x);
  });
}
