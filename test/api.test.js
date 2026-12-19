import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { temporaryDatabase } from "../server/temporary.js";
import { MongoClient } from "mongodb";
import { appFor } from "../server/app.js";
let mongo, client, db, http;
const base = "/api/incidents";
const body = {
  title: "API lag",
  severity: "SEV1",
  owner: "Team A",
  service: "orders",
  started: "2025-01-01T00:00:00.000Z",
};
const create = async () => (await http.post(base).send(body).expect(201)).body;
const patch = (x, change) =>
  http.patch(base + "/" + x._id).send({ version: x.version, change });
const event = {
  type: "event",
  kind: "Mitigation",
  at: body.started,
  detail: "Scaled replicas",
  latency: 120,
};
before(async () => {
  mongo = await temporaryDatabase();
  client = await MongoClient.connect(mongo.getUri());
  db = client.db("aftertrace_test");
  http = request(await appFor(db, true));
});
after(async () => {
  await client?.close();
  await mongo?.stop();
});
test("sample seeding is idempotent", async () => {
  await appFor(db, true);
  assert.equal(
    await db.collection("incidents").countDocuments({ sample: true }),
    1,
  );
});
test("rejects empty and unexpected fields", async () => {
  for (const b of [
    { owner: " " },
    { extra: true },
    { severity: "SEV9" },
    { owner: { $gt: "" } },
  ])
    await http
      .post(base)
      .send({ ...body, ...b })
      .expect(400);
});
test("bad JSON and absent records return JSON errors", async () => {
  await http.post(base).type("json").send("{").expect(400);
  await http.get(base + "/nothing").expect(404);
  await http.post(base).type("text").send("x").expect(415);
});
test("requires mitigation before resolution", async () => {
  const x = await create();
  await patch(x, { type: "status", status: "Resolved" }).expect(422);
  const y = (await patch(x, event).expect(200)).body;
  const done = (
    await patch(y, { type: "status", status: "Resolved" }).expect(200)
  ).body;
  assert.ok(done.resolved);
});
test("one of two competing writes wins", async () => {
  const x = await create();
  const res = await Promise.all([
    patch(x, event),
    patch(x, { ...event, detail: "second" }),
  ]);
  assert.deepEqual(res.map((r) => r.status).sort(), [200, 409]);
  const saved = await db.collection("incidents").findOne({ _id: x._id });
  assert.equal(saved.history.length, 1);
  assert.equal(saved.events.length, 1);
});
test("out-of-order events sort chronologically and duplicates fail", async () => {
  let x = await create();
  x = (await patch(x, event).expect(200)).body;
  await patch(x, event).expect(409);
  x = (
    await patch(x, {
      ...event,
      kind: "Deploy",
      at: "2024-12-31T22:15:00Z",
    }).expect(200)
  ).body;
  assert.equal(x.events[0].kind, "Deploy");
});
test("link evidence only within an incident and retain the decision", async () => {
  let x = (await patch(await create(), event)).body;
  const f = {
    type: "factor",
    label: "Low capacity",
    evidence: [x.events[0].id],
  };
  await patch(await create(), f).expect(422);
  x = (await patch(x, f).expect(200)).body;
  x = (
    await patch(x, {
      type: "verdict",
      id: x.factors[0].id,
      result: "Confirmed",
      reason: "Confirmed with logs",
    }).expect(200)
  ).body;
  const read = (
    await request(await appFor(db, true))
      .get(base + "/" + x._id)
      .expect(200)
  ).body;
  assert.deepEqual(read, x);
});
test("task completion is reversible", async () => {
  let x = (
    await patch(await create(), {
      type: "task",
      label: "Fix",
      owner: "Team",
      due: "2027-01-01",
    }).expect(200)
  ).body;
  for (const expected of [true, false]) {
    x = (await patch(x, { type: "toggle", id: x.tasks[0].id }).expect(200))
      .body;
    assert.equal(x.tasks[0].done, expected);
  }
});
test("bad data leaves the original document intact", async () => {
  const x = await create();
  for (const latency of [-1, 1.1, "3", 700000])
    await patch(x, { ...event, latency }).expect(400);
  await patch(x, { ...event, at: "2099-01-01T00:00:00Z" }).expect(422);
  assert.deepEqual((await http.get(base + "/" + x._id)).body, x);
});
test("account data survives a new app and is isolated from another user", async () => {
  const app = await appFor(db);
  const alice = request.agent(app),
    bob = request.agent(app);
  const login = { username: "review_a", password: "test-only-private-account" };
  await request(app).get("/healthz").expect(200);
  await request(app).get(base).expect(401);
  await alice.post("/api/register").send(login).expect(200);
  await bob
    .post("/api/register")
    .send({ ...login, username: "review_b" })
    .expect(200);
  const record = (await alice.post(base).send(body).expect(201)).body;
  await bob.get(base + "/" + record._id).expect(404);
  await bob
    .patch(base + "/" + record._id)
    .send({ version: 0, change: event })
    .expect(404);
  assert.equal((await bob.get(base)).body.length, 0);
  await alice.post("/api/logout").send({}).expect(200);
  await alice.get(base).expect(401);
  const next = request.agent(await appFor(db));
  await next
    .post("/api/login")
    .send({ ...login, password: "wrong-password" })
    .expect(401);
  await next.post("/api/login").send(login).expect(200);
  assert.equal((await next.get(base)).body[0]._id, record._id);
});

