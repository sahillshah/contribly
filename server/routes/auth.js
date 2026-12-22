const router = require("express").Router();
const { randomBytes, createHash } = require("node:crypto");
const Cache = require("node-cache");
const axios = require("axios");
const sessions = new Cache({ stdTTL: 28800, checkperiod: 120, maxKeys: 10000 });
const uid = () => randomBytes(32).toString("base64url");
const {
  GITHUB_CLIENT_ID: id,
  GITHUB_CLIENT_SECRET: secret,
  APP_ORIGIN: origin,
} = process.env;
const enabled = Boolean(
  id &&
  secret &&
  origin &&
  /^(https:\/\/[\w.-]+|http:\/\/localhost)(:\d+)?$/.test(origin),
);
const jobs = require("../services/automation");
const callback = origin + "/api/auth/callback";
const cookie = {
  httpOnly: true,
  sameSite: "lax",
  secure: origin?.startsWith("https://") || false,
  path: "/api/auth",
};
const get = (req, name) =>
  req.headers.cookie
    ?.split(/;\s*/)
    .find((x) => x.startsWith(name + "="))
    ?.split("=")[1] || "";
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.get("/me", (req, res) => {
  const user = sessions.get("s:" + get(req, "cbSession"));
  res.json({ success: true, data: { enabled, user: user || null } });
});
router.get("/login", (req, res) => {
  if (!enabled)
    return res.status(503).send("GitHub sign-in is not configured.");
  const state = uid(),
    verifier = uid(),
    nonce = uid();
  sessions.set("o:" + nonce, { state, verifier }, 600);
  res.cookie("cbState", nonce, { ...cookie, maxAge: 600000 });
  res.redirect(
    "https://github.com/login/oauth/authorize?" +
      new URLSearchParams({
        client_id: id,
        redirect_uri: callback,
        state,
        scope: jobs.mailEnabled ? "user:email" : "",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
      }),
  );
});
router.get("/callback", async (req, res) => {
  const key = "o:" + get(req, "cbState"),
    flow = sessions.get(key);
  sessions.del(key);
  res.clearCookie("cbState", cookie);
  if (
    !enabled ||
    !flow ||
    flow.state !== req.query.state ||
    typeof req.query.code !== "string"
  )
    return res
      .status(400)
      .send("Sign-in cancelled or expired. Return to Contribly and retry.");
  try {
    const { data } = await axios.post(
      "https://github.com/login/oauth/access_token",
      {
        client_id: id,
        client_secret: secret,
        code: req.query.code,
        redirect_uri: callback,
        code_verifier: flow.verifier,
      },
      {
        headers: { Accept: "application/json" },
        adapter: "fetch",
        timeout: 20000,
      },
    );
    if (!data.access_token) throw Error();
    const { data: user } = await axios.get("https://api.github.com/user", {
      headers: { Authorization: "Bearer " + data.access_token },
      adapter: "fetch",
      timeout: 20000,
    });
    const sid = uid();
    if (jobs.mailEnabled) {
      const emails = await axios
        .get("https://api.github.com/user/emails", {
          headers: { Authorization: "Bearer " + data.access_token },
          adapter: "fetch",
          timeout: 10000,
        })
        .catch(() => null);
      const primary = emails?.data?.find?.((e) => e.primary && e.verified);
      if (primary) sessions.set("email:" + sid, primary.email);
    }
    sessions.del("email:" + get(req, "cbSession"));
    sessions.del("s:" + get(req, "cbSession"));
    sessions.set("s:" + sid, { login: user.login, id: user.id });
    res
      .cookie("cbSession", sid, { ...cookie, maxAge: 28800000 })
      .redirect(origin + "/");
  } catch {
    return res
      .status(502)
      .send("Could not finish GitHub sign-in. Please retry.");
  }
});
router.post("/logout", (req, res) => {
  if (!enabled || req.headers.origin !== origin) return res.sendStatus(403);
  sessions.del("email:" + get(req, "cbSession"));
  sessions.del("s:" + get(req, "cbSession"));
  res.clearCookie("cbSession", cookie);
  res.json({ success: true, data: {} });
});
module.exports = router;

