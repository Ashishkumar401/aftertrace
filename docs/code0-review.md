# Code0 review guide for Aftertrace

These three prompts cover log ingestion, latency analysis and API access. The results below come from a separate Codex-assisted check of [the implementation](https://github.com/Ashishkumar401/aftertrace/tree/2dbe6d51799854ae2c97691e3c64c84f65e99303). They establish a baseline. No Code0 session is documented yet.

Use [CodeZero](https://marketplace.visualstudio.com/items?itemName=frigga.code0) in VS Code with only the public Aftertrace source and synthetic inputs. Keep credentials, environment files and customer logs out of the conversation. Run each prompt separately. Review any proposed changes before applying them.

## 1. Can a request URL reach the incident record?

> Trace a Cloud Run JSON line from parseLogs in client/signals.js through client/Triage.jsx to the server. Which fields survive each step? Suggest a test that would catch a private URL or header in the outgoing request. Explain what the existing test misses.

**Check independently** — Run the following from the repository root after `npm ci`.

```sh
node --test --test-name-pattern="Cloud Run|log parser" test/api.test.js
```

Both parser tests passed. The Cloud Run fixture converts 1.245 seconds to 1,245 ms and returns only at, service, status and ms. To check the next step, import a synthetic log with a distinctive URL, save an incident and inspect the triage request in DevTools. Search for the URL marker. The parser test alone does not check the outgoing body.

## 2. When should the latency model stay silent?

> Review clusters and analyze in client/signals.js. Predict the result for five versus six one-minute windows. Propose a regression test that isolates the minimum gap from the minimum ratio. Explain a case where a slow group could be misleading.

**Check independently** — Start `node` in the project root and paste this snippet.

```js
const { analyze } = await import('./client/signals.js')
function inspectWindows(values) {
  const rows = values.map((ms, i) => ({
    ms, at: 1600000000000 + i * 60000, service: 'test', status: 200
  }))
  const [result] = analyze(rows)
  console.log(result.model, result.slow)
}
inspectWindows([100, 100, 100, 200, 200])
inspectWindows([100, 100, 100, 200, 200, 200])
inspectWindows([100, 100, 100, 199, 199, 199])
```

The first and third cases returned no model and zero slow windows. The second returned a 150 ms cutoff and three slow windows. Try 50/149 and 150/250 as additional pairs to exercise each rule separately.

## 3. Does authentication run before validation?

> Trace GET /api/incidents/probe and POST /api/incidents/triage in server/app.js. Explain why the same invalid body can produce different responses in different sessions. Suggest a test covering a signed-out user who retries a saved request.

**Check independently** — Run both relevant tests.

```sh
node --test --test-name-pattern="probe and triage|triage ranks" test/api.test.js
```

Both passed. Outside demo mode anonymous requests returned 401 on both routes. In the demo fixture a valid triage request returned 201, empty points returned 400 and impossible error counts returned 422. Inspect the suggested logout test to ensure it exercises a previously authenticated session.

## Recording a completed review

For each activity, write a short README entry naming the file and summarizing the specific Code0 finding, the decision to accept, adapt or reject it, the independent check you performed and the observed outcome. Link a related commit or test when available. Keep the distinction between a suggested test and one actually run.