test("repeated evidence links are stored once without hiding invalid links", async () => {
  const x = (await patch(await create(), event).expect(200)).body;
  const other = (await patch(await create(), event).expect(200)).body;
  const id = x.events[0].id;
  const factor = { type: "factor", label: "Low capacity" };
  await patch(x, { ...factor, evidence: [id, id, other.events[0].id] }).expect(
    422,
  );
  const result = await patch(x, { ...factor, evidence: [id, id] }).expect(200);
  assert.deepEqual(result.body.factors[0].evidence, [id]);
  const saved = await db.collection("incidents").findOne({ _id: x._id });
  assert.equal(saved.factors.length, 1);
  assert.deepEqual(saved.factors[0].evidence, [id]);
});

import { analyze, parseLogs, exampleLogs } from "../client/signals.js";
test("triage ranks failures, fits a latency split and builds a traceable review", async () => {
  const [r, second, third] = analyze(parseLogs(exampleLogs()));
  assert.equal(r.service, "checkout-api");
  assert.deepEqual([r.errors, second.errors, third.errors], [49, 14, 0]);
  assert.equal(r.slow, 6);
  assert.equal(third.model, null);
  const payload = {
    points: r.points,
    service: r.service,
    owner: "SRE",
    source: "Practice",
    severity: "SEV2",
  };
  const x = (
    await http
      .post(base + "/triage")
      .send(payload)
      .expect(201)
  ).body;
  assert.equal(x.events.length, 24);
  assert.equal(x.tasks.length, 1);
  assert.equal(x.factors[0].result, "Possible");
  assert.deepEqual(
    x.factors[0].evidence,
    x.events.filter((e) => e.kind === "Alert").map((e) => e.id),
  );
  const invalid = { ...r.points[0], errors: 999 };
  await http
    .post(base + "/triage")
    .send({ ...payload, points: [invalid] })
    .expect(422);
  await http
    .post(base + "/triage")
    .send({ ...payload, points: [] })
    .expect(400);
});
test("log parser rejects bad rows and discards unrelated JSON fields", () => {
  const record = {
    timestamp: body.started,
    service: "api",
    status: 502,
    latency_ms: 14,
    token: "ignore",
  };
  const data = parseLogs(JSON.stringify(record));
  assert.deepEqual(Object.keys(data[0]), ["at", "service", "status", "ms"]);
  assert.equal(analyze(data)[0].model, null);
  assert.throws(() => parseLogs("2025-02-30T00:00:00Z,svc,502,7"), /Line 1/);
  assert.throws(() => parseLogs("bad"), /Line 1/);
});
test("probe and triage require authentication outside demo", async () => {
  const anon = request(await appFor(db));
  await anon.get(base + "/probe").expect(401);
  await anon
    .post(base + "/triage")
    .send({})
    .expect(401);
  const r = await http.get(base + "/probe").expect(200);
  assert.ok(r.body.dbMs >= 0);
});
test("Cloud Run request entries convert seconds to ms and omit client data", () => {
  const line = JSON.stringify({
    timestamp: "2025-01-01T00:00:01.123456789Z",
    resource: { labels: { service_name: "web" } },
    httpRequest: {
      status: 504,
      latency: "1.245s",
      requestUrl: "https://example.test/private",
    },
  });
  assert.deepEqual(parseLogs(line), [
    {
      at: Date.parse("2025-01-01T00:00:01.123Z"),
      service: "web",
      status: 504,
      ms: 1245,
    },
  ]);
});

test("logout invalidates the original session on the server", async () => {
  const app = await appFor(db);
  const credentials = {
    username: "logout_check",
    password: "test-only-logout-account",
  };
  const account = await request(app)
    .post("/api/register")
    .send(credentials)
    .expect(200);
  const cookie = account.headers["set-cookie"][0].split(";")[0];
  const probe = () =>
    request(app)
      .get(base + "/probe")
      .set("Cookie", cookie);
  await probe().expect(200);
  await request(app)
    .post("/api/logout")
    .set("Cookie", cookie)
    .send({})
    .expect(200);
  // A new request reuses the original value even if logout cleared the browser cookie.
  await probe().expect(401);
  const fresh = request.agent(app);
  await fresh.post("/api/login").send(credentials).expect(200);
  await fresh.get(base + "/probe").expect(200);
  await probe().expect(401);
});

test("Cloud Run latency must be a duration string", () => {
  const line = (latency) =>
    JSON.stringify({
      timestamp: body.started,
      resource: { labels: { service_name: "web" } },
      httpRequest: { status: 200, latency },
    });
  assert.equal(parseLogs(line("1.245s"))[0].ms, 1245);
  assert.equal(parseLogs(line("30s"))[0].ms, 30000);
  assert.equal(parseLogs(line("12.345678901s"))[0].ms, 12346);
  for (const value of ["5sabc", "", ["1.245s"], null, 1, {}, true]) {
    assert.throws(() => parseLogs(line("1s") + "\n" + line(value)), /Line 2/);
  }
});

test("latency model checks window count, gap and ratio independently", () => {
  function classify(values) {
    return analyze(
      values.map((ms, i) => ({
        ms,
        service: "web",
        status: 200,
        at: Date.parse(body.started) + i * 60000,
      })),
    )[0];
  }
  assert.equal(classify([100, 100, 100, 200, 200]).model, null);
  assert.equal(classify([50, 50, 50, 140, 140, 140]).model, null);
  assert.equal(classify([150, 150, 150, 250, 250, 250]).model, null);
  const boundary = classify([100, 100, 100, 200, 200, 200]);
  assert.deepEqual(boundary.model, { low: 100, high: 200, cut: 150 });
  assert.equal(boundary.slow, 3);
});
