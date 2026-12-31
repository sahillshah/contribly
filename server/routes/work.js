const router = require("express").Router();
const { githubApi } = require("../services/githubClient");
const { getOrSet } = require("../services/cacheService");
function valid(req, res, next) {
  const { owner, repo, num } = req.params;
  if (
    !/^[a-zA-Z0-9-]{1,39}$/.test(owner) ||
    !/^([a-zA-Z0-9_-]|\.(?!\.)){1,100}$/.test(repo) ||
    repo === "." ||
    !/^\d{1,12}$/.test(num)
  )
    return res
      .status(400)
      .json({ success: false, message: "Invalid GitHub issue or PR." });
  req.basePath = "/repos/" + owner + "/" + repo;
  next();
}
function assignmentSignal(policy) {
  if (!policy) return "Unknown";
  if (/\b(?:do not|don't|never|must not|cannot|can't)\b.*\bwithout (?:being assigned|assignment)\b/i.test(policy))
    return "Likely required";
  if (/\b(?:no assignment|assignment is (?:optional|not required)|(?:do not|don't) need to be assigned)\b/i.test(policy))
    return "May be optional";
  if (/\b(?:must|required|wait for|be assigned before|assignment before)\b/i.test(policy))
    return "Likely required";
  if (/\b(?:can|may)\b.*\bwithout (?:being assigned|assignment)\b/i.test(policy))
    return "May be optional";
  return "Check guidelines";
}
function assess(issue, comments, events, guide) {
  const claims = comments?.filter((c) =>
    /\b(assign me|assign this to me|i(?:'d like to| am| will) work on|can i (?:take|work on))\b/i.test(
      c.body || "",
    ),
  ).length;
  const people = comments
    ? new Set(
        comments
          .filter((c) =>
            /assign me|assign this to me|work on|can i take/i.test(
              c.body || "",
            ),
          )
          .map((c) => c.user?.login)
          .filter(Boolean),
      ).size
    : null;
  const pr = events?.some(
    (e) => e.source?.issue?.pull_request && e.source.issue.state === "open",
  );
  const policy = guide?.match(
    /[^.\n]{0,65}\b(?:assigned|assignment|claim an issue)\b[^.\n]{0,85}/i,
  )?.[0];
  return {
    status:
      issue.state !== "open"
        ? "Closed"
        : issue.assignees?.length
          ? "Assigned"
          : pr
            ? "Open PR referenced"
            : claims
              ? "Possible contributor interest"
              : "Unassigned · confirm with maintainer",
    assignees: (issue.assignees || []).map((u) => u.login),
    people,
    assignment: assignmentSignal(policy),
    claims: claims ?? null,
    pr: pr ?? null,
    policy: policy || null,
    checked: new Date().toISOString(),
  };
}
router.get("/:owner/:repo/issues/:num", valid, async (req, res) => {
  const root = req.basePath,
    path = root + "/issues/" + req.params.num;
  const data = await getOrSet("availability:" + path, 120, async () => {
    const read = async (p) => (await githubApi.get(p)).data;
    const optional = (p) => read(p).catch(() => null);
    const [issue, comments, events, file] = await Promise.all([
      read(path),
      optional(path + "/comments?per_page=100"),
      optional(path + "/timeline?per_page=100"),
      getOrSet(
        "guide:" + root,
        3600,
        async () =>
          (await optional(root + "/contents/CONTRIBUTING.md")) ||
          (await optional(root + "/contents/.github/CONTRIBUTING.md")) ||
          {},
      ),
    ]);
    return assess(
      issue,
      comments,
      events,
      file?.content ? Buffer.from(file.content, "base64").toString("utf8") : "",
    );
  });
  res.json({ success: true, data });
});
router.get("/:owner/:repo/pulls/:num", valid, async (req, res) => {
  const { data: p } = await githubApi.get(
    req.basePath + "/pulls/" + req.params.num,
  );
  res.json({
    success: true,
    data: {
      state: p.merged
        ? "Merged"
        : p.state === "closed"
          ? "Closed"
          : "PR submitted",
      title: p.title,
    },
  });
});
module.exports = router;
module.exports.assess = assess;
