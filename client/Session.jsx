import React, { useState, useEffect } from "react";
import { Activity, LockKeyhole } from "lucide-react";
async function session(path, data) {
  const response = await fetch("/api/" + path, {
    method: data ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
export default function Session({ children }) {
  const [user, setUser] = useState(null),
    [busy, setBusy] = useState(true),
    [signup, setSignup] = useState(false),
    [error, setError] = useState("");
  async function run(path, data) {
    setBusy(true);
    setError("");
    try {
      const result = await session(path, data);
      setUser(result.username ? result : null);
      if (path === "logout") setSignup(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    run("session");
    const expire = () => {
      setUser(null);
      setError("Session expired. Please sign in.");
    };
    window.addEventListener("sessionexpired", expire);
    return () => window.removeEventListener("sessionexpired", expire);
  }, []);
  if (user)
    return (
      <>
        {error && <p role="alert">{error}</p>}
        {children(user, () => run("logout", {}))}
      </>
    );
  return (
    <main className="gate">
      <section className="intro">
        <div className="brand">
          <i>
            <Activity />
          </i>{" "}
          Aftertrace
        </div>
        <h1>
          What happened
          <br />
          before the <span>spike?</span>
        </h1>
        <p>
          Import HTTP logs, spot latency shifts and turn a spike into a review
          with evidence, owners and follow-up actions.
        </p>
        <svg viewBox="0 0 480 110" aria-hidden="true">
          <path
            d="M0 90 L80 87 L144 74 L200 35 L253 12 L318 49 L385 81 L480 89"
            fill="none"
            stroke="#ff7741"
            strokeWidth="3"
          />
          <circle
            cx="253"
            cy="12"
            r="7"
            fill="#ff7741"
            stroke="#fff"
            strokeWidth="3"
          />
        </svg>
      </section>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            signup ? "register" : "login",
            Object.fromEntries(new FormData(e.currentTarget)),
          );
        }}
      >
        <LockKeyhole />
        <h2>{signup ? "Create your workspace" : "Sign in to Aftertrace"}</h2>
        <label>
          Username
          <input
            required
            autoComplete="username"
            name="username"
            minLength={3}
            maxLength={32}
            placeholder="e.g. ashish_k"
          />
        </label>
        <label>
          Password
          <input
            required
            type="password"
            name="password"
            minLength={12}
            maxLength={128}
            autoComplete={signup ? "new-password" : "current-password"}
            placeholder="At least 12 characters"
          />
        </label>
        {error && <div role="alert">{error}</div>}
        <button disabled={busy} className="primary">
          {busy ? "Connecting…" : signup ? "Create account" : "Sign in"}
        </button>
        <button
          type="button"
          onClick={() => {
            setError("");
            setSignup(!signup);
          }}
        >
          {signup
            ? "Already registered? Sign in"
            : "New here? Create an account"}
        </button>
      </form>
    </main>
  );
}
