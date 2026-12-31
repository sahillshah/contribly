const { githubApi, runWithConcurrency } = require("./githubClient");
const { CACHE_TTL, getOrSet } = require("./cacheService");
const { evaluateIssue } = require("./issueQualityService");
const { getRepositoryHealth } = require("./repositoryHealthService");
const { evaluateSkillMatch } = require("./skillMatchingService");
const { evaluateIssueDifficulty } = require("./issueDifficultyService");
const {
  generateContributionExplanation,
} = require("./contributionExplanationService");

const CONCURRENCY_LIMIT = 2;
const MAX_QUERY_LENGTH = 240;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const NON_CODE_REPO_PATTERN =
  /\b(awesome|roadmap|interview|free-programming-books|books|tutorials|cheatsheet|guide|curriculum|996\.icu|build-your-own-x)\b/i;

/* =========================================================
   CURATED RECURRING GSOC & MAJOR OSS ORGANIZATIONS
========================================================= */

const GSOC_ORGS_BY_LANGUAGE = {
  javascript: [
    "RocketChat",
    "oppia",
    "CircuitVerse",
    "freeCodeCamp",
    "asyncapi",
    "PalisadoesFoundation",
    "processing",
    "mattermost",
    "storybookjs",
    "layer5io",
    "nodejs",
    "excalidraw",
  ],
  typescript: [
    "PalisadoesFoundation",
    "RocketChat",
    "oppia",
    "asyncapi",
    "mattermost",
    "grafana",
    "storybookjs",
    "layer5io",
    "excalidraw",
    "freeCodeCamp",
    "supabase",
    "prisma",
  ],
  python: [
    "oppia",
    "zulip",
    "sympy",
    "scikit-learn",
    "django",
    "ansible",
    "tensorflow",
    "pytorch",
    "scrapy",
    "celery",
    "scipy",
    "matplotlib",
  ],
  java: [
    "JabRef",
    "checkstyle",
    "jenkinsci",
    "openmrs",
    "apache",
    "eclipse-vertx",
    "spring-projects",
    "keycloak",
    "processing",
    "openMF",
  ],
  cpp: [
    "godotengine",
    "opencv",
    "blender",
    "llvm",
    "ClickHouse",
    "electron",
    "bitcoin",
    "tesseract-ocr",
    "audacity",
  ],
  go: [
    "kubernetes",
    "prometheus",
    "grafana",
    "layer5io",
    "open-telemetry",
    "etcd-io",
    "containerd",
    "caddyserver",
    "cilium",
    "argoproj",
  ],
  rust: [
    "rust-lang",
    "tokio-rs",
    "tauri-apps",
    "servo",
    "meilisearch",
    "nushell",
    "denoland",
    "bevyengine",
    "alacritty",
    "ratatui",
  ],
};

const ALL_GSOC_ORGS = new Set(
  Object.values(GSOC_ORGS_BY_LANGUAGE)
    .flat()
    .map((org) => org.toLowerCase())
);

/* =========================================================
   QUALITY & LANGUAGE FILTERS
========================================================= */

const isMostlyEnglish = (text = "") => {
  const str = String(text || "");
  const allLetters = str.match(/\p{L}/gu) || [];
  if (allLetters.length === 0) return true;
  const latinLetters = str.match(/[A-Za-z]/g) || [];
  return latinLetters.length / allLetters.length >= 0.65;
};

const shouldFilterIssue = (issue) => {
  if (!isMostlyEnglish(issue.title)) return true;

  const { signals, score } = issue.quality;
  if (signals.isAutomatedIssue && signals.isBotAuthor) return true;
  if (signals.isAutomatedIssue && score < 50) return true;
  return false;
};

/* =========================================================
   LEVEL-AWARE DIFFICULTY FIT SCORING
========================================================= */

const calculateDifficultyFit = (difficultyScore, experienceLevel = "all") => {
  const score = typeof difficultyScore === "string" && difficultyScore.trim()
    ? Number(difficultyScore)
    : difficultyScore;
  const safeDiff = Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 50;

  if (experienceLevel === "beginner") {
    return Math.round(100 - safeDiff);
  }

  if (experienceLevel === "intermediate") {
    return Math.max(20, Math.round(100 - Math.abs(safeDiff - 50) * 1.5));
  }

  if (experienceLevel === "advanced") {
    return Math.max(25, Math.min(100, Math.round(safeDiff * 0.85 + 15)));
  }

  return Math.max(40, Math.round(100 - Math.abs(safeDiff - 45) * 0.7));
};

