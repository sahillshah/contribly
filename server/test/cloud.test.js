const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const express = require("express");
const { allow, ask } = require("../services/cloudAI");
const origin = "http://localhost:5000";
Object.assign(process.env, {
  APP_ORIGIN: origin,
  GITHUB_CLIENT_ID: "fixture",
  GITHUB_CLIENT_SECRET: "fixture",
  GROQ_API_KEY: "fixture-only",
  SMTP_HOST: "",
  MONGODB_URI: "",
  MONGO_URI: "",
});
const app = express();
app.use(express.json());
app.use("/api/auth", require("../routes/auth"));
app.use("/api/studio", require("../routes/studio"));

test("cloud AI needs GitHub login and the configured origin, returns only model text", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const root = "http://127.0.0.1:" + server.address().port + "/api/";
  const call = (cookie = "", site = origin, path = "auth/ask") =>
    fetch(root + path, {
      method: "POST",
      headers: { cookie, origin: site, "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "Select a match as JSON",
        context: "Public sample",
        mode: "match",
      }),
    });
  assert.equal((await call()).status, 401);
  assert.equal((await call("", origin, "studio/ask")).status, 401);
  const caps = await (await fetch(root + "studio/capabilities")).json();
  assert.equal(caps.data.provider, "Groq");
  assert.ok(!JSON.stringify(caps).includes("fixture-only"));
  const login = await fetch(root + "auth/login", { redirect: "manual" });
  const state = new URL(login.headers.get("location")).searchParams.get(
    "state",
  );
  const cookie = login.headers.get("set-cookie").split(";")[0];
  t.mock.method(axios, "get", async () => ({
    data: { id: 17, login: "tester" },
  }));
  t.mock.method(axios, "post", async (url, body, opts) => {
    if (url.includes("github.com"))
      return { data: { access_token: "fixture" } };
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(opts.headers.Authorization, "Bearer fixture-only");
    assert.equal(body.response_format.type, "json_object");
    return {
      data: {
        choices: [{ message: { content: '{"i":0,"reason":"skills"}' } }],
      },
    };
  });
  const callback = await fetch(
    root + "auth/callback?state=" + state + "&code=test",
    { redirect: "manual", headers: { cookie } },
  );
  const session = callback.headers
    .getSetCookie()
    .find((s) => s.startsWith("cbSession="))
    .split(";")[0];
  assert.equal((await call(session, "https://other.invalid")).status, 401);
  const reply = await call(session);
  assert.equal(reply.status, 200);
  assert.equal(JSON.parse((await reply.json()).data).i, 0);
});
test("cloud error responses exclude provider credentials and upstream bodies", async (t) => {
  const res = {
    status(n) {
      this.code = n;
      return this;
    },
    json(data) {
      this.data = data;
    },
  };
  t.mock.method(axios, "post", async () => {
    throw { response: { status: 429, data: "fixture-only" } };
  });
  await ask({ body: { question: "test", context: "code" } }, res, 25);
  assert.equal(res.code, 429);
  assert.ok(!JSON.stringify(res.data).includes("fixture-only"));
});
test("cloud rejects likely secrets or oversized text before HTTP", async (t) => {
  const post = t.mock.method(axios, "post", () => {
    throw Error();
  });
  const res = {
    status(n) {
      this.code = n;
      return this;
    },
    json() {},
  };
  for (const context of ["gsk_" + "x".repeat(30), "x".repeat(6501)]) {
    await ask({ body: { question: "q", context } }, res, 26);
    assert.equal(res.code, 400);
  }
  assert.equal(post.mock.calls.length, 0);
});
test("per-account throttling expires after a minute", () => {
  for (let i = 0; i < 3; i++) assert.ok(allow(401, 100000 + i));
  assert.equal(allow(401, 100005), false);
  assert.equal(allow(401, 160010), true);
});
