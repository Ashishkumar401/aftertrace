import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import assert from "node:assert/strict";
import { MongoClient } from "mongodb";
import { temporaryDatabase } from "../server/temporary.js";
import { appFor } from "../server/app.js";
const mongo = await temporaryDatabase();
const client = new MongoClient(mongo.getUri());
let server, b;
try {
  const app = await appFor(client.db("browser"), true);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  const p = await b.newPage({
    viewport: { width: 1440, height: 960 },
    acceptDownloads: true,
  });
  p.setDefaultTimeout(3800);
  p.on("pageerror", (e) => console.error(e));
  const click = async (name) =>
    p.getByRole("button", { name, exact: true }).click();
  const wait = async (text) =>
    p.getByText(text, { exact: true }).first().waitFor();

  await p.goto("http://127.0.0.1:" + server.address().port);
  await wait("Checkout latency spike");
  await p.setViewportSize({ width: 390, height: 850 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const checkTicks = async () => {
    // ResizeObserver updates the React tick list after a viewport change.
    // Wait for that render and font layout before measuring the final boxes.
    await p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    });
    const boxes = await p.locator(".plot .tick:visible").evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().toJSON()),
    );
    assert(boxes.length >= 2);
    for (let i = 1; i < boxes.length; i++)
      assert(boxes[i].left >= boxes[i - 1].right, "Overlapping chart labels");
  };
  await checkTicks();
  await p.setViewportSize({ width: 1440, height: 960 });
  await checkTicks();
  const incidents = client.db("browser").collection("incidents");
  const sample = await incidents.findOne({ workspace: "sample" });
  const setSecondTime = async (at) => {
    await incidents.updateOne({ _id: sample._id }, { $set: { "events.1.at": at } });
    await p.reload();
    await wait("Checkout latency spike");
    await p.locator(".plot .dot").first().waitFor();
  };
  await setSecondTime(sample.events[0].at);
  await checkTicks();
  assert.equal(await p.locator(".plot .dot").count(), 8);
  await p.setViewportSize({ width: 390, height: 850 });
  await checkTicks();
  await p.getByRole("button", { name: "09:00 214 ms" }).focus();
  await p.keyboard.press("Enter");
  await p.setViewportSize({ width: 1440, height: 960 });
  await setSecondTime(sample.events[1].at);
  await click("09:20 1840 ms");
  await p.mouse.move(1, 1);
  await p.getByText("Release regression").click();
  await p.locator("select[name=result]").selectOption("Ruled out");
  await p
    .getByLabel("Reason for decision")
    .fill(
      "Latency recovered without reverting the release. No regression in the replay.",
    );
  await click("Save");
  await wait("Ruled out");
  await click("Complete Load test the checkout pool");
  await wait("2/3");
  await click("History");
  await wait("History");
  const download = p.waitForEvent("download");
  await click("Export review");
  const file = await download;
  assert.match(await readFile(await file.path(), "utf8"), /Ruled out/);
  await click("Actions");
  await click("New incident");
  for (const [label, v] of [
    ["Incident title", "Order queue delayed"],
    ["Service", "worker"],
    ["Incident lead", "Ashish Kumar"],
  ])
    await p.getByLabel(label).fill(v);
  await click("Create incident");
  await wait("Order queue delayed");
  await p.getByLabel("Incident status").selectOption("Resolved");
  await p.getByRole("alert").waitFor();
  await click("Add event");
  await p.locator("select[name=kind]").selectOption("Mitigation");
  await p.getByLabel("What happened?").fill("Scaled workers");
  await click("Save");
  await wait("Scaled workers");
  await click("Link factor");
  await p.getByLabel("Possible contributor").fill("Capacity");
  await p.getByRole("checkbox").check();
  await click("Save");
  await wait("Capacity");
  await click("Add action");
  await p.locator("input[name=label]").fill("Check limits");
  await p.getByLabel("Owner").fill("Ashish");
  await p.getByLabel("Due date").fill("2027-01-10");
  await click("Save");
  await wait("Check limits");
  await p.getByLabel("Incident status").selectOption("Resolved");
  await p.locator("select.Resolved").waitFor();
  await p.reload();
  await wait("Check limits");
  await p.locator("select.Resolved").waitFor();
  console.log("Browser workflow passed");
} finally {
  await b?.close();
  server?.close();
  await client.close();
  await mongo.stop();
}
