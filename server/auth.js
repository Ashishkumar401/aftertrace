import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { fail } from "./domain.js";

const credentials = z.strictObject({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{3,32}$/),
  password: z.string().min(12).max(128),
});
const digest = (value) => createHash("sha256").update(value).digest("hex");
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
const ttl = 12 * 60 * 60 * 1000;
export async function protect(app, db) {
  const users = db.collection("accounts"),
    sessions = db.collection("sessions");
  await users.createIndex({ username: 1 }, { unique: true });
  await sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  const secure = process.env.NODE_ENV === "production";
  const name = secure ? "__Host-aftertrace" : "aftertrace";
  const options = { httpOnly: true, secure, sameSite: "strict", path: "/" };
  app.use("/api", cookieParser(), (req, res, next) => {
    if (req.method !== "GET" && req.get("sec-fetch-site") === "cross-site")
      fail("Cross-site request blocked.", 403);
    next();
  });
  const throttle = rateLimit({
    windowMs: 600000,
    limit: 24,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Wait 10 minutes." },
  });
  for (const path of ["register", "login"]) {
    app.post("/api/" + path, throttle, async (req, res) => {
      const parsed = credentials.safeParse(req.body);
      if (!parsed.success)
        fail(
          "Use 3–32 letters, digits, _ or - for your username and 12–128 characters for your password.",
          400,
        );
      const { username, password } = parsed.data;
      let account = await users.findOne({ username });
      const salt = account?.salt ?? randomBytes(16).toString("hex");
      const key = await derive(password, salt);
      if (path === "register") {
        if (account) fail("Username unavailable.", 409);
        account = {
          _id: randomUUID(),
          username,
          salt,
          hash: key.toString("hex"),
        };
        try {
          await users.insertOne(account);
        } catch (e) {
          if (e.code === 11000) fail("Username unavailable.", 409);
          throw e;
        }
      } else if (
        !account ||
        !timingSafeEqual(key, Buffer.from(account.hash, "hex"))
      )
        fail("Check your username and password.", 401);
      const token = randomBytes(32).toString("hex");
      await sessions.insertOne({
        _id: digest(token),
        workspace: account._id,
        username,
        expires: new Date(Date.now() + ttl),
      });
      res.cookie(name, token, { ...options, maxAge: ttl }).json({ username });
    });
  }
  app.post("/api/logout", async (req, res) => {
    await sessions.deleteOne({ _id: digest(req.cookies[name] || "") });
    res.clearCookie(name, options).json({ ok: true });
  });
  app.use("/api", async (req, res, next) => {
    const token = req.cookies[name];
    const session =
      token &&
      (await sessions.findOne({
        _id: digest(token),
        expires: { $gt: new Date() },
      }));
    if (req.path === "/session" && req.method === "GET")
      return res.json({ username: session?.username ?? null });
    if (!session) fail("Please sign in again.", 401);
    req.workspace = session.workspace;
    next();
  });
}
