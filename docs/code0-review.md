# Code0 development review

Codex operated the [CodeZero VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) with OpenRouter's free option. One chat covered three development activities using public excerpts and test descriptions. The extension had no indexed repository. The checks below ran separately in the development workspace against the actual implementation using Node, Supertest and temporary MongoDB.

## 1. Decide when the latency model should abstain

Code0 suggested comparing five and six windows and varying the distance between the two latency groups. Its ratio example used 150 and 100 but described the gap as 150. The actual gap is 50, so both checks would fail. The [test suite](../test/api.test.js) uses these inputs instead. Each six-window row has three observations at each latency, one per minute.

| Window count | Low / high in ms | Observed result |
|---|---|---|
| 5 | 100 / 200 | No model despite adequate separation |
| 6 | 50 / 140 | No model because the gap is 90 ms |
| 6 | 150 / 250 | No model because the ratio is below two |
| 6 | 100 / 200 | Cutoff of 150 ms, three slow windows |

The existing [classifier](../client/signals.js) passed all four cases. Only the tests changed for this activity.

## 2. Debug Cloud Run duration parsing

Code0 recommended malformed suffix and precision tests. Its prediction that `5sabc` would produce zero was incorrect. The anchored pattern already rejected that string. The separate reproduction found that a JSON array containing just `"1.245s"` passed the regular expression because JavaScript converted it to a string. Before the fix the parser recorded 1,245 ms.

The [fix](https://github.com/Ashishkumar401/aftertrace/commit/3f4edb8943ea2a264b5a34526133854d5f56830c) requires a string before matching. The new test first failed with a missing exception, then passed with the fix. Invalid rows identify line 2. Valid strings `30s` and `12.345678901s` produce 30,000 and 12,346 ms.

## 3. Check server-side logout

Code0 suggested probing before logout, after logout and again after signing back in. Its cookie-clearing check alone could pass while the server still accepts the old session. The [regression test](../test/api.test.js) keeps the original test cookie and makes fresh requests against an isolated app.

The first probe returned 200. After POST `/api/logout`, the original cookie returned 401. A new login restored 200 while the original cookie still returned 401. No authentication code change was needed.

## Reproduce the checks

After the [setup steps](../README.md), run the following from the project root.

```sh
npm run check
npm run browser
npm run persistence
```

The production build succeeded, all 18 automated tests passed and both Chromium workflows passed. The [test commit](https://github.com/Ashishkumar401/aftertrace/commit/64e2861a2203a760582c257e5e316b97db29cb73) contains the three additional cases.
