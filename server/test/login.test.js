const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const axios = require("axios");
process.env.GITHUB_CLIENT_ID = "fixture";
process.env.GITHUB_CLIENT_SECRET = "fixture";
process.env.APP_ORIGIN = "http://localhost:5000";
const app = express();
app.use(express.json());
app.use("/api/auth", require("../routes/auth"));
test("OAuth state, PKCE, one-use callback, identity and logout with mocked GitHub", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const get = (p, cookie = "", method = "GET") =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/auth/" + p, {
      method,
      redirect: "manual",
      headers: { cookie, origin: process.env.APP_ORIGIN },
    });
  const login = await get("login");
  const query = new URL(login.headers.get("location")).searchParams;
  const state = query.get("state"),
    cookie = login.headers.get("set-cookie").split(";")[0];
  t.mock.method(axios, "post", async (url, data) => {
    assert.equal(
      require("crypto")
        .createHash("sha256")
        .update(data.code_verifier)
        .digest("base64url"),
      query.get("code_challenge"),
    );
    return { data: { access_token: "fixture" } };
  });
  t.mock.method(axios, "get", async () => ({
    data: { login: "demo", id: 203 },
  }));
  const path = "callback?code=fake&state=" + state;
  const response = await get(path, cookie);
  assert.equal(response.status, 302);
  const session = response.headers
    .getSetCookie()
    .find((s) => s.startsWith("cbSession="))
    .split(";")[0];
  assert.equal((await get(path, cookie)).status, 400);
  assert.equal(
    (await (await get("me", session)).json()).data.user.login,
    "demo",
  );
  const mongoose=require('mongoose')
  const ws=mongoose.model('Workspace')
  const root='http://127.0.0.1:'+server.address().port+'/api/auth/workspace'
  const headers={cookie:session,origin:process.env.APP_ORIGIN,'Content-Type':'application/json'}
  const save=version=>fetch(root,{headers,method:'POST',body:JSON.stringify({version,payload:'{}'})})
  assert.equal((await save(0)).status,503)
  mongoose.connection.readyState=1
  t.mock.method(ws,'findOneAndUpdate',async query=>{assert.equal(query._id,'203');return query.version===1?{version:2}:null})
  assert.equal((await save(1)).status,200)
  assert.equal((await save(3)).status,409)
  mongoose.connection.readyState=0
  await get("logout", session, "POST");
  assert.equal((await (await get("me", session)).json()).data.user, null);
});
