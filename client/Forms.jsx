import React, { useRef, useEffect } from "react";
import { X } from "lucide-react";
import { clock } from "./lib";
export default function Forms({ mode, x, close, submit, busy, error }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  const { type, item } = mode;
  const names = {
    event: "Add evidence",
    factor: "Link a factor",
    task: "Assign action",
    new: "New incident",
    verdict: "Review factor",
  };
  const input = (name, label, placeholder, maxLength = 50, props = {}) => (
    <label>
      {label}
      <input required {...{ name, placeholder, maxLength }} {...props} />
    </label>
  );
  const select = (name, label, options, value) => (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {options.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
    </label>
  );
  function save(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      data = Object.fromEntries(form);
    if (type === "event") {
      data.at = new Date(data.at + "Z").toISOString();
      data.latency = data.latency === "" ? null : Number(data.latency);
    }
    if (type === "new")
      data.started = new Date(data.started + "Z").toISOString();
    if (type === "factor") data.evidence = form.getAll("evidence");
    if (item) data.id = item.id;
    submit(type === "new" ? data : { ...data, type }, type === "new");
  }
  const now = new Date().toISOString().slice(0, 16);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      aria-label={names[type]}
    >
      <form onSubmit={save}>
        <div className="between">
          <h2>{names[type]}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            disabled={busy}
          >
            <X size={17} />
          </button>
        </div>
        {type === "new" && (
          <>
            {input(
              "title",
              "Incident title",
              "e.g. Delayed invoice delivery",
              100,
            )}
            {input("service", "Service", "billing-worker")}
            {input("owner", "Incident lead", "Full name")}
            {select("severity", "Severity", ["SEV1", "SEV2", "SEV3"], "SEV2")}
            {input("started", "Start time (UTC)", "", 25, {
              type: "datetime-local",
              defaultValue: now,
              max: now,
            })}
          </>
        )}
        {type === "event" && (
          <>
            {select("kind", "Event type", [
              "Observation",
              "Deploy",
              "Alert",
              "Mitigation",
            ])}
            {input("at", "Event time (UTC)", "", 25, {
              type: "datetime-local",
              defaultValue: now,
              max: now,
            })}
            {input(
              "detail",
              "What happened?",
              "Describe a measurable observation",
              300,
            )}
            {input("latency", "P95 latency in ms (optional)", "e.g. 450", 6, {
              type: "number",
              required: false,
              min: 0,
              max: 600000,
            })}
          </>
        )}
        {type === "factor" && (
          <>
            {input(
              "label",
              "Possible contributor",
              "e.g. Slow upstream dependency",
              130,
            )}
            <strong>Link supporting evidence</strong>
            <section className="choices">
              {x.events.map((e) => (
                <label key={e.id}>
                  <input name="evidence" type="checkbox" value={e.id} />
                  {clock(e.at)} · {e.detail}
                </label>
              ))}
            </section>
          </>
        )}
        {type === "verdict" && (
          <>
            <h3>{item.label}</h3>
            <section className="choices">
              {x.events
                .filter((e) => item.evidence.includes(e.id))
                .map((e) => (
                  <p key={e.id}>
                    {clock(e.at)} · {e.detail}
                  </p>
                ))}
            </section>
            {select(
              "result",
              "Decision",
              ["Possible", "Confirmed", "Ruled out"],
              item.result,
            )}
            {input(
              "reason",
              "Reason for decision",
              "What supports this decision?",
              240,
              { defaultValue: item.reason || "" },
            )}
          </>
        )}
        {type === "task" && (
          <>
            {input("label", "Action", "e.g. Add a connection pool alert", 160)}
            {input("owner", "Owner", "Full name")}
            {input("due", "Due date", "", 12, { type: "date" })}
          </>
        )}
        {error && <div role="alert">{error}</div>}
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : type === "new" ? "Create incident" : "Save"}
        </button>
      </form>
    </dialog>
  );
}