const calculateContributionScore = (
  issueQualityScore,
  repositoryHealthScore,
  skillMatchScore,
  difficultyFitScore
) => {
  const score =
    issueQualityScore * 0.3 +
    repositoryHealthScore * 0.25 +
    skillMatchScore * 0.3 +
    difficultyFitScore * 0.15;

  return Math.round(score);
};

/* =========================================================
   QUERY BUILDERS
========================================================= */

const buildBaseQualifiers = ({ label, unassignedOnly, noLinkedPr }) => {
  const parts = ["is:issue", "is:open"];

  if (unassignedOnly) {
    parts.push("no:assignee");
  }

  if (noLinkedPr) {
    parts.push("-linked:pr");
  }

  const cleanLabel = String(label || "").trim();
  if (cleanLabel && cleanLabel.toLowerCase() !== "all") {
    parts.push(`label:"${cleanLabel}"`);
  }

  return parts.join(" ");
};

const buildScopedQuery = (prefix, items, baseQuery) => {
  const selected = [];
  let current = baseQuery;

  for (const item of items) {
    const token = `${prefix}:${item}`;
    if (current.length + token.length + 1 > MAX_QUERY_LENGTH) {
      break;
    }
    selected.push(token);
    current = `${selected.join(" ")} ${baseQuery}`;
  }

  return current;
};