// Explicit, optimistic sync. Keep repository data and personal notes separate per account.
const mongoose = require("mongoose");
const library =
  mongoose.models.Workspace ||
  mongoose.model(
    "Workspace",
    new mongoose.Schema({
      _id: String,
      version: Number,
      payload: String,
      updatedAt: Date,
    }),
  );
function authenticated(req, res, next) {
  const user = sessions.get("s:" + get(req, "cbSession"));
  if (
    !user ||
    (req.query.account !== undefined &&
      String(user.id) !== req.query.account) ||
    (req.method !== "GET" && req.headers.origin !== origin)
  )
    return res.status(401).json({
      success: false,
      message: "Please sign in again on the app origin.",
    });
  if (mongoose.connection.readyState !== 1)
    return res
      .status(503)
      .json({ success: false, message: "MongoDB is offline." });
  req.account = String(user.id);
  req.login = user.login;
  next();
}
router.get("/workspace", authenticated, async (req, res) => {
  const row = await library.findById(req.account).lean();
  res.json({ success: true, data: row || { version: 0 } });
});
router.post("/workspace", authenticated, async (req, res) => {
  const { version, payload } = req.body;
  if (
    !Number.isSafeInteger(version) ||
    version < 0 ||
    typeof payload !== "string" ||
    Buffer.byteLength(payload) > 750000
  )
    return res.status(400).json({
      success: false,
      message: "Workspace exceeds the 750 KB sync limit or is invalid.",
    });
  try {
    const row = await library.findOneAndUpdate(
      { _id: req.account, version },
      { $set: { payload, updatedAt: new Date() }, $inc: { version: 1 } },
      { upsert: version === 0, returnDocument: "after" },
    );
    if (row) return res.json({ success: true, data: { version: row.version } });
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
  res.status(409).json({
    success: false,
    message:
      "A newer copy exists. Review your local changes before downloading.",
  });
});
router.delete("/workspace", authenticated, async (req, res) => {
  await require("./team").clear(req.account);
  await jobs.prefs.deleteOne({ _id: req.account });
  await library.deleteOne({ _id: req.account });
  sessions.del("email:" + get(req, "cbSession"));
  sessions.del("s:" + get(req, "cbSession"));
  res.clearCookie("cbSession", cookie);
  res.json({ success: true, data: {} });
});

require("./team").install(router, authenticated);
jobs.start(library);
const address = (req) => sessions.get("email:" + get(req, "cbSession"));
router.get("/alerts", authenticated, async (req, res) => {
  const sub = await jobs.prefs.findById(req.account).lean();
  res.json({
    success: true,
    data: {
      enabled: !!sub,
      email: !!sub?.email,
      available: !!address(req),
      weekly: !!sub?.weekly,
      discord: !!sub?.discord,
      canDiscord:
        !!process.env.DISCORD_WEBHOOK_URL &&
        req.account === process.env.DISCORD_OWNER_ID,
      last: sub?.last,
      status: sub?.status,
    },
  });
});
router.post("/alerts", authenticated, async (req, res) => {
  const filter = { _id: req.account };
  if (req.body.enabled === true) {
    if (req.body.email && !address(req))
      return res
        .status(400)
        .json({ message: "Verified primary email unavailable" });
    await jobs.prefs.updateOne(
      filter,
      {
        $set: {
          email: req.body.email ? address(req) : "",
          reported: new Date(),
          weekly: !!req.body.email && req.body.weekly === true,
          discord:
            req.account === process.env.DISCORD_OWNER_ID &&
            req.body.discord === true,
          status: "Scheduled",
        },
      },
      { upsert: true },
    );
  } else await jobs.prefs.deleteOne(filter);
  res.json({ success: true, data: {} });
});

// Use the existing /api/auth session cookie without expanding its path.
router.post("/ask", (req, res) => {
  const user = sessions.get("s:" + get(req, "cbSession"));
  if (!enabled || !user || req.headers.origin !== origin)
    return res
      .status(401)
      .json({
        success: false,
        message: "Sign in again with GitHub on the Contribly server.",
      });
  return require("../services/cloudAI").ask(req, res, user.id);
});
