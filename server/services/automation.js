const { githubApi } = require("./githubClient");
const mail = require("nodemailer");
const mongoose = require("mongoose");
const {
  SMTP_HOST,
  SMTP_PORT = "465",
  SMTP_USER,
  SMTP_PASS,
  SMTP_FROM,
} = process.env;
const transport =
  SMTP_HOST &&
  SMTP_FROM &&
  mail.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: SMTP_PORT === "465",
    requireTLS: true,
    connectionTimeout: 15000,
    ...(SMTP_USER ? { auth: { user: SMTP_USER, pass: SMTP_PASS } } : {}),
  });
const prefs = mongoose.model(
  "Subscription",
  new mongoose.Schema({
    _id: String,
    email: String,
    weekly: Boolean,
    reported: Date,
    discord: Boolean,
    last: Date,
    status: String,
  }),
);
function query(w) {
  const term = w.trim().replace(/["\r\n]/g, " ");
  const selector = /^[\w-]+\/[\w.-]+$/.test(term)
    ? "repo:" + term
    : /^(javascript|typescript|python|rust|go|java|ruby|c\+\+|c#|kotlin|swift|php|css|html|c)$/i.test(
          term,
        )
      ? "language:" + term
      : '"' + term + '" in:title';
  return "is:issue is:open is:public archived:false no:assignee " + selector;
}
async function scan(db, api = githubApi, offset = 0) {
  const news = [],
    warnings = [];
  const rotate = (list, size) =>
    list.length <= size
      ? list
      : Array.from(
          { length: size },
          (_, i) => list[(offset * size + i) % list.length],
        );
  for (const row of rotate(
    Object.values(db.board || {}).filter((r) => r?.pr),
    10,
  )) {
    if (typeof row.pr !== "string" || typeof row.issue?.repo !== "string") {
      warnings.push("PR");
      continue;
    }
    const link = row.pr
      .trim()
      .match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/pull\/(\d+)\/?$/);
    if (
      !link ||
      link[1].toLowerCase() !== row.issue.repo.toLowerCase() ||
      link[1].split("/").includes("..")
    )
      continue;
    try {
      const { data: p } = await api.get(
        "/repos/" + link[1] + "/pulls/" + link[2],
      );
      const state = p.merged
        ? "Merged"
        : p.state === "closed"
          ? "Closed"
          : "PR submitted";
      if (row.stage !== state) {
        row.stage = state;
        news.push(state + " · " + row.pr.trim());
      }
    } catch {
      warnings.push("PR");
    }
  }
  const seen = new Set(db.seen || []);
  for (const w of rotate(db.watches || [], 5)) {
    try {
      const { data } = await api.get("/search/issues", {
        params: {
          q: query(w.slice(0, 50)),
          per_page: 5,
          sort: "created",
          order: "desc",
        },
      });
      for (const i of data.items) {
        if (seen.has(i.id) || i.pull_request) continue;
        const repo = i.repository_url.split("/").slice(-2).join("/");
        const labels = i.labels.map((l) => l.name);
        const issue = {
          id: i.id,
          repo,
          repository: { name: repo },
          num: i.number,
          title: i.title,
          url: i.html_url,
          description: (i.body || "").slice(0, 1200),
          updatedAt: i.updated_at,
          labels,
          tag: labels[0],
          level: "Unknown",
          comments: i.comments,
          lang: "Unspecified",
          guest: true,
          unscored: true,
          quality: { score: 0 },
          score: 0,
        };
        db.alerts = [issue, ...(db.alerts || [])].slice(0, 25);
        seen.add(i.id);
        news.push("New issue · " + issue.url);
      }
    } catch {
      warnings.push("search");
    }
  }
  db.seen = [...seen].slice(-500);
  return { news, warnings };
}
async function digest(to, news, mailer = transport) {
  return mailer.sendMail({
    from: SMTP_FROM,
    to,
    subject: "Contribly · " + news.length + " updates",
    text: news.join("\n") + "\n\nManage alerts in Contribly → Notifications.",
  });
}
function start(library) {
  let busy = false;
  async function tick() {
    if (busy || mongoose.connection.readyState !== 1) return;
    busy = true;
    try {
      for await (const sub of prefs.find().cursor()) {
        let status = "Up to date";
        try {
          const row = await library.findById(sub._id).lean();
          if (!row) status = "Waiting for workspace upload";
          else {
            const db = JSON.parse(row.payload);
            if (
              sub.weekly &&
              sub.email &&
              sub.reported &&
              Date.now() - sub.reported.getTime() > 7 * 86400000
            ) {
              const cards = Object.values(db.board || {}),
                completed = cards.filter((c) => c.stage === "Merged").length;
              try {
                await transport.sendMail({
                  from: SMTP_FROM,
                  to: sub.email,
                  subject: "Contribly weekly summary",
                  text: [
                    cards.length + " tracked contributions",
                    completed + " merged",
                    Object.keys(db.saved || {}).length + " saved issues",
                    (db.alerts || []).length + " inbox items",
                    "Manage delivery in Notifications.",
                  ].join("\n"),
                });
                await prefs.updateOne(
                  { _id: sub._id },
                  { $set: { reported: new Date() } },
                );
              } catch {
                status = "Weekly report failed";
              }
            }
            const { news, warnings } = await scan(
              db,
              githubApi,
              Math.floor(Date.now() / 900000),
            );
            if (warnings.length) status = "Some GitHub checks failed";
            if (news.length) {
              const payload = JSON.stringify(db);
              if (Buffer.byteLength(payload) > 750000) throw Error();
              const result = await library.updateOne(
                { _id: row._id, version: row.version },
                {
                  $set: { payload, updatedAt: new Date() },
                  $inc: { version: 1 },
                },
              );
              if (
                result.modifiedCount &&
                sub.discord &&
                sub._id === process.env.DISCORD_OWNER_ID &&
                /^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(
                  process.env.DISCORD_WEBHOOK_URL || "",
                )
              ) {
                try {
                  const response = await fetch(
                    process.env.DISCORD_WEBHOOK_URL,
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        content: news.join("\n").slice(0, 1900),
                        allowed_mentions: { parse: [] },
                      }),
                      signal: AbortSignal.timeout(8000),
                    },
                  );
                  if (!response.ok) throw Error();
                } catch {
                  status = "Discord delivery failed";
                }
              }
              if (!result.modifiedCount) status = "Changes pending next check";
              else if (
                sub.email &&
                (await prefs.exists({ _id: sub._id, email: sub.email }))
              ) {
                try {
                  await digest(sub.email, news);
                } catch {
                  status = "Saved updates, email delivery failed";
                }
              }
            }
          }
        } catch {
          status = "Check failed, review workspace and quota";
        }
        await prefs.updateOne(
          { _id: sub._id },
          { $set: { last: new Date(), status } },
        );
      }
    } finally {
      busy = false;
    }
  }
  if (process.env.MONGODB_URI || process.env.MONGO_URI) {
    const infra = require("./infra");
    const schedule = infra.scheduler(tick);
    let last = 0;
    infra.enqueue = async () => {
      if (Date.now() - last > 60000) {
        last = Date.now();
        await schedule();
      }
    };
    setInterval(
      () => schedule().catch(() => console.warn("Alert check failed")),
      900000,
    ).unref();
  }
  return tick;
}
module.exports = {
  prefs,
  scan,
  digest,
  start,
  query,
  mailEnabled: !!transport,
};
