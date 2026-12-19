# Interview walkthrough

Start with the 09:20 peak. Two engineers might blame the last release, but the sample also contains pool saturation and a retry spike. Explain why the tool records a human decision and evidence instead of claiming to infer causality.

1. Trace a button click through save in client/main.jsx, api in client/lib.js, PATCH in server/app.js, apply in server/domain.js, and the conditional MongoDB replaceOne.
2. Explain why checking a version in memory alone leaves a race between read and write. Show the competing-write test in test/api.test.js.
3. Explain how evidence references use IDs rather than positions. Adding an earlier observation changes timeline order without breaking references.
4. Show that resolution and follow-up are different. Service recovery needs a mitigation. Longer-term improvements can stay open.
5. Explain the trade-off. One document is easy to update atomically but grows over time. A production version needs retention, pagination and identity controls.

Before presenting, reproduce each step and explain it in your own words.
