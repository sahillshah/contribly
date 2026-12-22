const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../server");
const { responseStats } = require("../routes/studio");
const { evidenceFor } = require("../services/manifestService");
const { githubApi } = require("../services/githubClient");
const { parseRepository } = require("../services/issueUnderstandingService");
test("response time excludes author and bots, and reports the sample size", () => {
  const issue = { created_at: "2026-01-01T00:00:00Z", user: { login: "s" } };
  const comment = (hour, login = "m", type = "User") => ({
    created_at: "2026-01-01T0" + hour + ":00:00Z",
    user: { login, type },
    author_association: "MEMBER",
  });
  const rows = [
    [comment(1, "s"), comment(2, "b", "Bot"), comment(4)],
    [comment(8)],
    [],
    null,
  ].map((comments) => ({ comments, issue }));
  assert.deepEqual(responseStats(rows), { threads: 3, replies: 2, median: 6 });
  assert.equal(responseStats([]).median, null);
});
test("manifest scan records file evidence and ignores commented lines", async () => {
  const data = await evidenceFor("python", "user/test", async (path) =>
    path === "requirements.txt"
      ? { path, content: "# flask\ndjango>=5\npytest" }
      : null,
  );
  assert.deepEqual(data.technologies, ["django", "pytest"]);
  assert.equal(
    data.technologyEvidence[0].evidence[0].packageJsonPath,
    "requirements.txt",
  );
});
test("repository context accepts owner/repo URLs", () => {
  assert.deepEqual(parseRepository("https://github.com/vitejs/vite"), {
    owner: "vitejs",
    repo: "vite",
  });
  assert.equal(parseRepository("https://github.com/vitejs/vite/issues"), null);
});
test("snapshot uses real repository links and distinct issue IDs", () => {
  const rows = require("../../client/src/snapshot.json");
  assert.equal(new Set(rows.map((x) => x.id)).size, rows.length);
  for (const row of rows) {
    assert.equal(
      row.url,
      "https://github.com/" + row.repo + "/issues/" + row.num,
    );
    assert.ok(row.snapshot);
  }
});
test("source browser, organization list and workspace auth gate", async (t) => {
  t.mock.method(githubApi, "get", async (path) => ({
    data: path.endsWith("contents/")
      ? [{ name: "src", path: "src", type: "dir" }]
      : path.endsWith("contents/file.js")
        ? { content: Buffer.from("hello").toString("base64"), size: 5 }
        : path.endsWith("/issues")
          ? []
          : { full_name: "org/test" },
  }));
  const s = app.listen(0, "127.0.0.1");
  t.after(() => s.close());
  await new Promise((r) => s.once("listening", r));
  const get = (path) =>
    fetch("http://127.0.0.1:" + s.address().port + "/api/" + path);
  const list = await (await get("studio/repo/org/test")).json();
  assert.equal(list.data.files[0].name, "src");
  assert.equal(
    (await (await get("studio/repo/org/test?path=file.js")).json()).data.text,
    "hello",
  );
  assert.equal((await get("studio/repo/org/test?path=..")).status, 400);
  assert.ok(
    (await (await get("studio/organizations")).json()).data.python.length,
  );
  assert.equal((await get("auth/workspace")).status, 401);
});
