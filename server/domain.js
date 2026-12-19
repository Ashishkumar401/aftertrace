import { z } from "zod";
import { randomUUID } from "node:crypto";
const text = (n) => z.string().trim().min(1).max(n);
const id = z.uuid();
const time = z.iso.datetime();
const severity = z.enum(["SEV1", "SEV2", "SEV3"]);
export const incident = z.strictObject({
  title: text(100),
  service: text(50),
  owner: text(50),
  severity,
  started: time,
});
const status = z.enum(["Investigating", "Monitoring", "Resolved"]);
export const command = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("event"),
    kind: z.enum(["Deploy", "Alert", "Observation", "Mitigation"]),
    at: time,
    detail: text(300),
    latency: z.number().int().min(0).max(600000).nullable(),
  }),
  z.strictObject({
    type: z.literal("factor"),
    label: text(130),
    evidence: z.array(id).min(1).max(15),
  }),
  z.strictObject({
    type: z.literal("verdict"),
    id,
    result: z.enum(["Possible", "Confirmed", "Ruled out"]),
    reason: text(240),
  }),
  z.strictObject({
    type: z.literal("task"),
    label: text(160),
    owner: text(50),
    due: z.iso.date(),
  }),
  z.strictObject({ type: z.literal("toggle"), id }),
  z.strictObject({ type: z.literal("status"), status }),
]);
export const change = z.strictObject({
  version: z.number().int().nonnegative(),
  change: command,
});
export const fail = (message, status = 422) => {
  throw Object.assign(new Error(message), { status, publicMessage: message });
};
export function fresh(data, now = new Date().toISOString()) {
  if (Date.parse(data.started) > Date.parse(now))
    fail("Start time cannot be in the future.");
  return {
    ...data,
    _id: randomUUID(),
    version: 0,
    updated: now,
    status: "Investigating",
    events: [],
    factors: [],
    tasks: [],
    history: [],
  };
}
export function apply(current, c, now = new Date().toISOString()) {
  const x = structuredClone(current);
  const find = (arr) =>
    arr.find((a) => a.id === c.id) ?? fail("Item not found.", 404);
  const item = { ...c, id: randomUUID() };
  delete item.type;
  let note;
  if (x.version >= 500) fail("Review limit reached (500 changes).");
  switch (c.type) {
    case "event":
      if (Date.parse(c.at) > Date.parse(now))
        fail("Evidence cannot be in the future.");
      if (
        x.events.some(
          (e) =>
            Date.parse(e.at) === Date.parse(c.at) &&
            e.detail === c.detail &&
            e.kind === c.kind,
        )
      )
        fail("That event is already on the timeline.", 409);
      x.events.push(item);
      x.events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      note = c.kind + " added: " + c.detail;
      break;
    case "factor":
      if (!c.evidence.every((k) => x.events.some((e) => e.id === k)))
        fail("Choose evidence from this incident.");
      x.factors.push({
        ...item,
        evidence: [...new Set(c.evidence)],
        result: "Possible",
      });
      note = "Proposed: " + c.label;
      break;
    case "verdict": {
      const f = find(x.factors);
      f.result = c.result;
      f.reason = c.reason;
      note = c.result + ": " + f.label + " — " + c.reason;
      break;
    }
    case "task":
      x.tasks.push({ ...item, done: false });
      note = "Assigned to " + c.owner + ": " + c.label;
      break;
    case "toggle": {
      const t = find(x.tasks);
      t.done = !t.done;
      note = (t.done ? "Completed: " : "Reopened: ") + t.label;
      break;
    }
    case "status":
      if (
        c.status === "Resolved" &&
        !x.events.some(
          (e) =>
            e.kind === "Mitigation" &&
            Date.parse(e.at) >= Date.parse(x.started),
        )
      )
        fail("Record a mitigation at or after the start before resolving.");
      if (c.status === x.status) fail("Status is unchanged.");
      x.status = c.status;
      x.resolved = c.status === "Resolved" ? now : null;
      note = "Status changed to " + c.status;
      break;
    default:
      fail("Unknown operation.");
  }
  x.updated = now;
  x.version++;
  x.history.unshift({ at: now, note });
  return x;
}
