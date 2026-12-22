const { createHmac, timingSafeEqual } = require("node:crypto");
const url = process.env.REDIS_URL;
const metrics = {
  requests: 0,
  failures: 0,
  totalMs: 0,
  remaining: null,
  reset: null,
};
const log = (event, info = {}) =>
  console.warn(
    JSON.stringify({ time: new Date().toISOString(), event, ...info }),
  );
let client;
if (url) {
  client = require("redis").createClient({ url, disableOfflineQueue: true });
  client.on("error", () => log("redis-unavailable"));
  client.connect().catch(() => log("redis-connect-failed"));
}
async function cached(key, ttl, read, refresh) {
  if (!client?.isReady || !key.startsWith("signals:")) return read();
  const k = "contribly:v1:" + key;
  if (!refresh) {
    const data = await client.get(k).catch(() => null);
    if (data) return JSON.parse(data);
  }
  const value = await read();
  await client
    .set(k, JSON.stringify(value), { EX: ttl })
    .catch(() => log("cache-write-failed"));
  return value;
}
function scheduler(tick) {
  if (!url) return () => tick();
  const {
    Worker,
    Queue,
    RedisConnection,
    createNodeRedisClient,
  } = require("bullmq");
  RedisConnection.clientFactory = () =>
    createNodeRedisClient(require("redis").createClient({ url }));
  const options = { connection: {} };
  const queue = new Queue("contribly-checks", options);
  const worker = new Worker("contribly-checks", async () => tick(), options);
  for (const instance of [queue, worker])
    instance.on("error", () => log("queue-error"));
  worker.on("failed", () => log("job-failed"));
  return () =>
    queue.add(
      "subscriptions",
      {},
      {
        jobId: "scan-" + Math.floor(Date.now() / 60000),
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    );
}
function signed(body, signature, secret) {
  if (
    !secret ||
    !Buffer.isBuffer(body) ||
    !/^sha256=[a-f0-9]{64}$/.test(signature || "")
  )
    return false;
  return timingSafeEqual(
    createHmac("sha256", secret).update(body).digest(),
    Buffer.from(signature.slice(7), "hex"),
  );
}
function install(app) {
  app.use("/api", (req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      metrics.requests++;
      metrics.totalMs += Date.now() - start;
      if (res.statusCode >= 500) {
        metrics.failures++;
        log("api-error", { route: req.route?.path, status: res.statusCode });
      }
    });
    next();
  });
  app.get("/api/status", (req, res) =>
    res.json({
      success: true,
      data: {
        ...metrics,
        meanMs: Math.round(metrics.totalMs / Math.max(1, metrics.requests)),
        redis: !!client?.isReady,
      },
    }),
  );
  app.post(
    "/api/hooks/github",
    require("express").raw({ type: "application/json", limit: "2mb" }),
    async (req, res) => {
      if (
        !signed(
          req.body,
          req.get("x-hub-signature-256"),
          process.env.GITHUB_WEBHOOK_SECRET,
        )
      )
        return res.sendStatus(403);
      const payload = JSON.parse(req.body.toString());
      const repo = payload.repository?.full_name;
      if (!repo || payload.repository.private) return res.sendStatus(204);
      const cache = require("./cacheService");
      const number = payload.issue?.number || payload.pull_request?.number;
      await cache.del("signals:" + repo);
      if (client?.isReady) await client.del("contribly:v1:signals:" + repo);
      if (number)
        await cache.del("availability:/repos/" + repo + "/issues/" + number);
      if (number && module.exports.enqueue) await module.exports.enqueue();
      res.sendStatus(202);
    },
  );
}
module.exports = { install, metrics, log, signed, cached, scheduler };
