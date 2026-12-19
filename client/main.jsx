import Session from "./Session";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Boxes,
  SquareCheckBig,
  Plus,
  ChevronRight,
  Download,
  RefreshCw,
  Server,
  CalendarDays,
  UserRound,
  GitBranch,
  TriangleAlert,
  Eye,
  ShieldCheck,
  Link2,
  ArrowUpRight,
  History,
  Clock3,
  Check,
  Search,
  Layers3,
} from "lucide-react";
import { api, code, date, clock, report } from "./lib";
import Forms from "./Forms";
import { Chart } from "./Chart";
import "./style.css";
import Triage from "./Triage";
const symbols = {
  Deploy: GitBranch,
  Alert: TriangleAlert,
  Observation: Eye,
  Mitigation: ShieldCheck,
};
function App({ user, logout }) {
  const [rows, setRows] = useState([]),
    [x, setX] = useState(null),
    [page, setPage] = useState("review"),
    [mode, setMode] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [focus, setFocus] = useState(null),
    [tab, setTab] = useState("Timeline"),
    [filter, setFilter] = useState("All events"),
    [q, setQ] = useState("");
  const pending = useRef(false);
  async function run(fn) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  function show(next) {
    setX(next);
    setFocus(null);
    setFilter("All events");
    setTab("Timeline");
    setPage("review");
  }
  function load(id) {
    run(async () => {
      const list = await api();
      setRows(list);
      if (id || (user.demo && list.length)) show(await api(id || list[0]._id));
      else setPage("triage");
    });
  }
  useEffect(() => {
    load();
  }, []);
  function save(c, create = false, target = x, endpoint = "") {
    run(async () => {
      const result = create
        ? await api(endpoint, "POST", c)
        : await api(target._id, "PATCH", {
            version: target.version,
            change: c,
          });
      setRows((old) =>
        [result, ...old.filter((row) => row._id !== result._id)].slice(0, 100),
      );
      if (create) {
        setQ("");
        show(result);
      } else if (result._id === x?._id) {
        setX(result);
        if (c.type === "event") {
          setTab("Timeline");
          setFilter("All events");
        }
      }
      setMode(null);
    });
  }
  function open(type, item) {
    setMode({ type, item });
    setError("");
  }
  function go(p) {
    setPage(p);
    setQ("");
    setError("");
  }
  const tasks = rows
    .flatMap((r) => r.tasks.map((t) => ({ ...t, parent: r })))
    .sort(
      (a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due),
    );
  const match = (s) => s.toLowerCase().includes(q.toLowerCase());
  const found =
    page === "actions"
      ? tasks.filter((t) => match(t.label + " " + t.owner))
      : rows.filter((r) =>
          match(r.title + " " + r.service + " " + r.owner + " " + code(r)),
        );
  const action = (t, parent) => (
    <div className={"task " + (t.done ? "done" : "")} key={t.id}>
      <button
        className="box"
        aria-label={(t.done ? "Reopen " : "Complete ") + t.label}
        disabled={busy}
        onClick={() => save({ type: "toggle", id: t.id }, false, parent)}
      >
        {t.done && <Check size={13} />}
      </button>
      <div>
        <strong>{t.label}</strong>
        <small>
          {parent.source === "Practice" ? "Practice · " : ""}
          {t.owner} &nbsp; · &nbsp; {date(t.due)}
        </small>
      </div>
      {page === "actions" && (
        <button onClick={() => load(parent._id)}>
          {code(parent)} <ArrowUpRight />
        </button>
      )}
    </div>
  );
  const peak = x?.events
    .filter((e) => e.latency != null)
    .sort((a, b) => b.latency - a.latency)[0];
  const items = x?.events.filter(
    (e) => filter === "All events" || e.kind === filter,
  );
  return (
    <>
      <header>
        <nav>
          <button className="brand" onClick={() => go("triage")}>
            <i>
              <Activity />
            </i>
            Aftertrace
          </button>
          <button
            className={"nav " + (page === "triage" ? "on" : "")}
            onClick={() => go("triage")}
          >
            <Activity />
            Triage
          </button>
          <button
            className={
              "nav " + (page === "review" || page === "incidents" ? "on" : "")
            }
            onClick={() => go("incidents")}
          >
            <Layers3 />
            Incidents
          </button>
          <button
            className={"nav " + (page === "actions" ? "on" : "")}
            onClick={() => go("actions")}
          >
            <SquareCheckBig />
            Actions
          </button>
          <span className="spacer" />
          <span className="workspace">
            <Boxes /> {user.demo ? "Sample workspace" : user.username}
          </span>
          {!user.demo && <button onClick={logout}>Sign out</button>}
        </nav>
      </header>
      <main>
        {error && !mode && (
          <section role="alert">
            {error} <button onClick={() => load(x?._id)}>Refresh</button>
          </section>
        )}
        <div hidden={page !== "triage"}>
          <Triage
            active={page === "triage"}
            user={user}
            save={save}
            busy={busy}
            rows={rows}
            load={load}
            go={go}
            tasks={tasks}
            open={open}
          />
        </div>
        {page === "triage" ? null : page !== "review" ? (
          <>
            <div className="between title">
              <h1>{page === "actions" ? "Action items" : "Incidents"}</h1>
              <button className="primary" onClick={() => open("new")}>
                <Plus />
                New incident
              </button>
            </div>
            <div className="panel">
              <div className="search">
                <Search />
                <input
                  aria-label="Search"
                  placeholder="Search title or owner"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              {found.map((r) =>
                page === "actions" ? (
                  action(r, r.parent)
                ) : (
                  <button
                    className="row"
                    key={r._id}
                    onClick={() => load(r._id)}
                  >
                    <span className="mono">{code(r)}</span>
                    <strong>
                      {r.source === "Practice" ? "[Practice] " : ""}
                      {r.title}
                    </strong>
                    <span className="spacer" />
                    {r.status}
                    <ChevronRight />
                  </button>
                ),
              )}
              {!found.length && (
                <p className="empty">
                  {!rows.length
                    ? "Create your first incident to start tracking evidence."
                    : "No matching records."}
                </p>
              )}
            </div>
          </>
        ) : !x ? (
          <p>{busy ? "Loading review…" : "Open Incidents to start."}</p>
        ) : (
          <>
            <div className="between crumb">
              <button onClick={() => go("incidents")}>Incidents</button>
              <ChevronRight />
              <span className="mono">{code(x)}</span>
              {x.source && (
                <span className="tag">
                  {x.source === "Practice" ? "Synthetic practice" : x.source}
                </span>
              )}
              {x.sample && <span className="sample">Sample data</span>}
              <span className="spacer" />
              <button
                aria-label="Refresh"
                disabled={busy}
                onClick={() => load(x._id)}
              >
                <RefreshCw />
              </button>
              <button className="outline" onClick={() => report(x)}>
                <Download />
                Export review
              </button>
              <button className="primary" onClick={() => open("new")}>
                <Plus />
                New incident
              </button>
            </div>
            <div className="heading">
              <h1>{x.title}</h1>
              <span className={"sev " + x.severity}>{x.severity}</span>
              <select
                aria-label="Incident status"
                className={"status " + x.status}
                value={x.status}
                disabled={busy}
                onChange={(e) =>
                  save({ type: "status", status: e.target.value })
                }
              >
                {["Investigating", "Monitoring", "Resolved"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="meta">
              <span>
                <Server />
                {x.service}
              </span>
              <span>
                <UserRound />
                {x.owner}
              </span>
              <span>
                <CalendarDays />
                {date(x.started)} · {clock(x.started)} UTC
              </span>
            </div>
            <div className="columns">
              <div>
                <section className="panel chart">
                  <div className="between">
                    <h2>Response latency</h2>
                    <span className="tag">P95 &nbsp; / &nbsp; ms</span>
                    <span className="spacer" />
                    <span className="legend">{x.service}</span>
                  </div>
                  {peak && (
                    <div className="peak">
                      {peak.latency.toLocaleString("en-US")} <span>ms</span>
                      <small>Peak at {clock(peak.at)} UTC</small>
                    </div>
                  )}
                  <Chart
                    events={x.events}
                    focus={focus}
                    setFocus={(id) => {
                      setFocus(id);
                      setFilter("All events");
                      setTab("Timeline");
                    }}
                  />
                </section>
                <section className="panel">
                  <div className="between bar">
                    <button
                      className={tab === "Timeline" ? "tab current" : "tab"}
                      onClick={() => setTab("Timeline")}
                    >
                      Timeline <em>{x.events.length}</em>
                    </button>
                    <button
                      className={tab === "History" ? "tab current" : "tab"}
                      onClick={() => setTab("History")}
                    >
                      <History />
                      History
                    </button>
                    <span className="spacer" />
                    {tab === "Timeline" && (
                      <>
                        <select
                          className="filter"
                          aria-label="Filter events"
                          value={filter}
                          onChange={(e) => setFilter(e.target.value)}
                        >
                          {["All events", ...Object.keys(symbols)].map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                        <button
                          className="outline"
                          onClick={() => open("event")}
                        >
                          <Plus />
                          Add event
                        </button>
                      </>
                    )}
                  </div>
                  {tab === "Timeline" ? (
                    items.length ? (
                      items.map((e) => {
                        const Icon = symbols[e.kind];
                        return (
                          <button
                            key={e.id}
                            className={
                              "event " + (focus === e.id ? "selected" : "")
                            }
                            onClick={() =>
                              setFocus(focus === e.id ? null : e.id)
                            }
                          >
                            <time title={date(e.at)}>
                              {date(e.at) !== date(x.started) &&
                                date(e.at) + " "}
                              {clock(e.at)}
                            </time>
                            <i className={e.kind}>
                              <Icon />
                            </i>
                            <div>
                              <strong>{e.detail}</strong>
                              <small>
                                {e.kind}
                                {e.latency != null
                                  ? "  ·  " + e.latency + " ms"
                                  : ""}
                              </small>
                            </div>
                          </button>
                        );
                      })
                    ) : (
                      <p className="empty">No events here yet.</p>
                    )
                  ) : x.history.length ? (
                    x.history.map((h, i) => (
                      <div className="history" key={i}>
                        <Clock3 />
                        {date(h.at)} {clock(h.at)} · {h.note}
                      </div>
                    ))
                  ) : (
                    <p className="empty">No changes yet.</p>
                  )}
                </section>
              </div>
              <div>
                <section className="panel">
                  <div className="between bar">
                    <h2>Contributing factors</h2>
                    <em>{x.factors.length}</em>
                    <span className="spacer" />
                    <button
                      disabled={!x.events.length}
                      className="outline"
                      onClick={() => open("factor")}
                    >
                      <Plus />
                      Link factor
                    </button>
                  </div>
                  {x.factors.map((f) => (
                    <button
                      className={
                        "factor " +
                        (f.evidence.includes(focus) ? "selected" : "")
                      }
                      key={f.id}
                      onClick={() => open("verdict", f)}
                    >
                      <div className="between">
                        <strong>{f.label}</strong>
                        <ArrowUpRight />
                      </div>
                      <div className="inline">
                        <span className={"badge " + f.result}>{f.result}</span>
                        <Link2 />
                        {f.evidence.length} linked{" "}
                        {f.evidence.length === 1 ? "event" : "events"}
                      </div>
                    </button>
                  ))}
                  {!x.factors.length && (
                    <p className="empty">
                      Add an event, then link evidence to a possible cause.
                    </p>
                  )}
                </section>
                <section className="panel">
                  <div className="between bar">
                    <h2>Action items</h2>
                    <em>
                      {x.tasks.filter((t) => t.done).length}/{x.tasks.length}
                    </em>
                    <span className="spacer" />
                    <button className="outline" onClick={() => open("task")}>
                      <Plus />
                      Add action
                    </button>
                  </div>
                  {x.tasks.map((t) => action(t, x))}
                  {!x.tasks.length && (
                    <p className="empty">
                      Assign a follow-up with an owner and due date.
                    </p>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
      {mode && (
        <Forms
          mode={mode}
          x={x}
          busy={busy}
          error={error}
          submit={save}
          close={() => {
            setMode(null);
            setError("");
          }}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <Session>{(user, logout) => <App user={user} logout={logout} />}</Session>,
);
