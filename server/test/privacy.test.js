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
  return (path, cookie = "", body) => fetch("http://127.0.0.1:" + server.address().port + path, {
    redirect: "manual", method: body ? "POST" : "GET",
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
