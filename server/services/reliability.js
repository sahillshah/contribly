const { randomUUID } = require("node:crypto");
const { AsyncLocalStorage } = require("node:async_hooks");
const trace = new AsyncLocalStorage();

// A fixed number of route buckets, never a user name, URL or query string.
const groups = new Set(["github","developers","signals","work","auth","studio","health","status","hooks"]);
const samples = new Map();
function record(group, ms) {
  const values = samples.get(group) || [];
  if (values.length >= 256) values.shift();
  values.push(ms);
  samples.set(group, values);
}
function latency() {
  return Object.fromEntries([...samples].map(([key, values]) => {
    const sorted = [...values].sort((a,b) => a-b);
    return [key, { samples: sorted.length, p95Ms: sorted[Math.ceil(sorted.length * .95)-1] }];
  }));
}
function observe(metrics, log) {
  return (req, res, next) => {
    const start = performance.now();
    const first = req.path.split("/")[1];
    const group = groups.has(first) ? first : "other";
    const ctx = { requestId: randomUUID(), group, outbound: 0, upstreamMs: 0 };
    res.set("X-Request-Id", ctx.requestId);
    res.once("finish", () => {
      const ms = Math.round(performance.now()-start);
      metrics.requests++;
      metrics.totalMs += ms;
      record(group, ms);
      if (res.statusCode >= 500) metrics.failures++;
      if (res.statusCode >= 500 || ms >= 1500)
        log(res.statusCode >= 500 ? "api-error" : "api-slow",
          { ...ctx, status: res.statusCode, ms });
    });
    trace.run(ctx, next);
  };
}

// Ignore completions from older generations after opening the circuit.
function circuit(provider, now = Date.now) {
  let failures = 0, until = 0, probing = false, generation = 0;
  function wait() { return Math.max(0, Math.ceil((until-now())/1000)); }
  async function run(call) {
    if (wait() || probing) {
      throw Object.assign(Error(provider + " temporarily unavailable"), {
        statusCode: 503, code: "CIRCUIT_OPEN", retryAfter: wait() || 1
      });
    }
    const current = generation;
    probing = Boolean(until);
    const start = performance.now();
    const ctx = trace.getStore();
    if (ctx) ctx.outbound++;
    let failed = false;
    try {
      return await call();
    } catch (err) {
      failed = err.response?.status >= 500 ||
        ["ECONNABORTED","ETIMEDOUT","ECONNRESET","ERR_NETWORK","EAI_AGAIN","ECONNREFUSED"].includes(err.code);
      throw err;
    } finally {
      const ms = Math.round(performance.now()-start);
      record(provider, ms);
      if (ctx) ctx.upstreamMs += ms;
      if (current === generation) {
        if (failed && (++failures >= 5 || probing)) {
          until = now()+30000;
          generation++;
        } else if (!failed) {
          until = failures = 0;
        }
        probing = false;
      }
    }
  }
  return { run, wait };
}
module.exports = { observe, latency, circuit, github: circuit("githubApi"), groq: circuit("groqApi") };
