# Verification notes

The development run used Linux, Node 24, MongoDB 7.0.24 and headless Chromium. The browser script also accepts CHROMIUM_PATH for local installations. The Windows launcher remains untested. See GitHub Actions for the latest remote run.

| Check | Observed result |
|---|---|
| Vite production build | Completed |
| Node test runner and Supertest | 15 passed, 0 failed |
| Repeated evidence | Stored one reference for a duplicate pair. Rejected a mixed list containing an event from another incident with HTTP 422. |
| Chart timestamps | Reproduced overlapping labels with equal times. Verified spacing at 390 and 1440 px and retained all eight data buttons. |
| Concurrent PATCH using the same version | One 200, one 409, a single event and history entry persisted |
| Mobile width | No horizontal overflow at 390 px in the sample view |
| Browser workflow | Saved a verdict, checked a task, exported Markdown, created a review and verified saved state after reload |
| Resolution gate | Blocked resolution without mitigation. Allowed it after mitigation |
| Dependency audit | npm reported zero known vulnerabilities at the time of the check |

### Triage regression checks

- The sample separates HTTP failures from slow windows. Checkout has seven windows with 5xx responses, six in the high latency cluster. Payments has errors without a distinct latency split.
- Verified the live-check workflow against the local server. Fixed a numeric timestamp passed to a string formatter after the sixth ping.
- Rejected malformed imports, dropped request URLs, converted seconds to ms and checked inconsistent aggregates on the server.
- Imported a two-row basket service log in Chromium, opened the generated hypothesis and verified it after a process and database restart. The 390 px view had no document overflow.

### Debugging log

The chart originally wrapped tick digits on narrow labels. The cause was inherited overflow wrapping. Tick labels now stay on one line. Desktop and phone screenshots were inspected after rebuilding.

MongoDB startup initially failed in a restricted Linux runtime while initializing a Unix socket. The temporary test server uses TCP on loopback and disables Unix sockets on non-Windows systems. Tests were repeated using the automatic binary download.

An initial dependency audit reported findings in the MongoDB driver and development test launcher. Updated both, regenerated the lockfile and reran the audit and integration suite.

### Manual checks for a reviewer

Open the same review in two tabs. Change an action in one tab. Attempt to change a different action in the older tab. Expect a conflict and a refresh option. Check that the first change survives.

To confirm persistence, use persistent mode, create a review, stop the server and restart it with the same database. To inspect data use the incidents collection. A demo process intentionally starts with fresh data on each launch.

The account test verified anonymous rejection, two-account isolation, logout, incorrect passwords and re-login. A browser test created an account and evidence, stopped both the API and database, restarted both with the same data path, signed in and verified the saved record and search results. The test exposed a logout form state bug, fixed by resetting the registration view.

Remaining checks include the actual public host, Windows first launch, very dense chart labels, real network interruptions and load at production scale.
