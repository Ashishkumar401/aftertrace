# Code0 review plan

These activities are suggestions. None is evidence of completed Code0 work. Use [the assessment extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) inside VS Code with this project only. Review the provider settings before sharing any context. Exclude credentials and private repositories. Use the prompts below individually and record what actually happened.

### 1. Trace an edit conflict

Ask Code0 to trace a PATCH from client/main.jsx through server/app.js and identify what breaks if a version check happens only before the write. Ask it to propose a test for a stale second editor after the first save.

Independently inspect the replaceOne filter and run npm test. Check that one writer gets HTTP 409, the other gets 200 and the saved document contains only one new event. Record a concrete observation.

### 2. Improve evidence validation

Ask Code0 to examine server/domain.js for redundant evidence references. Ask for a regression test linking the same event twice and verifying that it is stored once. Decide whether to accept or adapt the suggested test. Check a different incident's event is rejected. Run npm test and capture the result.

### 3. Review the mobile chart

Ask Code0 to inspect client/Chart.jsx and client/style.css for label collisions when timestamps are close together. Ask for a minimal improvement preserving keyboard navigation. Test at 390 and 1440 pixels. Run npm run browser and inspect the chart manually. Describe a change or explain why a suggestion was rejected.

### Record the work

For each activity, include the file, your question, Code0's actual finding, what you changed or rejected, what you checked yourself and the final outcome. Include a failing and passing example if you encountered one. Put the three real entries in README.md before publication. Never commit tokens or account screenshots.
