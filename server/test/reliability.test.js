const test = require("node:test");
const assert = require("node:assert/strict");
const { circuit, observe, latency } = require("../services/reliability");
const { EventEmitter } = require("node:events");

test("provider outages pause calls, allow a single probe and recover", async () => {
  let time = 1;
  const c = circuit("test", () => time);
  const fail = status => c.run(async () => { throw Object.assign(Error(), {response:{status}}); });
  for (const n of [401,403,404,429,429,503,503,503,503,503]) await assert.rejects(fail(n));
  assert.equal(c.wait(),30);
  await assert.rejects(c.run(() => assert.fail()), {code:"CIRCUIT_OPEN"});
  time += 30000;
  let finish;
  const first = c.run(() => new Promise(resolve => { finish = resolve; }));
  await assert.rejects(c.run(() => assert.fail()), {code:"CIRCUIT_OPEN"});
  finish(true);
  await first;
  assert.equal(await c.run(() => 2), 2);
});
test("timeouts open the circuit and a failed probe extends cooldown", async () => {
  let time = 0;
  const c = circuit("timeoutTest", () => time);
  const timeout = () => { throw Object.assign(Error(), {code:"ETIMEDOUT"}); };
  for (let i=0;i<5;i++) await assert.rejects(c.run(timeout));
  time += 31000;
  await assert.rejects(c.run(timeout));
  assert.equal(c.wait(),30);
});
test("request samples are bounded and errors exclude private paths", () => {
  const logs = [];
  const middleware = observe({ requests:0,totalMs:0,failures:0 }, (...args)=>logs.push(args));
  for (let n=0;n<270;n++) {
    const res = Object.assign(new EventEmitter(), {statusCode:500, set(k,v){this[k]=v;}});
    middleware({path:"/auth/callback/private?code=secret"}, res, ()=>res.emit("finish"));
    assert.equal(res["X-Request-Id"],logs[n][1].requestId);
  }
  assert.equal(latency().auth.samples,256);
  assert.ok(latency().auth.p95Ms >= 0);
  assert.doesNotMatch(JSON.stringify(logs), /private|secret/);
});
test("manifest misses honor revision changes, forced refresh and concurrency", async t => {
  const {githubApi} = require("../services/githubClient");
  const {analyzeRepository} = require("../services/githubProfileService");
  let calls=0, active=0, peak=0;
  t.mock.method(githubApi,"get", async () => {
    calls++;
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;
    throw Object.assign(Error(),{response:{status:404}});
  });
  const repo={owner:{login:"sample"},name:"project",language:"JavaScript",private:false,pushed_at:"a"};
  await analyzeRepository(repo);
  await analyzeRepository(repo);
  assert.equal(calls,5);
  assert.equal(peak,2);
  await analyzeRepository(repo,true,true);
  await analyzeRepository({...repo,pushed_at:"b"});
  assert.equal(calls,15);
});
test("real GitHub adapter handles mocked fetch and records latency", async t => {
  t.mock.method(global,"fetch",async()=>new Response('{"ok":true}',{headers:{"content-type":"application/json"}}));
  const {createGitHubClient}=require("../services/githubClient");
  const c = createGitHubClient("fixture");
  const response = await c.get("/users/demo", {env:{fetch:global.fetch}});
  assert.equal(response.data.ok,true);
  assert.ok(latency().githubApi.samples);
});
test("failed dumps leave no partial archives and successful dumps are distinct", t => {
  const backup = require("../../scripts/backup.cjs");
  const fs = require("node:fs");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(),"dump-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const config = path.join(dir,"test.yml");
  fs.writeFileSync(config,"fixture");
  const env = {CONTRIBLY_BACKUP_DIR:dir,CONTRIBLY_DUMP_CONFIG:config,CONTRIBLY_BACKUP_DB:"sample"};
  assert.throws(()=>backup(env,()=>({status:1})));
  assert.throws(()=>backup(env,()=>({status:0})));
  assert.deepEqual(fs.readdirSync(dir),["test.yml"]);
  const dump = (cmd,args,{stdio}) => {
    assert.equal(cmd,"mongodump");
    assert.ok(args.includes("--db=sample"));
    fs.writeSync(stdio[1],"archive");
    return {status:0};
  };
  assert.notEqual(backup(env,dump),backup(env,dump));
});
test("release check requires matching code, connected database, sign-in, JS and metrics", async () => {
  const check = require("../../scripts/check-release.cjs");
  const root = "https://fixture.invalid";
  const mock = async url => {
    if (url === root + "/") return new Response('<script src="/assets/index-demo.js"></script>');
    if (url.endsWith(".js")) return new Response("ok",{headers:{"content-type":"text/javascript"}});
    return Response.json({success:true,release:"1234abcd",status:"healthy",database:"connected",
      data:{enabled:true,latency:{}}});
  };
  await check(root,"1234abcd",mock);
  await assert.rejects(check(root,"bbbbeeee",mock),/commit/);
  await assert.rejects(check(root,"1234abcd",async()=>new Response("",{status:502})),/502/);
});

test("backup verification detects a changed archive or missing checksum", t => {
  const backup = require("../../scripts/backup.cjs");
  const { verify } = require("../../scripts/verify-backup.cjs");
  const fs = require("node:fs");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "verify-"));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const config = path.join(dir, "test.yml");
  fs.writeFileSync(config, "fixture");
  const file = backup({
    CONTRIBLY_BACKUP_DIR: dir, CONTRIBLY_DUMP_CONFIG: config, CONTRIBLY_BACKUP_DB: "sample",
  }, (_, args, {stdio}) => {
    fs.writeSync(stdio[1], Buffer.alloc(150000, 1));
    return { status: 0 };
  });
  verify(file);
  fs.appendFileSync(file, "changed");
  assert.throws(() => verify(file), /integrity/);
  fs.unlinkSync(file + ".sha256");
  assert.throws(() => verify(file));
});
