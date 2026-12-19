# INC-2048 · Checkout latency spike
checkout-api · SEV2 · Monitoring · Ashish Kumar
Started 2026-09-14T09:10:00.000Z
Synthetic training incident
## Timeline
1. 2026-09-14T09:00:00.000Z — Deploy — Released checkout-api v2.14.0 (142 ms)
2. 2026-09-14T09:05:00.000Z — Observation — Traffic doubled during the flash sale (214 ms)
3. 2026-09-14T09:10:00.000Z — Alert — P95 latency breached the 500 ms threshold (680 ms)
4. 2026-09-14T09:15:00.000Z — Alert — Database connections reached 98% capacity (1260 ms)
5. 2026-09-14T09:20:00.000Z — Observation — Payment retries hit 3.8× baseline (1840 ms)
6. 2026-09-14T09:25:00.000Z — Mitigation — Capped retries and enabled backoff (1120 ms)
7. 2026-09-14T09:30:00.000Z — Mitigation — Raised the connection pool limit (360 ms)
8. 2026-09-14T09:35:00.000Z — Observation — Checkout latency returned to baseline (155 ms)

## Contributing factors
- [Confirmed] Connection pool saturation — evidence #4, #7, #8 — Pool usage fell from 98% to 62% after resizing. Queue time returned to normal.
- [Confirmed] Retry amplification — evidence #5, #6 — Request logs showed repeated attempts for the same payment. Retry volume dropped after backoff.
- [Ruled out] Release regression — evidence #1, #3 — Latency recovered without reverting the release. No regression in the replay.

## Actions
- [x] Add a retry budget · Ashish Kumar · 2026-09-21
- [x] Load test the checkout pool · Mira Rao · 2026-09-21
- [ ] Set a pool saturation alert · Dev Shah · 2026-09-21

## History
- 2026-12-19T09:24:34.348Z · Completed: Load test the checkout pool
- 2026-12-19T09:24:34.278Z · Ruled out: Release regression — Latency recovered without reverting the release. No regression in the replay.
- 2026-09-14T09:40:00.000Z · Status changed to Monitoring
- 2026-09-14T09:39:00.000Z · Assigned to Dev Shah: Set a pool saturation alert
- 2026-09-14T09:39:00.000Z · Assigned to Mira Rao: Load test the checkout pool
- 2026-09-14T09:39:00.000Z · Completed: Add a retry budget
- 2026-09-14T09:39:00.000Z · Assigned to Ashish Kumar: Add a retry budget
- 2026-09-14T09:39:00.000Z · Proposed: Release regression
- 2026-09-14T09:39:00.000Z · Confirmed: Retry amplification — Request logs showed repeated attempts for the same payment. Retry volume dropped after backoff.
- 2026-09-14T09:39:00.000Z · Proposed: Retry amplification
- 2026-09-14T09:39:00.000Z · Confirmed: Connection pool saturation — Pool usage fell from 98% to 62% after resizing. Queue time returned to normal.
- 2026-09-14T09:39:00.000Z · Proposed: Connection pool saturation
- 2026-09-14T09:35:00.000Z · Observation added: Checkout latency returned to baseline
- 2026-09-14T09:30:00.000Z · Mitigation added: Raised the connection pool limit
- 2026-09-14T09:25:00.000Z · Mitigation added: Capped retries and enabled backoff
- 2026-09-14T09:20:00.000Z · Observation added: Payment retries hit 3.8× baseline
- 2026-09-14T09:15:00.000Z · Alert added: Database connections reached 98% capacity
- 2026-09-14T09:10:00.000Z · Alert added: P95 latency breached the 500 ms threshold
- 2026-09-14T09:10:00.000Z · Observation added: Traffic doubled during the flash sale
- 2026-09-14T09:10:00.000Z · Deploy added: Released checkout-api v2.14.0