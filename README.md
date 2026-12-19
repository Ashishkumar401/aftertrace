# Aftertrace

Aftertrace turns HTTP request logs into incident reviews. Rank services by failure count, detect latency changes locally, connect a hypothesis to evidence and assign the follow-up. Built with MongoDB, Express, React and Node.js.

[Open the live app](https://aftertrace-z8in.onrender.com/) · [Database health](https://aftertrace-z8in.onrender.com/healthz) · [Watch the 28-second walkthrough](docs/Aftertrace-Demo.mp4) · [Read an exported review](docs/sample-review.md) · [Mobile screenshot](docs/mobile.png) · [Test guide](docs/verification.md)

![Signal triage with a synthetic checkout outage](docs/triage.png)

![Checkout incident with timeline, P95 latency, contributing factors and assigned actions](docs/review.png)

## Try the hosted app

Choose **New here? Create an account**. Use a unique username (3–32 letters, digits, underscores or hyphens) and a new password (12–128 characters). The **Triage** page separates workspace counts from the selected traffic source.

1. **Practice** starts with 1,440 synthetic HTTP requests across three services. Checkout accounts for 49 of 63 failures. Select payments to compare the two. Inspect a bar to see P95, sample count and errors. Nothing is saved until you choose **Save practice review**.
2. **Run live check** sends six authenticated requests to this deployment. Each pings MongoDB. Compare browser round-trip P95 with database ping P95. This is an on-demand connectivity check, not ongoing monitoring. Six rapid calls usually occupy a single window, so the model abstains.
3. **Import logs** accepts simple unquoted CSV or JSON Lines. Use [this synthetic CSV](docs/requests.csv) to try the file picker. For real logs, remove secrets and personal data first. Give services anonymous aliases. The browser parses the file locally and sends only a selected service summary, lead, severity and source when saving.
4. **Create review** saves up to 24 timeline observations, one follow-up due tomorrow and, for flagged windows, a possible contributor linked to up to 15 events. Inspect the evidence before confirming or ruling it out. Reopen the review from **Incidents** and export Markdown.

#### Input contract and model

```csv
timestamp,service,status,latency_ms
2026-09-14T09:00:00Z,orders,200,182
2026-09-14T09:01:00Z,orders,504,1305
```

Use past UTC timestamps ending in Z. JSON Lines accepts these four fields or Cloud Run request entries with timestamp, resource.labels.service_name, httpRequest.status and httpRequest.latency in seconds (e.g. "0.482s"). Limit each import to 2 MB, 10,000 requests and 100 services. Rows are counted individually. Do not upload duplicate batches.

For each service, [signals.js](client/signals.js) groups requests into up to 24 equal-duration windows starting at the first observation. Each nonempty window contributes a nearest-rank P95. One-dimensional K-means learns two centers from those P95 values, initialized at the extremes. With fewer than six windows, or centers separated by less than 100 ms or a factor of two, the model reports no split. Clusters reflect the supplied sample and can miss sustained slowdowns. A single outlier can drive a split. HTTP 5xx counts, service ranking and suggested checks are deterministic. No paid model or external AI key is needed.

The workflow addresses the alert triage problem in [Frigga's incident guide](https://www.frigga.cloud/docs/use-cases/incident-to-fix). No access to Frigga infrastructure is assumed. [Mobile triage view](docs/triage-mobile.png).

The free Render service can take a little time to wake up. The health endpoint checks connectivity to MongoDB Atlas. It contains no account or incident data.

## The problem

A checkout release ships at 09:00 UTC. Traffic doubles at 09:05. Response time peaks at 1,840 ms. The release is an easy suspect, but the connection pool and retries also changed. What should the next on-call engineer investigate?

This fictional incident illustrates a problem discussed in Frigga Cloud Labs’ [engineering article on multiple contributing causes](https://blogs.frigga.cloud/2026/09/your-incident-probably-did-not-have.html). [Shankh](https://www.frigga.cloud/docs/shankh) covers operational alert response. Aftertrace focuses on the review a team can perform after mitigation. It is an independent project with synthetic records and no Frigga integration.

## Run with persistent data

Use Node.js 24 LTS. On Windows extract the ZIP and double-click **Start-Windows.cmd**. From a terminal in the project root run:

```sh
npm ci
npm run local
```

Open http://127.0.0.1:4100, create an account and choose New incident. The local launcher downloads MongoDB on first use and keeps data under ~/.aftertrace/data. Use Ctrl+C to stop it before restarting. Use only on a trusted computer. The database listens on loopback without database authentication in local mode.

The hosted entry point uses a separate MongoDB connection. [Deployment and verification](docs/deploy.md).

![Private workspace login](docs/login.png)

## Optional sample walkthrough

Use Node.js 24 LTS and npm. Extract the project, open a terminal beside package.json and run:

```sh
npm ci
npm run demo
```

If PowerShell blocks npm.ps1, use npm.cmd in place of npm. Open [127.0.0.1:4100](http://127.0.0.1:4100). Stop with Ctrl+C.

Demo mode starts a real, temporary MongoDB 7.0.24 process on loopback. First launch requires internet for the platform binary. Later runs reuse the cached binary. If downloads are restricted, point MONGOMS_SYSTEM_BINARY at an installed compatible mongod executable. Demo edits disappear when the process exits.

## Try a review

1. Click the 09:20 chart point. Check which factor refers to that observation. The chart connects recorded P95 readings and does not infer missing measurements.
2. Open **Release regression**. Compare the deploy and alert with recovery after mitigation. Record a decision and rationale. Timing alone is insufficient to prove causality.
3. Complete the load test action, open History, then export Markdown. The Actions view groups the latest incidents’ tasks into a searchable queue.
4. Create an incident, add observations and link them to another factor. An incident can move to Resolved only after a mitigation at or after its start. Follow-up tasks can remain open.

![Recording a decision against specific evidence](docs/factor.png)

## Persistent mode

Start a local MongoDB instance or supply a dedicated MongoDB database URI. Copy .env.example to .env next to package.json. Keep credentials out of the repository. Each new account starts with an empty workspace. Only npm run demo creates sample records.

```sh
npm ci
npm run build
npm start
```

The same Express process serves the production React build and JSON API. PORT defaults to 4100. In persistent mode, stop and restart with the same URI to recover saved reviews.

## Architecture and decisions

- **React 19 and Vite** render a responsive review, a time-scaled SVG chart, incident search, forms and action queue. The server response replaces local state after a successful mutation. All times are UTC.
- **Node.js and Express 5** handle HTTP. Zod validates strict payloads. The domain layer owns ordering, evidence integrity, status rules and the history log.
- **MongoDB** stores one bounded document per review. Keeping related changes together allows a single conditional write to save data and history atomically. An updated-time index supports the list.
- Each PATCH carries the last version read. The database write filters on both ID and version. If two saves race, one succeeds and the other returns 409. Refresh before reapplying edits. This prevents silent overwrites without a multi-document transaction.
- React renders text without injecting HTML. The demo has no external telemetry, paid AI calls or cloud credentials.

| Method | Path | Behavior |
|---|---|---|
| GET | /api/incidents/probe | Timed database ping, limited to 60 requests per minute per IP |
| POST | /api/incidents/triage | Validate and save a traffic summary as one review |
| GET | /api/incidents | Up to 100 summaries, newest edits first |
| POST | /api/incidents | Create from title, severity, service, owner and ISO start time |
| GET | /api/incidents/:id | Full evidence, tasks, decisions and history |
| PATCH | /api/incidents/:id | Apply a versioned event, factor, verdict, task, toggle or status change |

Example PATCH for a newly created review:

```json
{"version":0,"change":{"type":"event","kind":"Observation","at":"2026-09-14T09:20:00.000Z","detail":"Retries peaked","latency":1840}}
```

Errors use a JSON error string. Malformed inputs return 400, missing records 404, stale edits or duplicate events 409 and domain rule failures 422.

## Tests and debugging

```sh
npm run check
npx playwright install chromium
npm run browser
npm run persistence
npm audit
```

Fifteen automated checks cover log analysis, API behavior and an isolated MongoDB process. The browser script starts a separate database and ephemeral HTTP server, so tests do not modify the configured project database. CI configuration is included in .github/workflows/checks.yml. See [verification](docs/verification.md) for results and limitations.

## AI development experience

OpenAI Codex assisted with research, design, implementation, tests, debugging and documentation. Automated checks covered writes, concurrent edits and a Chromium walkthrough. These are distinct from the candidate's independent validation.

### Code0 in VS Code

Codex operated Code0 through OpenRouter in one review session using public excerpts. The suggestions were checked separately against the running code. [Review notes and reproduction steps](docs/code0-review.md) explain the decisions.

| Development activity | Code0 contribution | Verification and outcome |
|---|---|---|
| Latency classification | Suggested testing the minimum window count and cluster separation | Corrected a numerical example and tested each condition separately. At 100 and 200 ms the model accepted six windows with a 150 ms cutoff. |
| Cloud Run parsing | Suggested malformed and fractional duration cases | Rejected an incorrect prediction, reproduced array coercion and fixed it with a string check. Valid durations retain millisecond precision. |
| Session logout | Suggested probing before logout and after a fresh login | Extended the test to reuse the original cookie. It stayed invalid after a new login. |

All 18 tests passed, including the three new regression tests.

## Boundaries

Each account has a separate workspace. Passwords use salted scrypt. A random HTTP-only cookie references a server session with a 12-hour expiry. Account operations are rate limited. Task owners are text labels. Team sharing, identity verification and password recovery are out of scope. Keep a backup of persistent data. Use non-sensitive evaluation data only. Imports and probes are on demand. There is no continuous cloud feed, automatic root-cause confirmation or notification delivery. Traffic summaries are user-supplied and cannot be independently authenticated. Dashboard counts use the latest 100 reviews and exclude marked practice data. The review limit is 500 changes, and the queue shows only the latest 100 reviews. A production version would paginate, support record corrections and separate long histories. Other clients' changes require refresh.
