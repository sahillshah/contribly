const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const mongoose = require("mongoose");
const { origins } = require("../config/origins");
const origin = "https://contribly.example";
Object.assign(process.env, {
  NODE_ENV: "production", APP_ORIGIN: origin, CLIENT_URL: origin,
  GITHUB_CLIENT_ID: "fixture", GITHUB_CLIENT_SECRET: "fixture",
  SMTP_HOST: "smtp.example", SMTP_FROM: "alerts@example.org",
  MONGODB_URI: "", MONGO_URI: "", REDIS_URL: "",
});
const app = require("../server");
const { prefs } = require("../services/automation");

test("canonical production origins only", () => {
  for (const value of ["http://localhost:5000", "http://example.org", origin + "/",
    origin + "?x", origin + "#x", origin + ":70000", "https://user@example.org",
    "https://bad..example", "https://localhost", "https://example.org/path"]) {
    assert.throws(() => origins({ NODE_ENV: "production", APP_ORIGIN: value }));
    assert.throws(() => origins({ NODE_ENV: "production", CLIENT_URL: value }));
  }
  assert.equal(origins({ APP_ORIGIN: "http://localhost:5000" }).origin, "http://localhost:5000");
});

test("production login, private errors and session-bound email authorization", async t => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => server.close());
  const root = "http://127.0.0.1:" + server.address().port;
  const call = (path, cookie = "", body, site = origin) =>
    fetch(root + "/api/auth/" + path, {
      redirect: "manual", method: body ? "POST" : "GET",
      headers: { cookie, origin: site, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const logs = [];
  t.mock.method(console, "warn", (...args) => logs.push(args.join(" ")));
  const privacy = await fetch(root + "/privacy");
  assert.equal(privacy.status, 200);
  assert.match(await privacy.text(), /Delete cloud copy/);
  assert.equal((await call("me")).headers.get("access-control-allow-origin"), origin);
  for (const site of ["http://localhost:5173", "https://other.example"])
    assert.equal((await call("me", "", undefined, site)).headers.get("access-control-allow-origin"), null);
  const cookie = (r, name) => {
    const value = r.headers.getSetCookie().find(item => item.startsWith(name + "="));
    for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/api/auth"])
      assert.ok(value.includes(flag));
    return value.split(";")[0];
  };
  const login = await call("login?scope=user:email&next=https://other.example");
  const url = new URL(login.headers.get("location"));
  assert.equal(url.origin + url.pathname, "https://github.com/login/oauth/authorize");
  assert.equal(url.searchParams.get("redirect_uri"), origin + "/api/auth/callback");
  assert.equal(url.searchParams.get("scope"), "");
  const callback = (u, c) => call("callback?code=private-code&state=" + u.searchParams.get("state"), c);
  let id = 42, verified = true, emailReads = 0, saved;
  t.mock.method(axios, "post", async () => ({ data: { access_token: "private-token" } }));
  t.mock.method(axios, "get", async endpoint => {
    if (endpoint === "https://api.github.com/user") return { data: { id, login: "tester" } };
    assert.equal(endpoint, "https://api.github.com/user/emails");
    emailReads++;
    return { data: [{ primary: true, verified, email: "verified@example.org" }] };
  });
  const result = await callback(url, cookie(login, "cbState"));
  assert.equal(result.headers.get("location"), origin + "/");
  assert.equal(emailReads, 0);
  const session = cookie(result, "cbSession");
  mongoose.connection.readyState = 1;
  t.after(() => { mongoose.connection.readyState = 0; });
  t.mock.method(prefs, "exists", async () => true);
  t.mock.method(prefs, "updateOne", async (filter, update) => {
    saved = { filter, update };
    return { matchedCount: 1 };
  });
  const consent = { consent: "email" };
  assert.equal((await call("email", session, {})).status, 400);
  assert.equal((await call("email", session, consent, "https://other.example")).status, 401);
  async function authorize(sid = session) {
    const r = await call("email", session, consent);
    const u = new URL((await r.json()).data.destination);
    assert.equal(u.searchParams.get("scope"), "user:email");
    return callback(u, cookie(r, "cbState") + "; " + sid);
  }
  assert.equal((await authorize("cbSession=other")).status, 400);
  id = 43;
  assert.equal((await authorize()).status, 403);
  assert.equal(emailReads, 0);
  id = 42;
  verified = false;
  assert.equal((await authorize()).status, 400);
  assert.equal(saved, undefined);
  verified = true;
  assert.equal((await authorize()).headers.get("location"), origin + "/#Notifications");
  assert.deepEqual(saved.filter, { _id: "42" });
  assert.equal(saved.update.$set.email, "verified@example.org");
  axios.post.mock.mockImplementation(async () => { throw Error("private-token"); });
  const failure = await authorize();
  assert.equal(failure.status, 502);
  assert.equal(failure.headers.get("cache-control"), "no-store");
  const page = await failure.text();
  assert.match(page, /Contribly/);
  assert.match(logs.join(" "), /api-error/);
  assert.doesNotMatch(page + logs.join(" "), /private-code|private-token|state=/);
});
