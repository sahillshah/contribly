const { githubApi, runWithConcurrency } = require("./githubClient");
const { CACHE_TTL, getOrSet } = require("./cacheService");
const { evaluateIssue } = require("./issueQualityService");
const { getRepositoryHealth } = require("./repositoryHealthService");
const { evaluateSkillMatch } = require("./skillMatchingService");
const { evaluateIssueDifficulty } = require("./issueDifficultyService");
const {
  generateContributionExplanation,
} = require("./contributionExplanationService");

const CONCURRENCY_LIMIT = 5;

const shouldFilterIssue = (issue) => {
  const { signals, score } = issue.quality;
  if (signals.isAutomatedIssue && signals.isBotAuthor) return true;
  if (signals.isAutomatedIssue && score < 50) return true;
  return false;
};

const calculateContributionScore = (
  issueQualityScore,
  repositoryHealthScore,
  skillMatchScore,
  difficultyScore
) => {
  const difficultyScoreNormalized = 100 - difficultyScore;
  const score =
    issueQualityScore * 0.35 +
    repositoryHealthScore * 0.25 +
    skillMatchScore * 0.3 +
    difficultyScoreNormalized * 0.1;

  return Math.round(score);
};

const searchIssues = async ({
  language = "javascript",
  label = "good first issue",
  skills = [],
  page = 1,
  perPage = 10,
}) => {
  const safeLanguage = String(language || "javascript").trim().toLowerCase();
  const safeLabel = String(label || "good first issue").trim();
  const safePage = Math.max(1, Number(page) || 1);
  const safePerPage = Math.min(30, Math.max(1, Number(perPage) || 10));

  const query = `is:issue is:open label:"${safeLabel}" language:${safeLanguage}`;
  const searchCacheKey = `issues:search:${safeLanguage}:${safeLabel.toLowerCase()}:${safePage}:${safePerPage}`;

  const searchPayload = await getOrSet(
    searchCacheKey,
    CACHE_TTL.ISSUES_SEARCH,
    async () => {
      const response = await githubApi.get("/search/issues", {
        params: {
          q: query,
          page: safePage,
          per_page: safePerPage,
          sort: "updated",
          order: "desc",
        },
      });

      return {
        totalCount: response.data.total_count || 0,
        items: response.data.items || [],
      };
    }
  );

  const cleanIssues = searchPayload.items.map((issue) => {
    const repositoryName = issue.repository_url
      ? issue.repository_url.split("/").slice(-2).join("/")
      : null;

    return {
      id: issue.id,
      title: issue.title,
      description: issue.body,
      url: issue.html_url,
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

  const healthEntries = await runWithConcurrency(
    uniqueRepoUrls,
    CONCURRENCY_LIMIT,
    async (repoUrl) => [repoUrl, await getRepositoryHealth(repoUrl)]
  );

  const repositoryHealthCache = new Map(healthEntries);

  const enrichedIssues = filteredIssues.map((issue) => {
    const repositoryUrl = issue.repository?.url;
    const repositoryHealth = repositoryUrl
      ? repositoryHealthCache.get(repositoryUrl) || {
          score: 0,
          tier: "low",
          repository: null,
        }
      : { score: 0, tier: "low", repository: null };

    const { skillMatch } = evaluateSkillMatch(skills, issue);
    const { difficulty } = evaluateIssueDifficulty(issue);

    const contributionScore = calculateContributionScore(
      issue.quality.score,
      repositoryHealth.score,
      skillMatch.score,
      difficulty.score
    );

    const scoreExplanation = generateContributionExplanation({
      contributionScore,
      quality: issue.quality,
      repositoryHealth,
      skillMatch,
      difficulty,
    });

    return {
      ...issue,
      repositoryHealth,
      skillMatch,
      difficulty,
      contributionScore,
      scoreExplanation,
    };
  });

  enrichedIssues.sort((a, b) => b.contributionScore - a.contributionScore);

  return {
    totalCount: searchPayload.totalCount,
    filteredCount: enrichedIssues.length,
    developerSkills: skills,
    issues: enrichedIssues,
  };
};

module.exports = {
  searchIssues,
  calculateContributionScore,
};