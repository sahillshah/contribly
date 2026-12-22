const test = require("node:test");
const assert = require("node:assert/strict");
const jobs = require("../services/automation");
const mail = require("nodemailer");
const { parse } = require("../services/calendar");
const issue = {
  id: 17,
  number: 1,
  repository_url: "https://api.github.com/repos/example/lib",
  html_url: "https://github.com/example/lib/issues/1",
  title: "Fix layout",
  labels: [],
  comments: 0,
};
const db = () => ({
  board: {
    1: {
      issue: { id: 1, repo: "example/lib" },
      pr: "https://github.com/example/lib/pull/8",
      stage: "Working",
    },
  },
  watches: ["layout", "example/lib"],
});
const api = {
  get: async (path) => ({
    data: path === "/search/issues" ? { items: [issue] } : { merged: true },
  }),
};
test("calendar preserves zero and singular days and sorts them", () => {
  const cell = (n, t) =>
    '<td data-date="2026-01-0' +
    n +
    '" id="day' +
    n +
    '" data-level="1"><tool-tip for="day' +
    n +
    '">' +
    t +
    " on January";
  assert.deepEqual(
    parse(cell(2, "1 contribution") + cell(1, "No contributions"), 2026).map(
      (d) => d.count,
    ),
    [0, 1],
  );
  assert.throws(() => parse("", 2026));
});
test("background watches deduplicate and PR updates are idempotent", async () => {
  const data = db();
  assert.equal((await jobs.scan(data, api)).news.length, 2);
  assert.equal(data.board[1].stage, "Merged");
  assert.equal(data.alerts.length, 1);
  assert.equal((await jobs.scan(data, api)).news.length, 0);
  assert.match(jobs.query("example/lib"), /repo:example\/lib/);
  assert.match(jobs.query("Go"), /language:Go/);
});
test("mail digest contains links and excludes notes", async () => {
  const data = db();
  data.board[1].notes = "private note";
  const { news } = await jobs.scan(data, api);
  const result = await jobs.digest(
    "fixture@example.invalid",
    news,
    mail.createTransport({ jsonTransport: true }),
  );
  const msg = JSON.parse(result.message);
  assert.match(msg.text, /pull\/8/);
  assert.doesNotMatch(msg.text, /private note/);
});
test("recommendation and prediction leave out the selected issue", async () => {
  const { personal, forecast } = await import("../../client/src/ranking.js");
  const x = { lang: "Go", repo: "a/b", id: 1 };
  assert.ok(
    personal(x, [{ ...x, id: 2 }]) > personal(x, [{ lang: "CSS", id: 3 }]),
  );
  const rows = Array.from({ length: 6 }, (_, i) => ({
    issue: { ...x, id: i + 1 },
    pr: "link",
    stage: "Merged",
  }));
  assert.equal(forecast(x, rows.slice(0, 5)), null);
  assert.equal(forecast(x, rows).n, 5);
  assert.ok(forecast(x, rows).percent > 50);
});
test("all three GSoC seasons contain organization and mentor records", () => {
  const data = require("../../client/src/gsoc.json");
  for (const year of ["2024", "2025", "2026"]) {
    const list = Object.values(data[year]);
    assert.ok(list.length > 150);
    assert.ok(
      list.flatMap((o) => o.projects).filter((p) => p[1].length).length > 900,
    );
  }
});
test("model adapter quotes review input and returns Ollama output with mocked transport", async (t) => {
  const axios = require("axios");
  const app = require("../server");
  process.env.OLLAMA_MODEL = "fixture";
  process.env.GROQ_API_KEY = "";
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.close();
    delete process.env.OLLAMA_MODEL;
  });
  t.mock.method(axios, "post", async (url, data) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    assert.equal(JSON.parse(data.messages[1].content).issue, "+ change");
    return { data: { message: { content: "Review output" } } };
  });
  const response = await fetch(
    "http://127.0.0.1:" + server.address().port + "/api/studio/ask",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "Review diff", context: "+ change" }),
    },
  );
  assert.equal((await response.json()).data, "Review output");
});
