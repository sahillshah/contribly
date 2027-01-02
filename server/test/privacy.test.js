const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const axios = require("axios");
const mongoose = require("mongoose");
const { hasCredentials } = require("../services/assistantPrivacy");
const origin = "https://example.invalid";
Object.assign(process.env, {
  APP_ORIGIN: origin, CLIENT_URL: origin, NODE_ENV: "production",
  GITHUB_CLIENT_ID: "fixture", GITHUB_CLIENT_SECRET: "fixture",
  REDIS_URL: "", MONGODB_URI: "", MONGO_URI: "", SMTP_HOST: "",
  OLLAMA_MODEL: "fixture", GROQ_API_KEY: "",
});
const app = express();
app.use(express.json());
app.use("/auth", require("../routes/auth"));
app.use("/studio", require("../routes/studio"));

async function start(t) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => server.close());
  return (path, cookie = "", body, method = body ? "POST" : "GET") => fetch("http://127.0.0.1:" + server.address().port + path, {
    redirect: "manual", method,
    headers: { origin, cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function begin(call) {
  const login = await call("/auth/login");
  const state = new URL(login.headers.get("location")).searchParams.get("state");
  return { flow: login.headers.get("set-cookie").split(";")[0],
    path: "/auth/callback?code=fixture&state=" + state };
}

test("logout clears a pending sign-in and both cookies", async t => {
  const call = await start(t);
  const { flow, path } = await begin(call);
  const logout = await call("/auth/logout", flow, {});
  assert.equal(logout.status, 200);
  const cleared = logout.headers.getSetCookie();
  for (const name of ["cbState", "cbSession"])
    assert.ok(cleared.some(item => item.startsWith(name + "=;")));
  const post = t.mock.method(axios, "post", async () => { throw Error("Unexpected request"); });
  assert.equal((await call(path, flow)).status, 400);
  assert.equal(post.mock.callCount(), 0);
});

test("OAuth calls reject redirects and invalid GitHub identities do not create sessions", async t => {
  const call = await start(t);
  const post = t.mock.method(axios, "post", async () => ({ data: { access_token: "fixture" } }));
  const get = t.mock.method(axios, "get", async () => ({ data: { id: 0, login: "demo" } }));
  const { flow, path } = await begin(call);
  const result = await call(path, flow);
  assert.equal(result.status, 502);
  assert.equal(result.headers.get("referrer-policy"), "no-referrer");
  assert.ok(!result.headers.getSetCookie().some(c => c.startsWith("cbSession=")));
  for (const request of [post, get])
    assert.equal(request.mock.calls[0].arguments.at(-1).fetchOptions.redirect, "error");
});

test("two signed-in accounts read separate workspaces and ambiguous cookies fail closed", async t => {
  const call = await start(t);
  let id = 10;
  t.mock.method(axios, "post", async () => ({ data: { access_token: "fixture" } }));
  t.mock.method(axios, "get", async () => ({ data: { id, login: "user" + id++ } }));
  const sessions = [];
  for (let i = 0; i < 2; i++) {
    const { flow, path } = await begin(call);
    const r = await call(path, flow);
    sessions.push(r.headers.getSetCookie().find(c => c.startsWith("cbSession=")).split(";")[0]);
  }
  mongoose.connection.readyState = 1;
  t.after(() => { mongoose.connection.readyState = 0; });
  const read = t.mock.method(mongoose.model("Workspace"), "findById", key => ({
    lean: async () => ({ payload: "workspace-" + key }),
  }));
  for (const [i, cookie] of sessions.entries()) {
    const r = await call("/auth/workspace", cookie);
    assert.equal((await r.json()).data.payload, "workspace-" + (10 + i));
  }
  assert.equal((await call("/auth/workspace?account=11", sessions[0])).status, 401);
  assert.equal((await call("/auth/workspace", sessions.join("; "))).status, 401);
  assert.equal(read.mock.callCount(), 2);
});

test("privacy checks cover common credentials and allow ordinary issue text", () => {
  const sample = "x".repeat(24);
  for (const text of ["Bearer " + sample, "SMTP_PASS=" + sample, "cbSession=" + sample,
    "redis://user:example@localhost", "sk-proj-" + sample, "AKIA" + sample,
    "https://discord.com/api/webhooks/123/" + sample, '{"api_key":"' + sample + '"}'])
    assert.equal(hasCredentials(text), true);
  for (const text of ["Explain a password reset", "Add token refresh", "task-backgroundprocessing", "token === null"])
    assert.equal(hasCredentials(text), false);
});

test("local and cloud assistants stop sensitive input before lookup or inference", async t => {
  const call = await start(t);
  const prepare = t.mock.method(require("../services/evidence"), "prepare", async () => null);
  const post = t.mock.method(axios, "post", async () => { throw Error("Unexpected request"); });
  const body = { question: "Review", context: "Authorization: Bearer " + "x".repeat(25) };
  const local = await call("/studio/ask", "", body);
  assert.equal(local.status, 400);
  assert.ok(!(await local.text()).includes(body.context));
  process.env.GROQ_API_KEY = "fixture";
  t.after(() => { process.env.GROQ_API_KEY = ""; });
  const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
  await require("../services/cloudAI").ask({body}, res, 42);
  assert.equal(res.code, 400);
  assert.ok(!JSON.stringify(res.data).includes(body.context));
  assert.equal(prepare.mock.callCount(), 0);
  assert.equal(post.mock.callCount(), 0);
});

async function signedIn(t, id) {
  const call = await start(t);
  t.mock.method(axios, "post", async () => ({ data: { access_token: "fixture" } }));
  t.mock.method(axios, "get", async () => ({ data: { id, login: "user" + id } }));
  const { flow, path } = await begin(call);
  const response = await call(path, flow);
  const cookie = response.headers.getSetCookie().find(c => c.startsWith("cbSession=")).split(";")[0];
  mongoose.connection.readyState = 1;
  t.after(() => { mongoose.connection.readyState = 0; });
  return (path, body, method) => call("/auth/" + path, cookie, body, method);
}

test("only the board owner can revoke another member by GitHub ID", async t => {
  const send = await signedIn(t, 72);
  const team = mongoose.model("Team");
  const id = "a".repeat(24);
  const update = t.mock.method(team, "updateOne", async (filter, change) => {
    assert.deepEqual(filter, { _id: id, owner: "72", "members.id": "73" });
    assert.deepEqual(change, { $pull: { members: { id: "73" } } });
    return { modifiedCount: 1 };
  });
  t.mock.method(team, "find", filter => {
    assert.deepEqual(filter, { "members.id": "72" });
    return { limit: () => ({ lean: async () => [] }) };
  });
  for (const memberId of ["72", null, 73, "guest"])
    assert.equal((await send("team", { action: "revoke", id, memberId })).status, 400);
  assert.equal((await send("team", { action: "revoke", id, memberId: "73" })).status, 200);
  assert.equal(update.mock.callCount(), 1);
});

test("non-owner cannot revoke membership and stale account requests stop before writes", async t => {
  const send = await signedIn(t, 74);
  const update = t.mock.method(mongoose.model("Team"), "updateOne", async filter => {
    assert.equal(filter.owner, "74");
    return { modifiedCount: 0 };
  });
  const body = { action: "revoke", id: "a".repeat(24), memberId: "73" };
  assert.equal((await send("team?account=72", body)).status, 401);
  assert.equal((await send("team", body)).status, 400);
  assert.equal(update.mock.callCount(), 1);
});

test("invalid workspace and alert formats are rejected before database writes", async t => {
  const send = await signedIn(t, 75);
  const save = t.mock.method(mongoose.model("Workspace"), "findOneAndUpdate", async () => ({ version: 1 }));
  const del = t.mock.method(require("../services/automation").prefs, "deleteOne", async () => {});
  for (const payload of ["null", "[]", "{", '{"board":[]}', '{"watches":{}}', '{"saved":{"__proto__":{}}}'])
    assert.equal((await send("workspace", { version: 0, payload })).status, 400);
  for (const body of [{}, { enabled: "false" }, { enabled: false, email: 1 }])
    assert.equal((await send("alerts", body)).status, 400);
  assert.equal(del.mock.callCount(), 0);
  assert.equal(save.mock.callCount(), 0);
  assert.equal((await send("workspace", { version: 0, payload: '{"board":{},"watches":[]}' })).status, 200);
});

test("team changes have a per-account budget and a retry time", async t => {
  const send = await signedIn(t, 76);
  for (let i = 0; i < 30; i++) assert.equal((await send("team", {})).status, 400);
  const result = await send("team", {});
  assert.equal(result.status, 429);
  assert.ok(Number(result.headers.get("retry-after")) > 0);
});

test("cloud deletion requires the displayed account to match the session", async t => {
  const send = await signedIn(t, 77);
  const clear = t.mock.method(require("../routes/team"), "clear", async () => {});
  const prefs = t.mock.method(require("../services/automation").prefs, "deleteOne", async () => {});
  const erase = t.mock.method(mongoose.model("Workspace"), "deleteOne", async () => {});
  assert.equal((await send("workspace", undefined, "DELETE")).status, 400);
  assert.equal((await send("workspace?account=76", undefined, "DELETE")).status, 401);
  assert.equal((await send("workspace?account=77", undefined, "DELETE")).status, 200);
  assert.deepEqual(clear.mock.calls.map(c => c.arguments), [["77"]]);
  for (const op of [prefs, erase])
    assert.deepEqual(op.mock.calls.map(c => c.arguments), [[{ _id: "77" }]]);
  assert.equal((await send("workspace")).status, 401);
});

test("other-session sign-out preserves this device and unrelated accounts", async t => {
  const first = await signedIn(t, 91);
  const current = await signedIn(t, 91);
  const unrelated = await signedIn(t, 92);
  assert.equal((await current("logout-others?account=92", {})).status, 401);
  assert.equal((await current("logout-others?account=91", {})).status, 200);
  for (const [send, expected] of [[first, null], [current, 91], [unrelated, 92]]) {
    const result = await (await send("me")).json();
    assert.equal(result.data.user?.id ?? null, expected);
  }
});

test("session expiry is absolute even after a recent read", async t => {
  const now = Date.now();
  let clock = now;
  t.mock.method(Date, "now", () => clock);
  const send = await signedIn(t, 93);
  clock += Number(process.env.SESSION_HOURS || 8) * 3600000 - 1000;
  assert.equal((await (await send("me")).json()).data.user.id, 93);
  clock += 2000;
  assert.equal((await (await send("me")).json()).data.user, null);
});

test("database connection diagnostics omit connection details", async t => {
  const logs = [];
  t.mock.method(console, "error", (...args) => logs.push(args.join(" ")));
  t.mock.method(mongoose, "connect", async () => { throw Error("private-fixture"); });
  assert.equal(await require("../config/db")(), false);
  assert.deepEqual(logs, ["MongoDB connection failed"]);
});
