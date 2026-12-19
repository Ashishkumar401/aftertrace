export const clock = (s) => s.slice(11, 16);
export const date = (s) =>
  new Date(s).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const code = (x) =>
  x.sample ? "INC-2048" : "INC-" + x._id.slice(0, 6).toUpperCase();
export async function api(id = "", method = "GET", data) {
  const r = await fetch("/api/incidents" + (id ? "/" + id : ""), {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(9000),
  });
  if (r.status === 401) window.dispatchEvent(new Event("sessionexpired"));
  const json = await r.json();
  if (!r.ok) throw Error(json.error || "Request failed.");
  return json;
}
export function report(x) {
  const lines = [
    "# " + code(x) + " · " + x.title,
    x.service + " · " + x.severity + " · " + x.status + " · " + x.owner,
    "Started " + x.started,
    x.sample ? "Synthetic training incident" : "",
    x.source
      ? "Evidence source: " +
        x.source +
        (x.source === "Practice" ? " (synthetic)" : "")
      : "",
    "## Timeline",
    ...x.events.map(
      (e, i) =>
        i +
        1 +
        ". " +
        e.at +
        " — " +
        e.kind +
        " — " +
        e.detail +
        (e.latency == null ? "" : " (" + e.latency + " ms)"),
    ),
    "",
    "## Contributing factors",
    ...x.factors.map(
      (f) =>
        "- [" +
        f.result +
        "] " +
        f.label +
        " — evidence " +
        f.evidence
          .map((k) => "#" + (x.events.findIndex((e) => e.id === k) + 1))
          .join(", ") +
        " — " +
        (f.reason || "Awaiting review"),
    ),
    "",
    "## Actions",
    ...x.tasks.map(
      (t) =>
        "- [" +
        (t.done ? "x" : " ") +
        "] " +
        t.label +
        " · " +
        t.owner +
        " · " +
        t.due,
    ),
    "",
    "## History",
    ...x.history.map((h) => "- " + h.at + " · " + h.note),
  ];
  const url = URL.createObjectURL(
    new Blob([lines.join("\n")], { type: "text/markdown" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = code(x) + "-review.md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
