// Only numeric observations and service aliases enter the analysis.
export function parseLogs(input) {
  if (input.length > 2000000) throw Error("Use a file under 2 MB.");
  const records = [];
  for (const [i, raw] of input.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || /^timestamp,service,status,latency_ms$/i.test(line)) continue;
    try {
      let [timestamp, service, status, latency_ms, ...extra] = line
        .split(",")
        .map((x) => x.trim());
      if (line.startsWith("{")) {
        const event = JSON.parse(line);
        if (event.httpRequest && event.resource?.labels?.service_name) {
          // Cloud Run request log. Keep URLs, remote addresses and headers out.
          timestamp = event.timestamp;
          service = event.resource.labels.service_name;
          status = event.httpRequest.status;
          const duration = event.httpRequest.latency;
          if (typeof duration !== "string") throw Error();
          if (!/^\d+(\.\d{1,9})?s$/.test(duration)) throw Error();
          latency_ms = Math.round(parseFloat(duration) * 1000);
        } else ({ timestamp, service, status, latency_ms } = event);
        extra = [];
      }
      if (
        typeof timestamp !== "string" ||
        !["number", "string"].includes(typeof status) ||
        !["number", "string"].includes(typeof latency_ms) ||
        extra.length ||
        typeof service !== "string" ||
        !/^[\w.-]{1,45}$/.test(service) ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,9})?Z$/.test(timestamp) ||
        !Number.isFinite(Date.parse(timestamp)) ||
        new Date(timestamp).toISOString().slice(0, 19) !==
          timestamp.slice(0, 19) ||
        Date.parse(timestamp) > Date.now() ||
        !/^[1-5]\d{2}$/.test(String(status)) ||
        !/^\d{1,6}(\.\d+)?$/.test(String(latency_ms)) ||
        +latency_ms > 600000
      )
        throw Error();
      records.push({
        at: Date.parse(timestamp),
        service,
        status: +status,
        ms: Math.round(+latency_ms),
      });
    } catch {
      throw Error(
        "Line " +
          (i + 1) +
          ": expected a past UTC timestamp, service alias, HTTP status and latency in ms.",
      );
    }
    if (records.length > 10000)
      throw Error("Limit the import to 10,000 requests.");
  }
  if (!records.length) throw Error("Add at least one request.");
  if (new Set(records.map((r) => r.service)).size > 100)
    throw Error("Use up to 100 services.");
  return records.sort((a, b) => a.at - b.at);
}

export function exampleLogs() {
  const rows = ["timestamp,service,status,latency_ms"];
  for (let i = 0; i < 24; i++) {
    for (const service of ["checkout-api", "inventory", "payments"]) {
      for (let j = 0; j < 20; j++) {
        const at = new Date(Date.UTC(2026, 8, 14, 9, i, j * 3)).toISOString();
        const spike = i >= 9 && i < 16;
        const bad =
          spike &&
          (service === "checkout-api"
            ? j < 7
            : service === "payments" && j < 2);
        const ms =
          85 +
          ((j * 37 + i * 23) % 82) +
          (service === "checkout-api" && spike
            ? 620 + Math.round(1050 * Math.sin((i - 9) * 0.48))
            : 0);
        rows.push([at, service, bad ? 504 : 200, ms].join(","));
      }
    }
  }
  return rows.join("\n");
}
export const percentile = (values) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];

// Fit two latency regimes per service. Abstain on sparse or weak separation.
function clusters(points) {
  const values = points.map((p) => p.p95);
  let low = Math.min(...values),
    high = Math.max(...values);
  if (values.length < 6 || low === high) return null;
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    const a = values.filter((v) => v <= mid),
      b = values.filter((v) => v > mid);
    if (!a.length || !b.length) return null;
    const l = mean(a),
      h = mean(b);
    if (l === low && h === high) break;
    low = l;
    high = h;
  }
  if (high - low < 100 || high < 2 * low) return null;
  return {
    low: Math.round(low),
    high: Math.round(high),
    cut: (low + high) / 2,
  };
}
export function analyze(records) {
  const services = new Map();
  for (const row of records) {
    if (!services.has(row.service)) services.set(row.service, []);
    services.get(row.service).push(row);
  }
  return Array.from(services, ([service, rows]) => {
    const start = rows[0].at,
      span = rows.at(-1).at - start;
    const width = Math.max(60000, Math.ceil((span + 1) / 24 / 60000) * 60000);
    const bins = new Map();
    const statuses = {};
    for (const row of rows) {
      const bucket = Math.floor((row.at - start) / width);
      if (!bins.has(bucket)) bins.set(bucket, []);
      bins.get(bucket).push(row);
      if (row.status >= 500)
        statuses[row.status] = (statuses[row.status] || 0) + 1;
    }
    const points = Array.from(bins.values(), (batch) => ({
      at: new Date(batch[0].at).toISOString(),
      count: batch.length,
      errors: batch.filter((r) => r.status >= 500).length,
      p95: percentile(batch.map((r) => r.ms)),
    }));
    const model = clusters(points);
    for (const p of points) p.slow = !!model && p.p95 > model.cut;
    const errors = Object.values(statuses).reduce((a, b) => a + b, 0);
    const top = Object.keys(statuses).sort(
      (a, b) => statuses[b] - statuses[a],
    )[0];
    return {
      service,
      points,
      model,
      errors,
      top,
      hits: statuses[top],
      count: rows.length,
      width,
      peak: Math.max(...points.map((p) => p.p95)),
      slow: points.filter((p) => p.slow).length,
    };
  }).sort((a, b) => b.errors - a.errors || b.slow - a.slow || b.peak - a.peak);
}
