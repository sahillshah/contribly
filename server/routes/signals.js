const router = require("express").Router();
const { githubApi, runWithConcurrency } = require("../services/githubClient");
const { getOrSet } = require("../services/cacheService");
const { responseStats } = require("./studio");
const valid = (s) =>
  /^[a-z0-9-]{1,39}\/[\w.-]{1,100}$/i.test(s) &&
  !s.split("/")[1].startsWith("..") &&
  !s.endsWith("/.");
const read = async (path, params) =>
  (await githubApi.get(path, { params })).data;
const link = (i) => ({
  title: i.title,
  url: i.html_url,
  number: i.number,
  updated: i.updated_at,
  repo: i.repository_url?.split("/").slice(-2).join("/"),
});
function summarize(meta, pulls, threads, now = Date.now()) {
  const days = meta.pushed_at
    ? Math.max(0, Math.floor((now - Date.parse(meta.pushed_at)) / 86400000))
    : null;
  const stats = responseStats(threads);
  const merged = pulls?.filter((p) => p.merged_at) || [];
  const rate = pulls?.length
    ? Math.round((100 * merged.length) / pulls.length)
    : null;
  return {
    repo: meta.full_name,
    stars: meta.stargazers_count,
    days,
    activity: meta.archived
      ? "Archived"
      : days === null
        ? "Unknown"
        : days > 180
          ? "Dormant"
          : days > 60
            ? "Quiet"
            : "Recent push",
    ...stats,
    merged: merged.length,
    sample: pulls?.length ?? null,
    rate,
    activityScore: stats.threads
      ? Math.round((100 * stats.replies) / stats.threads)
      : null,
    examples: merged.map(link),
  };
}
async function signals(repo, refresh = false) {
  const root = "/repos/" + repo;
  return getOrSet(
    "signals:" + repo,
    900,
    async () => {
      const [meta, pulls, issues] = await Promise.all([
        read(root),
        read(root + "/pulls", {
          state: "closed",
          sort: "updated",
          per_page: 50,
        }).catch(() => null),
        read(root + "/issues", {
          state: "all",
          per_page: 30,
          sort: "created",
        }).catch(() => []),
      ]);
      if (meta.private)
        throw Object.assign(Error("Public repositories only"), {
          statusCode: 404,
        });
      const threads = await runWithConcurrency(
        issues.filter((i) => !i.pull_request).slice(0, 8),
        2,
        async (issue) => ({
          issue,
          comments: issue.comments
            ? await read(root + "/issues/" + issue.number + "/comments", {
                per_page: 50,
              }).catch(() => null)
            : [],
        }),
      );
      return summarize(meta, pulls, threads);
    },
    refresh,
  );
}
function similar(title, candidates) {
  const tokens = (t) =>
    new Set(
      t
        .toLowerCase()
        .match(/[\p{L}\d+#]{3,}/gu)
        ?.filter(
          (w) =>
            ![
              "fix",
              "with",
              "from",
              "the",
              "and",
              "for",
              "when",
              "not",
              "this",
              "bug",
              "add",
            ].includes(w),
        ) || [],
    );
  const target = tokens(title);
  return candidates
    .map((i) => ({
      ...i,
      overlap: [...tokens(i.title)].filter((w) => target.has(w)).length,
    }))
    .filter((i) => i.overlap)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 5);
}
router.get("/repo/:owner/:repo", async (req, res) => {
  const repo = req.params.owner + "/" + req.params.repo;
  if (!valid(repo)) return res.sendStatus(400);
  const { examples, ...data } = await signals(repo);
  res.json({ success: true, data });
});
router.get("/issue/:owner/:repo/:num", async (req, res) => {
  const { owner, repo, num } = req.params,
    name = owner + "/" + repo;
  if (!valid(name) || !/^\d{1,12}$/.test(num)) return res.sendStatus(400);
  const { examples, ...data } = await signals(name);
  const issue = await getOrSet("title:" + name + ":" + num, 900, () =>
    read("/repos/" + name + "/issues/" + num),
  );
  const terms = issue.title
    .match(/[a-z0-9]{4,}/gi)
    ?.slice(0, 3)
    .join(" ");
  const closed = terms
    ? await getOrSet("solved:" + name + ":" + num, 1800, async () =>
        (
          await read("/search/issues", {
            q: "repo:" + name + " is:issue is:closed reason:completed " + terms,
            per_page: 8,
          })
        ).items.map(link),
      ).catch(() => [])
    : [];
  res.json({
    success: true,
    data: {
      ...data,
      related: similar(issue.title, [
        ...examples,
        ...closed.filter((i) => i.number !== +num),
      ]),
    },
  });
});
const searches = {
  bounties: "label:bounty",
  internships: "internship in:title",
  hacktoberfest: "label:hacktoberfest",
  mentoring: 'label:"good first issue"',
};
router.get("/opportunities/:kind", async (req, res) => {
  const kind = req.params.kind;
  if (!Object.hasOwn(searches, kind)) return res.sendStatus(400);
  const data = await getOrSet("opp:" + kind, 600, async () =>
    (
      await read("/search/issues", {
        q: "is:open is:issue archived:false is:public " + searches[kind],
        sort: "updated",
        per_page: 25,
      })
    ).items.map(link),
  );
  res.json({ success: true, data });
});
router.get("/portfolio/:user", async (req, res) => {
  const user = req.params.user;
  if (!/^[a-z0-9-]{1,39}$/i.test(user)) return res.sendStatus(400);
  const data = await getOrSet("portfolio:" + user, 600, async () => {
    if (process.env.GITHUB_TOKEN) {
      try {
        const { data } = await githubApi.post("/graphql", {
          query:
            "query($q:String!){search(type:ISSUE,query:$q,first:30){nodes{... on PullRequest{title url number mergedAt repository{nameWithOwner isPrivate} author{login}}}}}",
          variables: {
            q:
              "is:public is:pr is:merged author:" + user + " sort:updated-desc",
          },
        });
        if (data.data?.search?.nodes)
          return data.data.search.nodes
            .filter(
              (p) =>
                p.mergedAt &&
                !p.repository.isPrivate &&
                p.author?.login.toLowerCase() === user.toLowerCase(),
            )
            .map((p) => ({
              title: p.title,
              url: p.url,
              repo: p.repository.nameWithOwner,
              updated: p.mergedAt,
            }));
      } catch {}
    }
    return (
      await read("/search/issues", {
        q: "is:public is:pr is:merged author:" + user,
        per_page: 30,
        sort: "updated",
      })
    ).items
      .filter((p) => p.user.login.toLowerCase() === user.toLowerCase())
      .map(link);
  });
  res.json({ success: true, data });
});
router.get("/open/:owner/:repo/:num", async (req, res) => {
  const { owner, repo, num } = req.params,
    name = owner + "/" + repo;
  if (!valid(name) || !/^\d{1,12}$/.test(num)) return res.sendStatus(400);
  const i = await read("/repos/" + name + "/issues/" + num);
  if (i.pull_request || i.state !== "open")
    return res.status(400).json({ message: "Choose an open GitHub issue." });
  const x = require("../services/issueQualityService").evaluateIssue({
    id: i.id,
    repo: name,
    repository: { name },
    url: i.html_url,
    num: i.number,
    lang: "Unspecified",
    guest: true,
    labels: i.labels.map((l) => l.name),
    title: i.title,
    description: (i.body || "").slice(0, 5000),
    comments: i.comments,
    updatedAt: i.updated_at,
    level: "Unknown",
    isUnassigned: !i.assignees.length,
  });
  res.json({ success: true, data: x });
});
module.exports = router;
module.exports.summarize = summarize;
module.exports.similar = similar;
