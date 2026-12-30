const {test} = require("node:test");
const assert = require("node:assert/strict");
const {createGitHubClient} = require("../services/githubClient");
const githubFailure = require("../services/githubFailure");

async function simulate(status, headers) {
  const client = createGitHubClient();
  const res = {
    set(k,v) { this[k]=v; },
    status(n) { this.code=n; return this; },
    json(body) {this.body=body; return this;},
  };
  const adapter = async () => {throw {response:{status,headers,data:{message:"private upstream text"}}};};
  return client.get("/search/issues",{adapter}).catch(err=>githubFailure(res,err,"Unavailable"));
}
test("Rate limits preserve upstream timing, permissions stay 403", async () => {
  const rate = await simulate(429,{"retry-after":"93"});
  assert.equal(rate["Retry-After"], "93");
  const reset = Math.ceil(Date.now()/1000)+300;
  const quota = await simulate(403,{"x-ratelimit-remaining":"0","x-ratelimit-reset":String(reset)});
  assert.equal(quota.code,429);
  assert.ok(quota.body.retryAfter >= 298 && quota.body.retryAfter <= 301);
  const denied = await simulate(403,{});
  assert.equal(denied.code,403);
  assert.equal(denied["Retry-After"],undefined);
  assert.doesNotMatch(JSON.stringify(denied.body), /private upstream/);
});

test("HTML revalidates, hashed assets persist and API responses stay private", async t => {
  if (!require("node:fs").existsSync(require("node:path").join(__dirname,"../../client/dist/index.html")))
    return t.skip("Build the frontend first");
  const server = require("../server").listen(0,"127.0.0.1");
  await require("node:events").once(server,"listening");
  t.after(()=>server.close());
  const read = path => fetch("http://127.0.0.1:" + server.address().port + path);
  const html = await read("/");
  assert.equal(html.headers.get("cache-control"),"no-cache");
  const src = (await html.text()).match(/src="(\/assets\/[^"]+\.js)"/)[1];
  assert.match((await read(src)).headers.get("cache-control"), /immutable/);
  assert.equal((await read("/sw.js")).headers.get("cache-control"),"no-cache");
  assert.equal((await read("/api/health")).headers.get("cache-control"),"no-store");
  assert.match((await read("/api/auth/me")).headers.get("cache-control"),/no-store/);
});
