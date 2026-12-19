import React, { useState, useRef } from "react";
import {
  Upload,
  Activity,
  ArrowUpRight,
  ScanLine,
  Radio,
  ChevronRight,
  CheckCircle2,
  Layers3,
} from "lucide-react";
import { api, clock, date } from "./lib";
import { analyze, parseLogs, exampleLogs, percentile } from "./signals";
import "./triage.css";

const practice = analyze(parseLogs(exampleLogs()));
const fmt = (n) => n.toLocaleString("en-US");
const percent = (a, b) => ((100 * a) / b).toFixed(1) + "%";
function Plot({ result }) {
  const { points, peak, model } = result;
  const [index, setIndex] = useState(points.findIndex((p) => p.p95 === peak));
  const pt = points[index] || points[0];
  return (
    <div className="pulsePlot">
      <div className="between">
        <strong>P95 latency</strong>
        <span className="spacer" />
        <small>
          {date(pt.at)} · {clock(pt.at)} UTC
        </small>
      </div>
      <div className="reading">
        <b>{fmt(pt.p95)} ms</b> · {pt.errors} errors / {pt.count} requests
      </div>
      <div className="bars">
        {points.map((p, i) => (
          <button
            key={p.at}
            title={p.at + " · " + p.p95 + " ms"}
            aria-label={"Inspect " + p.at + " " + p.p95 + " milliseconds"}
            aria-pressed={i === index}
            onFocus={() => setIndex(i)}
            onMouseEnter={() => setIndex(i)}
            onClick={() => setIndex(i)}
          >
            <span
              style={{ height: Math.max(3, (p.p95 / (peak || 1)) * 96) + "%" }}
              className={p.slow ? "slow" : ""}
            />
          </button>
        ))}
        {model && (
          <div
            className="baseline"
            style={{ bottom: (96 * model.cut) / peak + "%" }}
          />
        )}
      </div>
      <div className="between axis">
        <span>{clock(points[0].at)}</span>
        <span>{result.width / 60000} min windows · UTC</span>
        <span>{clock(points.at(-1).at)}</span>
      </div>
    </div>
  );
}
export default function Triage({
  active,
  user,
  save,
  busy,
  rows,
  load,
  go,
  tasks,
  open: openForm,
}) {
  const [generation, setGeneration] = useState(0);
  const [source, setSource] = useState("Practice"),
    [results, setResults] = useState(practice),
    [sel, setSel] = useState(0),
    [input, setInput] = useState(""),
    [error, setError] = useState(""),
    [probe, setProbe] = useState(null),
    [running, setRunning] = useState(false),
    [owner, setOwner] = useState(user.username),
    [severity, setSeverity] = useState("SEV2");
  const dialog = useRef(null);
  if (!active) return null;
  const r = results[sel];
  const total = results.reduce((a, b) => a + b.count, 0),
    errors = results.reduce((a, b) => a + b.errors, 0);
  const open = rows.filter(
    (x) => x.status !== "Resolved" && x.source !== "Practice",
  );
  const setData = (d, s) => {
    setGeneration((n) => n + 1);
    setSource(s);
    setResults(d);
    setSel(0);
    setSeverity("SEV2");
    setError("");
  };
  const choices = results.map((v, i) => (
    <button key={v.service} aria-pressed={sel === i} onClick={() => setSel(i)}>
      <span className="svc">
        <i />
        {v.service}
      </span>
      <span>{fmt(v.count)}</span>
      <span>{v.errors}</span>
      <span>{fmt(v.peak)} ms</span>
      <ChevronRight />
    </button>
  ));
  async function check() {
    setRunning(true);
    setError("");
    const samples = [];
    try {
      for (let i = 0; i < 6; i++) {
        const start = performance.now();
        const result = await api("probe");
        samples.push({
          at: Date.parse(result.at),
          ms: Math.round(performance.now() - start),
          db: result.dbMs,
          service: "aftertrace-api",
          status: 200,
        });
        if (i < 5) await new Promise((resolve) => setTimeout(resolve, 250));
      }
      setProbe({
        db: percentile(samples.map((p) => p.db)),
        time: clock(new Date(samples.at(-1).at).toISOString()),
      });
      setData(analyze(samples), "Probe");
    } catch (e) {
      setError(
        "Live check incomplete (" + samples.length + "/6). " + e.message,
      );
    } finally {
      setRunning(false);
    }
  }
  function ingest() {
    try {
      setData(
        analyze(parseLogs(input)),
        input.trim() === exampleLogs() ? "Practice" : "Import",
      );
      setInput("");
      dialog.current.close();
    } catch (e) {
      setError(e.message);
    }
  }
  const slow = r.points.filter((p) => p.slow);
  const first = r.points.find((p) => p.errors || p.slow);
  return (
    <section className="triage">
      <div className="between triTitle">
        <div>
          <h1>Signal triage</h1>
          <p>
            Find the affected service, inspect the spike and assign the next
            check.
          </p>
        </div>
        <span className="spacer" />
        <button className="outline" disabled={running} onClick={check}>
          <Radio />
          {running ? "Checking…" : "Run live check"}
        </button>
        <button
          disabled={running}
          className="primary"
          onClick={() => {
            setError("");
            dialog.current.showModal();
          }}
        >
          <Upload />
          Import logs
        </button>
      </div>
      <div className="workstrip">
        <button onClick={() => go("incidents")}>
          <Layers3 /> {open.length} open incidents
        </button>
        <button onClick={() => go("actions")}>
          <CheckCircle2 />{" "}
          {
            tasks.filter((t) => !t.done && t.parent.source !== "Practice")
              .length
          }{" "}
          pending actions
        </button>
        {rows[0] && (
          <button onClick={() => load(rows[0]._id)}>
            Latest · {rows[0].title}
            <ArrowUpRight />
          </button>
        )}
        <span className="spacer" />
        <button onClick={() => openForm("new")}>New incident</button>
        <button onClick={() => go("incidents")}>
          All reviews <ChevronRight />
        </button>
      </div>
      {error && !dialog.current?.open && <p role="alert">{error}</p>}
      <div className="sourceLine">
        <strong>
          {source === "Practice"
            ? "Practice · synthetic traffic"
            : source === "Probe"
              ? "Live check · Aftertrace"
              : "Imported traffic"}
        </strong>
        <span>
          {source === "Practice"
            ? "Try the checkout outage, or import your own HTTP logs."
            : source === "Probe"
              ? "6 successful API calls · database ping P95 " +
                probe.db +
                " ms · " +
                probe.time +
                " UTC. Browser round trips include network time."
              : "Only aggregates are saved when you create a review."}
        </span>
        {source !== "Practice" && (
          <button onClick={() => setData(practice, "Practice")}>
            Reset to practice
          </button>
        )}
      </div>
      <div className="triGrid">
        <section className="signals">
          <div className="between">
            <span className="eyebrow">
              <Activity /> Traffic overview
            </span>
            <span className="spacer" />
            <span>
              {results.length} {results.length === 1 ? "service" : "services"}
            </span>
          </div>
          <div className="kpis">
            {[
              [fmt(total), "Requests"],
              [fmt(errors), "HTTP 5xx"],
              [percent(errors, total), "Failure rate"],
            ].map(([a, b]) => (
              <div key={b}>
                <strong>{a}</strong>
                <span>{b}</span>
              </div>
            ))}
          </div>
          <div className="serviceTable">
            <div>
              <span>Service</span>
              <span>Calls</span>
              <span>5xx</span>
              <span>Peak P95</span>
              <span />
            </div>
            {choices}
          </div>
        </section>
        <section className="inspect">
          <div className="between">
            <h2>{r.service}</h2>
            <span className="spacer" />
            <em>{source}</em>
          </div>
          <Plot result={r} key={generation + ":" + r.service} />
        </section>
      </div>
      <section className="insight">
        <div>
          <div className="eyebrow">
            <ScanLine /> AI analysis · local K-means
          </div>
          <h2>
            {r.errors
              ? r.service +
                " accounts for " +
                percent(r.errors, errors) +
                " of server errors"
              : slow.length
                ? "A slower response group stands out"
                : "No strong latency split detected"}
          </h2>
          <p>
            {r.errors > 0 && (
              <>
                HTTP {r.top} occurred {r.hits} times.{" "}
              </>
            )}
            {r.model ? (
              <>
                The model grouped {slow.length} of {r.points.length} windows
                around {fmt(r.model.high)} ms versus {fmt(r.model.low)} ms for
                the lower group.{" "}
              </>
            ) : r.points.length < 6 ? (
              "At least six time windows are needed for clustering. "
            ) : (
              "The two groups did not meet the separation threshold. "
            )}
            {first && (
              <>
                First flagged window starts {date(first.at)} at{" "}
                {clock(first.at)} UTC.{" "}
              </>
            )}
          </p>
          <p>
            <b>Next check · </b>
            {r.top === "504"
              ? "Compare gateway timeouts with upstream response times and retry counts."
              : r.errors
                ? "Trace failed requests and compare upstream errors with recent deploys."
                : r.slow
                  ? "Compare capacity and queue depth during the slow windows."
                  : "Collect more traffic before drawing conclusions."}
          </p>
          <details>
            <summary>How the analysis works</summary>
            <p>
              Services are ranked by 5xx count. The model fits two groups to
              nonempty P95 windows. Orange bars exceed the dotted midpoint when
              centers differ by at least 100 ms and 2×. Times show the first
              request per window. This is a lead for investigation, not a
              confirmed cause.
            </p>
          </details>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(
              { source, service: r.service, points: r.points, owner, severity },
              true,
              null,
              "triage",
            );
          }}
        >
          <div className="between">
            <label>
              Lead
              <input
                required
                value={owner}
                maxLength={50}
                onChange={(e) => setOwner(e.target.value)}
              />
            </label>
            <label>
              Severity
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
              >
                {["SEV1", "SEV2", "SEV3"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          <button
            className="primary"
            disabled={busy || running || !owner.trim()}
          >
            {source === "Practice" ? "Save practice review" : "Create review"}
            <ArrowUpRight />
          </button>
          <small>
            {r.points.length} timeline entries · 1 follow-up
            {first ? " · 1 hypothesis" : ""}
          </small>
        </form>
      </section>
      {rows.length > 0 && (
        <section className="recent panel">
          <div className="between">
            <h2>Recent investigations</h2>
            <span className="spacer" />
            <button onClick={() => go("incidents")}>
              See all <ChevronRight />
            </button>
          </div>
          {rows.slice(0, 4).map((row) => (
            <button key={row._id} onClick={() => load(row._id)}>
              <span className={"sev " + row.severity}>{row.severity}</span>
              <strong>
                {row.source === "Practice" ? "[Practice] " : ""}
                {row.title}
              </strong>
              <span className="spacer" />
              <small>
                {row.owner} · {date(row.updated)}
              </small>
              <span>{row.status}</span>
              <ChevronRight />
            </button>
          ))}
        </section>
      )}
      <dialog
        ref={dialog}
        aria-label="Import HTTP logs"
        onClose={() => {
          setError("");
          setInput("");
        }}
      >
        <h2>Import HTTP logs</h2>
        <p>
          Paste CSV, JSON Lines or Cloud Run HTTP request entries (one JSON
          object per line). Use UTC and service aliases. Remove tokens and
          personal data first. Up to 10,000 rows, 2 MB.
        </p>
        <code>
          timestamp,service,status,latency_ms
          <br />
          2026-09-14T09:00:00Z,orders,504,1320
        </code>
        <input
          type="file"
          aria-label="Choose log file"
          accept=".csv,.jsonl,.ndjson,.txt"
          onChange={async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            setInput("");
            setError("");
            try {
              if (f.size > 2000000) throw Error("Limit the file to 2 MB.");
              setInput(await f.text());
            } catch (err) {
              setError(err.message);
            }
            e.target.value = "";
          }}
        />
        <textarea
          aria-label="HTTP log data"
          placeholder="Paste request rows here"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError("");
          }}
        />
        {error && <p role="alert">{error}</p>}
        <div className="between">
          <button
            onClick={() => {
              setInput(exampleLogs());
              setError("");
            }}
          >
            Load example CSV
          </button>
          <span className="spacer" />
          <button onClick={() => dialog.current.close()}>Cancel</button>
          <button className="primary" onClick={ingest}>
            Analyze logs
          </button>
        </div>
      </dialog>
    </section>
  );
}
