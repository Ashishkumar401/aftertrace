import { fresh, apply, command } from "./domain.js";
export function example() {
  const at = (m) => new Date(Date.UTC(2026, 8, 14, 9, m)).toISOString();
  let x = fresh(
    {
      title: "Checkout latency spike",
      service: "checkout-api",
      owner: "Ashish Kumar",
      severity: "SEV2",
      started: at(10),
    },
    at(10),
  );
  const add = (c, m = 39) => {
    x = apply(x, command.parse(c), at(m));
  };
  const rows = [
    [0, "Deploy", "Released checkout-api v2.14.0", 142],
    [5, "Observation", "Traffic doubled during the flash sale", 214],
    [10, "Alert", "P95 latency breached the 500 ms threshold", 680],
    [15, "Alert", "Database connections reached 98% capacity", 1260],
    [20, "Observation", "Payment retries hit 3.8× baseline", 1840],
    [25, "Mitigation", "Capped retries and enabled backoff", 1120],
    [30, "Mitigation", "Raised the connection pool limit", 360],
    [35, "Observation", "Checkout latency returned to baseline", 155],
  ];
  for (const [m, kind, detail, latency] of rows)
    add({ type: "event", kind, detail, latency, at: at(m) }, Math.max(m, 10));
  function factor(label, ids, reason) {
    add({ type: "factor", label, evidence: ids.map((i) => x.events[i].id) });
    if (reason)
      add({
        type: "verdict",
        id: x.factors.at(-1).id,
        result: "Confirmed",
        reason,
      });
  }
  factor(
    "Connection pool saturation",
    [3, 6, 7],
    "Pool usage fell from 98% to 62% after resizing. Queue time returned to normal.",
  );
  factor(
    "Retry amplification",
    [4, 5],
    "Request logs showed repeated attempts for the same payment. Retry volume dropped after backoff.",
  );
  factor("Release regression", [0, 2]);
  for (const [label, owner, done] of [
    ["Add a retry budget", "Ashish Kumar", true],
    ["Load test the checkout pool", "Mira Rao", false],
    ["Set a pool saturation alert", "Dev Shah", false],
  ]) {
    add({ type: "task", label, owner, due: "2026-09-21" });
    if (done) add({ type: "toggle", id: x.tasks.at(-1).id });
  }
  add({ type: "status", status: "Monitoring" }, 40);
  return { ...x, _id: "sample-checkout", sample: true };
}