function languageToken(lang) {
  if (lang === "all") return "";
  if (!/^[\p{L}\p{N}.+#][\p{L}\p{N} .+#_*-]{0,59}$/u.test(lang))
    throw Object.assign(Error("Invalid language"), { statusCode: 422 });
  return "language:" + (lang.includes(" ") ? '"' + lang + '"' : lang);
}

const getPopularRepositories = async (language, label) => {
  const cleanLabel = String(label || "").toLowerCase();
  const cacheKey = `popular:repos:v3:${language}:${cleanLabel}`;

  return getOrSet(cacheKey, CACHE_TTL.REPO_HEALTH || 21600, async () => {
    const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const repoQualifiers = [
      ...(language === "all" ? [] : [languageToken(language)]),
      "stars:>=1000",
      "forks:>=150",
      "archived:false",
      `pushed:>=${sixMonthsAgo}`,
    ];

    if (cleanLabel === "good first issue") {
      repoQualifiers.push("good-first-issues:>0");
    } else if (cleanLabel === "help wanted") {
      repoQualifiers.push("help-wanted-issues:>0");
    }

    const response = await githubApi.get("/search/repositories", {
      params: {
        q: repoQualifiers.join(" "),
        sort: "stars",
        order: "desc",
        per_page: 40,
      },
    });

    return (response.data.items || [])
      .filter((repo) => {
        if (!repo.has_issues) return false;
        const metaText = `${repo.full_name} ${repo.description || ""}`;
        if (NON_CODE_REPO_PATTERN.test(metaText)) return false;
        if (!isMostlyEnglish(repo.description || repo.name)) return false;
        if (repo.stargazers_count > 15000 && repo.forks_count < 300) {
          return false;
        }
        return true;
      })
      .slice(0, 25)
      .map((repo) => repo.full_name)
      .filter(Boolean);
  });
};

const runIssueSearchQuery = async ({ query, page, perPage, sort = "updated" }) => {
  const cacheKey = `issues:search:v4:${query}:${sort}:${page}:${perPage}`;

  return getOrSet(cacheKey, CACHE_TTL.ISSUES_SEARCH || 600, async () => {
    const response = await githubApi.get("/search/issues", {
      params: {
        q: query,
        page,
        per_page: perPage,
        sort,
        order: "desc",
      },
    });

    return {
      fetchedAt: new Date().toISOString(),
      totalCount: response.data.total_count || 0,
      items: response.data.items || [],
    };
  });
};

/* =========================================================
   MAIN SEARCH ISSUES PIPELINE
========================================================= */

const searchIssues = async ({
  language = "javascript",
  label = "all",
  skills = [],
  page = 1,
  perPage = 15,
  mode = "popular",
  experienceLevel = "all",
  target = "",
  unassignedOnly = true,
  noLinkedPr = true,
}) => {
  const safeLanguage = String(language || "javascript").trim().toLowerCase();
  const safeLabel = String(label || "all").trim();
  const safePage = Math.max(1, Number(page) || 1);
  const safePerPage = Math.min(30, Math.max(1, Number(perPage) || 15));
  const safeMode = ["popular", "gsoc", "latest"].includes(mode)
    ? mode
    : "popular";
  const safeExp = ["all", "beginner", "intermediate", "advanced"].includes(
    experienceLevel
  )
    ? experienceLevel
    : "all";

  const cleanTarget = String(target || "")
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/$/, "");

  const token = languageToken(safeLanguage);
  const baseQuery = buildBaseQualifiers({
    label: safeLabel,
    unassignedOnly,
    noLinkedPr,
  });

  const scoped = [baseQuery, token].filter(Boolean).join(" ");
  const defaultSort = safeMode !== "latest" && safeExp === "advanced" ? "reactions" : "updated";

  let searchPayload = { totalCount: 0, items: [] };
  let hasMore = false;
  let activeScope = safeMode;

  if (cleanTarget) {
    const qualifier = cleanTarget.includes("/")
      ? `repo:${cleanTarget}`
      : `org:${cleanTarget}`;
    const query = `${qualifier} ${scoped}`;
    searchPayload = await runIssueSearchQuery({
      query,
      page: safePage,
      perPage: safePerPage,
      sort: defaultSort,
    });
    hasMore = safePage * safePerPage < Math.min(searchPayload.totalCount, 100);
    activeScope = "custom";
  } else if (safeMode === "gsoc") {
    const orgList =
      Object.hasOwn(GSOC_ORGS_BY_LANGUAGE, safeLanguage === "c++" ? "cpp" : safeLanguage)
        ? GSOC_ORGS_BY_LANGUAGE[safeLanguage === "c++" ? "cpp" : safeLanguage]
        : Array.from(ALL_GSOC_ORGS);

    const batchSize = 5;
    const totalBatches = Math.ceil(orgList.length / batchSize);
    const batchIndex = (safePage - 1) % totalBatches;
    const githubPage = Math.floor((safePage - 1) / totalBatches) + 1;
    const batchOrgs = orgList.slice(
      batchIndex * batchSize,
      batchIndex * batchSize + batchSize
    );

    const query = buildScopedQuery("org", batchOrgs, scoped);
    searchPayload = await runIssueSearchQuery({
      query,
      page: githubPage,
      perPage: safePerPage,
      sort: defaultSort,
    });

    if (
      searchPayload.items.length === 0 &&
      safeLabel.toLowerCase() !== "all"
    ) {
      const relaxedBase = buildBaseQualifiers({
        label: "all",
        unassignedOnly,
        noLinkedPr,
      });
      const relaxedQuery = buildScopedQuery("org", batchOrgs, [relaxedBase, token].filter(Boolean).join(" "));
      searchPayload = await runIssueSearchQuery({
        query: relaxedQuery,
        page: githubPage,
        perPage: safePerPage,
        sort: defaultSort,
      });
    }

    hasMore = safePage < totalBatches * 2;
  } else if (safeMode === "popular") {
    const popularRepos = await getPopularRepositories(safeLanguage, safeLabel);

    if (popularRepos.length > 0) {
      const batchSize = 5;
      const totalBatches = Math.ceil(popularRepos.length / batchSize);
      const batchIndex = (safePage - 1) % totalBatches;
      const githubPage = Math.floor((safePage - 1) / totalBatches) + 1;
      const batchRepos = popularRepos.slice(
        batchIndex * batchSize,
        batchIndex * batchSize + batchSize
      );

      const query = buildScopedQuery("repo", batchRepos, baseQuery);
      searchPayload = await runIssueSearchQuery({
        query,
        page: githubPage,
        perPage: safePerPage,
        sort: defaultSort,
      });

      if (searchPayload.items.length === 0) {
        const globalQuery = scoped;
        searchPayload = await runIssueSearchQuery({
          query: globalQuery,
          page: safePage,
          perPage: safePerPage,
          sort: "reactions",
        });
      }

      hasMore = safePage < totalBatches * 2;
    } else {
      const query = scoped;
      searchPayload = await runIssueSearchQuery({
        query,
        page: safePage,
        perPage: safePerPage,
        sort: "reactions",
      });
      hasMore =
        safePage * safePerPage < Math.min(searchPayload.totalCount, 100);
    }
  } else {
    const query = scoped;
    searchPayload = await runIssueSearchQuery({
      query,
      page: safePage,
      perPage: safePerPage,
      sort: "updated",
    });
    hasMore = safePage * safePerPage < Math.min(searchPayload.totalCount, 100);
  }

  const cleanIssues = searchPayload.items.map((issue) => {
    const repositoryName = issue.repository_url
      ? issue.repository_url.split("/").slice(-2).join("/")
      : null;
    const ownerName = repositoryName ? repositoryName.split("/")[0] : "";

    return {
      id: issue.id,
      title: issue.title,
      description: issue.body,
      url: issue.html_url,
      isGsocOrg: ALL_GSOC_ORGS.has(ownerName.toLowerCase()),
      isUnassigned: !issue.assignee && (issue.assignees || []).length === 0,
      repository: {
        name: repositoryName,
        url: repositoryName
          ? `https://github.com/${repositoryName}`
          : issue.repository_url,
        apiUrl: issue.repository_url,
      },
      labels: (issue.labels || []).map((l) => l.name),
      author: {
        username: issue.user?.login || null,
        avatar: issue.user?.avatar_url || null,
      },
      comments: issue.comments,
      reactions: issue.reactions?.total_count || 0,
      createdAt: issue.created_at,
      updatedAt: issue.updated_at,
    };
  });

  const evaluatedIssues = cleanIssues.map((issue) => evaluateIssue(issue));
  const filteredIssues = evaluatedIssues.filter(
    (issue) => !shouldFilterIssue(issue)
  );

  const uniqueRepoUrls = [
    ...new Set(
      filteredIssues.map((issue) => issue.repository?.url).filter(Boolean)
    ),
  ];

  // Throttled repo health lookups to prevent GitHub secondary burst rate limits
  const healthEntries = await runWithConcurrency(
    uniqueRepoUrls.slice(0, process.env.GITHUB_TOKEN ? 12 : 5),
    CONCURRENCY_LIMIT,
    async (repoUrl) => {
      try {
        const health = await getRepositoryHealth(repoUrl);
        await sleep(150);
        return [repoUrl, health];
      } catch {
        return [repoUrl, { score: 50, tier: "medium", repository: null }];
      }
    }
  );

  const repositoryHealthCache = new Map(healthEntries);

  const enrichedIssues = filteredIssues.map((issue) => {
    const repositoryUrl = issue.repository?.url;
    const repositoryHealth = repositoryUrl
      ? repositoryHealthCache.get(repositoryUrl) || {
          score: 50,
          tier: "medium",
          repository: null,
        }
      : { score: 0, tier: "low", repository: null };

    const { skillMatch } = evaluateSkillMatch(skills, issue);
    const { difficulty } = evaluateIssueDifficulty(issue);
    const difficultyFitScore = calculateDifficultyFit(
      difficulty.score,
      safeExp
    );

    const ranking = require('./ranking').rank(skillMatch, issue.quality.score, repositoryHealth.score, difficultyFitScore, issue.isUnassigned);
    const contributionScore = ranking.score;

    const scoreExplanation = generateContributionExplanation({
      contributionScore,
      quality: issue.quality,
      repositoryHealth,
      skillMatch,
      difficulty,
    });

    return {
      ...issue,
      ranking,
      repositoryHealth,
      skillMatch,
      difficulty,
      difficultyFitScore,
      contributionScore,
      scoreExplanation,
    };
  });

  enrichedIssues.sort((a, b) =>
    activeScope === "latest"
      ? Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || b.contributionScore - a.contributionScore
      : b.contributionScore - a.contributionScore
  );

  return {
    fetchedAt: searchPayload.fetchedAt || null,
    totalCount: searchPayload.totalCount,
    filteredCount: enrichedIssues.length,
    page: safePage,
    hasMore,
    mode: activeScope,
    experienceLevel: safeExp,
    developerSkills: skills,
    issues: enrichedIssues,
  };
};

module.exports = {
  searchIssues,
  calculateContributionScore,
  calculateDifficultyFit,
};module.exports.organizations=GSOC_ORGS_BY_LANGUAGE;
