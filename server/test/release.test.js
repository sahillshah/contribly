const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../server");
const { githubApi } = require("../services/githubClient");
const { getOrSet } = require("../services/cacheService");
const { calculateDifficultyFit } = require("../services/githubService");
const { rank } = require("../services/ranking");
const { assess } = require("../routes/work");
const { analyzeGitHubProfile } = require("../services/githubProfileService");
test("dedup concurrent loads", async () => {
  let calls = 0;
  const get = () => getOrSet("test", 15, async () => ++calls);
  assert.deepEqual(await Promise.all([get(), get(), get()]), [1, 1, 1]);
});
test("retry after rejected load", async () => {
  await assert.rejects(
    getOrSet("reject", 10, async () => {
      throw Error("offline");
    }),
  );
  assert.equal(await getOrSet("reject", 10, () => 44), 44);
});
test("zero difficulty is easiest", () =>
  assert.equal(calculateDifficultyFit(0, "beginner"), 100));
test("unmatched skills limit score", () =>
  assert.equal(
    rank({ score: 0, detectedSkills: ["js"] }, 100, 100, 100, true).score,
    39,
  ));
test("required skill gap limits otherwise high score", () =>
  assert.equal(
    rank(
      {
        score: 90,
        detectedSkills: ["ts", "js"],
        matchedSkills: ["js"],
        requiredSkills: ["ts"],
        missingSkills: ["ts"],
      },
      100,
      100,
      100,
      true,
    ).score,
    59,
  ));
test("unknown skills are not strong evidence", () =>
  assert.equal(rank({ score: 50 }, 100, 100, 100, true).score, 60));
test("check availability distinguishes claims from assignment", () => {
  assert.match(
    assess({ state: "open" }, [{ body: "Please assign me" }], [], null).status,
    /Possible/,
  );
  assert.equal(
    assess({ state: "open", assignees: [{ login: "a" }] }, [], [], null).status,
    "Assigned",
  );
  assert.equal(assess({ state: "open" }, null, null, null).pr, null);
});
function stub(t) {
  let followers = 1;
  t.mock.method(githubApi, "get", async (path, opt) => {
    if (path === "/users/demo") return { data: { login: "demo", followers } };
    if (path.endsWith("/repos"))
      return { data: [{ name: "fork", fork: true, language: "Python" }] };
    if (path === "/search/issues") {
      const items = opt.params.q.includes("author:")
        ? []
        : [
            {
              id: 42,
              title: "Fix React keyboard focus in dropdown",
              body: "React and JavaScript keyboard events lose focus. Expected focus on input after closing dialog.",
              repository_url: "https://api.github.com/repos/org/project",
              html_url: "https://github.com/org/project/issues/42",
              labels: [{ name: "bug" }],
              comments: 4,
              user: { login: "user" },
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ];
      return { data: { items, total_count: items.length } };
    }
    if (path === "/repos/org/project")
      return {
        data: {
          full_name: "org/project",
          pushed_at: new Date().toISOString(),
          stargazers_count: 100,
        },
      };
    if (path.endsWith("/pulls/11"))
      return { data: { merged: true, title: "Fix" } };
    if (path.endsWith("/issues/42"))
      return { data: { state: "open", assignees: [] } };
    if (path.includes("comments?") || path.includes("timeline?"))
      return { data: [] };
    if (path.includes("/contents/")) return { data: {} };
    throw Error("Unexpected path " + path);
  });
  return () => followers++;
}
test("fork-only accounts receive no language credit", async (t) => {
  stub(t);
  const a = await analyzeGitHubProfile("demo", { forceRefresh: true });
  assert.equal(a.repositories.analyzed, 0);
  assert.ok(!a.skills.includes("python"));
});
test("forced refresh updates the next cached profile", async (t) => {
  const inc = stub(t);
  await analyzeGitHubProfile("demo", { forceRefresh: true });
  inc();
  await analyzeGitHubProfile("demo", { forceRefresh: true });
  assert.equal((await analyzeGitHubProfile("demo")).profile.followers, 2);
});
test("Express profile, discovery, availability, PR status and auth rejection", async (t) => {
  stub(t);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise((r) => server.once("listening", r));
  const get = (p) =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/" + p);
  const data = async (p) => {
    const r = await get(p);
    assert.equal(r.status, 200);
    return (await r.json()).data;
  };
  assert.equal(
    (await data("developers/github/demo")).analysis.repositories.analyzed,
    0,
  );
  const feed = await data("github/issues?mode=latest&skills=react");
  assert.equal(feed.issues.length, 1);
  assert.ok(Number.isFinite(feed.issues[0].contributionScore));
  assert.equal((await data("work/org/project/pulls/11")).state, "Merged");
  assert.equal((await data("work/org/project/issues/42")).pr, false);
  assert.equal((await get("auth/callback?state=wrong")).status, 400);
  assert.equal((await get("work/org/project/issues/abc")).status, 400);
});
test(
  "combined build serves HTML and JavaScript from the same origin",
  {
    skip: !require("fs").existsSync(
      __dirname + "/../../client/dist/index.html",
    ),
  },
  async (t) => {
    const s = app.listen(0, "127.0.0.1");
    t.after(() => s.close());
    await new Promise((r) => s.once("listening", r));
    const origin = "http://127.0.0.1:" + s.address().port;
    const html = await (await fetch(origin)).text();
    const js = html.match(/src="(\/assets\/[^"]+\.js)"/);
    assert.ok(js);
    const r = await fetch(origin + js[1], { headers: { origin } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type"), /javascript/);
  },
);
