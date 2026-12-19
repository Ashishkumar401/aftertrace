import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import assert from "node:assert/strict";

const dir = await mkdtemp(join(tmpdir(), "aftertrace-restart-"));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
let server;
async function start() {
  server = spawn(process.execPath, ["server/local.js"], {
    env: { ...process.env, HOME: dir, USERPROFILE: dir, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  for await (const line of server.stdout) {
    const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
    if (url) return url[0];
  }
  throw Error("Local app failed to start");
}
async function stop() {
  if (server?.exitCode === null) {
    const exited = once(server, "exit");
    server.kill("SIGTERM");
    await exited;
  }
}
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  p.setDefaultTimeout(7000);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const wait = (text) => p.getByText(text, { exact: true }).first().waitFor();
  const password = randomUUID();
  async function enter() {
    await p.getByLabel("Username").fill("ashish");
    await p.getByLabel("Password").fill(password);
  }
  await p.goto(await start());
  await wait("Sign in to Aftertrace");
  if (process.env.CAPTURE) await p.screenshot({ path: "docs/login.png" });
  await click("New here? Create an account");
  await enter();
  await click("Create account");
  await click("New incident");
  for (const [field, value] of [
    ["Incident title", "Webhook deliveries delayed"],
    ["Service", "delivery-worker"],
    ["Incident lead", "Ashish Kumar"],
  ])
    await p.getByLabel(field).fill(value);
  await click("Create incident");
  await wait("Webhook deliveries delayed");
  await click("Add event");
  await p
    .getByLabel("What happened?")
    .fill("Worker queue exceeded 500 messages");
  await p.getByLabel("P95 latency").fill("900");
  await click("Save");
  await wait("Worker queue exceeded 500 messages");
  await click("Sign out");
  await wait("Sign in to Aftertrace");
  await stop();
  await p.goto(await start());
  await wait("Sign in to Aftertrace");
  await enter();
  await click("Sign in");
  await wait("Worker queue exceeded 500 messages");
  await p.locator("nav").getByText("Incidents").click();
  await p.getByLabel("Search").fill("delivery-worker");
  assert.equal(await p.getByText("Webhook deliveries delayed").count(), 1);
  await p.getByLabel("Search").fill("no-such-worker");
  await wait("No matching records.");
  console.log(
    "Account, evidence, full app and MongoDB restart, login and search passed",
  );
} finally {
  await browser.close();
  await stop();
}
