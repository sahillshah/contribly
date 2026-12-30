async function check(origin, expected, read = fetch) {
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin) || !/^[a-f0-9]{8,40}$/i.test(expected))
    throw Error("Provide the HTTPS origin and at least eight commit digits");
  const get = async path => {
    const res = await read(origin+path, {signal:AbortSignal.timeout(90000),redirect:"error"});
    if (!res.ok) throw Error("HTTP " + res.status + " on " + path);
    return res;
  };
  const health = await (await get("/api/health")).json();
  if (!health.success || health.status !== "healthy" || health.database !== "connected" ||
      health.release !== expected.slice(0,8).toLowerCase()) throw Error("Check database and deployed commit");
  const html = await (await get("/")).text();
  const entry = html.match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
  if (!entry || !/javascript/i.test((await get(entry)).headers.get("content-type")))
    throw Error("Missing client entry");
  if (!(await (await get("/api/auth/me")).json()).data?.enabled) throw Error("Sign-in disabled");
  if (!(await (await get("/api/status")).json()).data?.latency) throw Error("Missing latency metrics");
}
if (require.main === module) check(process.argv[2],process.argv[3]).then(
  () => console.log("Release checks passed"),
  e => { console.error(e.message); process.exitCode = 1; }
);
module.exports = check;
