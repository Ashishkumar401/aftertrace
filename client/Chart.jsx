import React, { useState } from "react";
import { clock } from "./lib";
export function Chart({ events, focus, setFocus }) {
  const data = events.filter((e) => e.latency != null);
  const [hover, setHover] = useState(null);
  if (!data.length)
    return (
      <p className="empty">
        Add evidence with a latency reading to plot response time.
      </p>
    );
  const first = Date.parse(data[0].at),
    span = Date.parse(data.at(-1).at) - first;
  const max = Math.max(...data.map((e) => e.latency), 1);
  const step = Math.max(
    1,
    Math.ceil(max / 4 / Math.pow(10, Math.floor(Math.log10(max / 4)))) *
      Math.pow(10, Math.floor(Math.log10(max / 4))),
  );
  const pts = data.map((e) => ({
    ...e,
    x: span ? (100 * (Date.parse(e.at) - first)) / span : 50,
    y: 100 - (100 * e.latency) / (4 * step),
  }));
  const path = pts.map((e, i) => (i ? "L" : "M") + e.x + " " + e.y).join(" ");
  const selected = pts.find((p) => p.id === (hover || focus));
  return (
    <div className="plot" onMouseLeave={() => setHover(null)}>
      {[0, 1, 2, 3, 4].map((i) => (
        <div className="grid" key={i} style={{ bottom: i * 25 + "%" }}>
          <span>{Number((i * step).toFixed(3))}</span>
        </div>
      ))}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        width="100%"
        height="100%"
      >
        <defs>
          <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#f96631" stopOpacity=".32" />
            <stop offset="1" stopColor="#ff9554" stopOpacity=".02" />
          </linearGradient>
        </defs>
        <path
          d={path + " L " + pts.at(-1).x + " 100 L " + pts[0].x + " 100 Z"}
          fill="url(#shade)"
        />
        <path
          d={path}
          vectorEffect="non-scaling-stroke"
          stroke="#f26027"
          fill="none"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
      {pts.map((e, i) => (
        <React.Fragment key={e.id}>
          <button
            className={"dot " + (e.id === selected?.id ? "active" : "")}
            style={{ left: e.x + "%", top: e.y + "%" }}
            onMouseEnter={() => setHover(e.id)}
            onFocus={() => setHover(e.id)}
            onBlur={() => setHover(null)}
            onClick={() => setFocus(e.id)}
            aria-label={clock(e.at) + " " + e.latency + " ms"}
          />
          {(i === 0 ||
            i === pts.length - 1 ||
            (i % Math.ceil(pts.length / 8) === 0 && e.x < 92)) && (
            <span className="tick" style={{ left: e.x + "%" }}>
              {clock(e.at)}
            </span>
          )}
        </React.Fragment>
      ))}
      {selected && (
        <aside
          style={{
            left: Math.max(15, Math.min(selected.x, 85)) + "%",
            top: selected.y + "%",
          }}
        >
          {clock(selected.at)} · {selected.latency.toLocaleString("en-US")} ms
        </aside>
      )}
    </div>
  );
}
