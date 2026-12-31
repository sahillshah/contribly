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
test("shared failures allow independent retries", async () => {
  let calls = 0;
  const fail = () => getOrSet("reject", 10, async () => {
    calls++;
    throw Error("offline");
  });
  await Promise.all([assert.rejects(fail(), /offline/), assert.rejects(fail(), /offline/)]);
  assert.equal(calls, 1);
  assert.deepEqual(await Promise.all([
    getOrSet("reject", 10, () => 44),
    getOrSet("other", 10, () => 2),
  ]), [44, 2]);
});
test("failed refresh preserves cached data", async () => {
  await getOrSet("saved", 60, () => "old");
  await assert.rejects(getOrSet("saved", 60, () => {
    throw Error("offline");
  }, true), /offline/);
  assert.equal(await getOrSet("saved", 60, () => "unexpected"), "old");
});
test("difficulty accepts numeric strings and defaults invalid scores to neutral", () => {
  for (const [level, expected] of Object.entries({
    beginner: 100, intermediate: 25, advanced: 25, all: 69,
  })) {
    assert.equal(calculateDifficultyFit(0, level), expected);
    assert.equal(calculateDifficultyFit("0", level), expected);
  }
  assert.equal(calculateDifficultyFit(" 35 ", "beginner"), 65);
  for (const value of [undefined, null, "", " ", "invalid", NaN, Infinity]) {
    assert.equal(calculateDifficultyFit(value, "beginner"), 50);
  }
});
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
const fork = { name: "fork", fork: true, language: "Python" };
function stub(t, repositories = [fork]) {
  let calls = 0;
  t.mock.method(githubApi, "get", async (path, opt) => {
    if (/^\/users\/(demo|alice|mixed|forks)$/.test(path))
      return { data: { login: path.split("/")[2], followers: ++calls } };
    if (path.endsWith("/repos"))
      return { data: repositories };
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
    if (path === "/repos/mixed/original/commits") return { data: [] };
    if (path.includes("/contents/")) return { data: {} };
    throw Error("Unexpected path " + path);
  });
  return () => calls;
}
test("fork-only accounts receive no language credit", async (t) => {
  stub(t);
  const a = await analyzeGitHubProfile("forks", { forceRefresh: true });
  assert.equal(a.repositories.analyzed, 0);
  assert.equal(a.repositories.forksExcluded, 1);
  for (const key of ["skills", "skillConfidence", "skillProficiency", "languageAnalysis", "repositoryAnalysis"]) {
    assert.deepEqual(a[key], []);
  }
});
test("original repositories still contribute alongside forks", async (t) => {
  stub(t, [fork, {
    name: "original", full_name: "mixed/original", owner: { login: "mixed" },
    fork: false, language: "Go",
  }]);
  const result = await analyzeGitHubProfile("mixed", { forceRefresh: true });
  assert.deepEqual(result.skills, ["go"]);
  assert.equal(result.repositories.analyzed, 1);
  assert.equal(result.repositories.forksExcluded, 1);
});
test("concurrent profile misses and refreshes each fetch once and update the cache", async (t) => {
  const calls = stub(t);
  const read = (forceRefresh = false) => analyzeGitHubProfile("alice", { forceRefresh });
  const first = await Promise.all([read(), read()]);
  assert.deepEqual(first.map(r => r.profile.followers), [1, 1]);
  const next = await Promise.all([read(true), read(true), read()]);
  assert.deepEqual(next.map(r => r.profile.followers), [2, 2, 2]);
  assert.equal((await read()).profile.followers, 2);
  assert.equal(calls(), 2);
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

test("latest discovery requests updated order and retains the original fetch time", async (t) => {
  const { searchIssues } = require("../services/githubService");
  let calls = 0;
  t.mock.method(githubApi, "get", async (path, options) => {
    assert.equal(path, "/search/issues");
    assert.equal(options.params.sort, "updated");
    assert.equal(options.params.order, "desc");
    calls++;
    return { data: { items: [], total_count: 0 } };
  });
  const args = { mode: "latest", language: "zig", experienceLevel: "advanced" };
  const first = await searchIssues(args);
  const cached = await searchIssues(args);
  assert.ok(Number.isFinite(Date.parse(first.fetchedAt)));
  assert.equal(cached.fetchedAt, first.fetchedAt);
  assert.equal(calls, 1);
});

test("language qualifiers handle all languages, custom names and scoped searches", async t => {
  const {searchIssues} = require("../services/githubService");
  const calls = [];
  t.mock.method(githubApi, "get", async (_, options) => {
    calls.push(options.params.q);
    return {data:{items:[], total_count:0}};
  });
  for (const language of ["All","C++","C#","Visual Basic .NET","Crystal"]) {
    await searchIssues({mode:"latest",language,page:8});
  }
  assert.doesNotMatch(calls[0], /language:/);
  assert.match(calls[1], /language:c\+\+/);
  assert.match(calls[2], /language:c#/);
  assert.match(calls[3], /language:"visual basic \.net"/);
  assert.match(calls[4], /language:crystal/);
  await searchIssues({mode:"gsoc", language:"Kotlin"});
  assert.match(calls.at(-1), /language:kotlin/);
  await searchIssues({target:"sample/project", language:"Swift"});
  assert.match(calls.at(-1), /repo:sample\/project.*language:swift/);
  await searchIssues({mode:"popular", language:"All",page:7});
  assert.doesNotMatch(calls.slice(-2).join(" "), /language:/);
  const before = calls.length;
  await assert.rejects(searchIssues({language:"Java repo:sample/project"}), {statusCode:422});
  assert.equal(calls.length,before);
});
