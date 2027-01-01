const router = require("express").Router();
const { randomBytes, createHash } = require("node:crypto");
const Cache = require("node-cache");
const axios = require("axios");
const sessions = new Cache({ stdTTL: 28800, checkperiod: 120, maxKeys: 10000 });
const uid = () => randomBytes(32).toString("base64url");
const {
  GITHUB_CLIENT_ID: id,
  GITHUB_CLIENT_SECRET: secret,
} = process.env;
const { origin, production } = require("../config/origins").origins(process.env);
const enabled = Boolean(id && secret && origin);
const jobs = require("../services/automation");
const callback = origin + "/api/auth/callback";
const cookie = {
  httpOnly: true,
  sameSite: "lax",
  secure: production || origin?.startsWith("https://") || false,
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
  res.json({ success: true, data: { enabled, user: user || null, loginOrigin: enabled ? origin : null } });
});
function authError(res, status) {
  return res.status(status).sendFile(
    require("node:path").join(__dirname, "../../client/public/auth-error.html"),
  );
}

router.get("/login", (req, res) => authorize(res));
router.post("/email", authenticated, async (req, res) => {
  if (!jobs.mailEnabled || req.body?.consent !== "email" ||
      !(await jobs.prefs.exists({ _id: req.account })))
    return authError(res, 400);
  return authorize(res, { account: req.account, sid: get(req, "cbSession") });
});

function authorize(res, email) {
  if (!enabled)
    return authError(res, 503);
  const state = uid(),
    verifier = uid(),
    nonce = uid();
  sessions.set("o:" + nonce, { state, verifier, email }, 600);
  res.cookie("cbState", nonce, { ...cookie, maxAge: 600000 });
  const destination =
    "https://github.com/login/oauth/authorize?" +
      new URLSearchParams({
        client_id: id,
        redirect_uri: callback,
        state,
        scope: email ? "user:email" : "",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
      });
  if (email) return res.json({ success: true, data: { destination } });
  res.redirect(destination);
}
router.get("/callback", async (req, res) => {
  const key = "o:" + get(req, "cbState"),
    flow = sessions.get(key);
  sessions.del(key);
  res.clearCookie("cbState", cookie);
  if (
    !enabled ||
    !flow ||
    flow.state !== req.query.state ||
    typeof req.query.code !== "string" || !req.query.code ||
    (flow.email && flow.email.sid !== get(req, "cbSession"))
  )
    return authError(res, 400);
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
    if (!Number.isSafeInteger(user.id) || !user.login) throw Error();
    if (flow.email) {
      const { account, sid } = flow.email;
      if (String(user.id) !== account || sessions.get("s:" + sid)?.id !== user.id)
        return authError(res, 403);
      const { data: emails } = await axios.get("https://api.github.com/user/emails", {
        headers: { Authorization: "Bearer " + data.access_token },
        adapter: "fetch",
        timeout: 10000,
      });
      const primary = emails.find(e => e.primary && e.verified);
      if (!primary?.email || sessions.get("s:" + sid)?.id !== user.id)
        return authError(res, 400);
      const saved = await jobs.prefs.updateOne(
        { _id: account }, { $set: { email: primary.email, weekly: false } },
      );
      if (!saved.matchedCount) return authError(res, 409);
      return res.redirect(origin + "/#Notifications");
    }
    const sid = uid();
    sessions.del("s:" + get(req, "cbSession"));
    sessions.set("s:" + sid, { login: user.login, id: user.id });
    res
      .cookie("cbSession", sid, { ...cookie, maxAge: 28800000 })
      .redirect(origin + "/");
  } catch {
    return authError(res, 502);
  }
});
router.post("/logout", (req, res) => {
  if (!enabled || req.headers.origin !== origin) return res.sendStatus(403);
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
  sessions.del("s:" + get(req, "cbSession"));
  res.clearCookie("cbSession", cookie);
  res.json({ success: true, data: {} });
});

require("./team").install(router, authenticated);
jobs.start(library);
router.get("/alerts", authenticated, async (req, res) => {
  const sub = await jobs.prefs.findById(req.account).lean();
  res.json({
    success: true,
    data: {
      enabled: !!sub,
      email: !!sub?.email,
      available: jobs.mailEnabled,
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
    if (req.body.email && !(await jobs.prefs.exists({ ...filter, email: { $gt: "" } })))
      return res
        .status(400)
        .json({ message: "Verified primary email unavailable" });
    await jobs.prefs.updateOne(
      filter,
      {
        $set: {
          ...(req.body.email ? {} : { email: "" }),
          reported: new Date(),
          weekly: !!req.body.email && req.body.weekly === true,
          discord:
            req.account === process.env.DISCORD_OWNER_ID &&
            req.body.discord === true,
          status: "Scheduled",
        },
      },
      { upsert: !req.body.email },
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
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (["/login", "/callback", "/email"].includes(req.path))
    return authError(res, 500);
  next(err);
});
