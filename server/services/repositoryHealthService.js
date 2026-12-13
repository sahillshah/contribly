const { githubApi } = require("./githubClient");
const { CACHE_TTL, getOrSet } = require("./cacheService");

const calculateRepositoryHealth = (repository) => {
  let score = 10; // Repository exists and is accessible

  // Stars
  if (repository.stargazers_count >= 1000) score += 20;
  else if (repository.stargazers_count >= 100) score += 15;
  else if (repository.stargazers_count >= 10) score += 10;
  else score += 5;

  // Forks
  if (repository.forks_count >= 100) score += 10;
  else if (repository.forks_count >= 20) score += 7;
  else if (repository.forks_count > 0) score += 4;

  // Open issues
  if (repository.open_issues_count > 0) score += 10;

  // Recent repository activity
  if (repository.pushed_at) {
    const pushedAt = new Date(repository.pushed_at);
    const daysSincePush =
      (Date.now() - pushedAt.getTime()) / (1000 * 60 * 60 * 24);

    if (daysSincePush <= 7) score += 25;
    else if (daysSincePush <= 30) score += 20;
    else if (daysSincePush <= 90) score += 12;
    else if (daysSincePush <= 180) score += 5;
  }

  // License
  if (repository.license) score += 10;

  // Archived repositories should not be recommended
  if (repository.archived) score -= 50;

  return Math.max(0, Math.min(100, score));
};

const getHealthTier = (score) => {
  if (score >= 75) return "healthy";
  if (score >= 50) return "moderate";
  return "low";
};

const parseRepoPath = (repositoryUrl = "") => {
  return repositoryUrl
    .replace("https://api.github.com/repos/", "")
    .replace("https://github.com/", "")
    .replace(/\.git$/, "")
    .replace(/\/$/, "");
};

const getRepositoryHealth = async (repositoryUrl) => {
  if (!repositoryUrl) {
    return { score: 0, tier: "low", repository: null };
  }

  const repoPath = parseRepoPath(repositoryUrl);
  if (!repoPath.includes("/")) {
    return { score: 0, tier: "low", repository: null };
  }

  const cacheKey = `repo:health:${repoPath.toLowerCase()}`;

  try {
    return await getOrSet(cacheKey, CACHE_TTL.REPO_HEALTH, async () => {
      const response = await githubApi.get(`/repos/${repoPath}`);
      const repository = response.data;
      const score = calculateRepositoryHealth(repository);

      return {
        score,
        tier: getHealthTier(score),
        repository: {
          name: repository.full_name,
          stars: repository.stargazers_count,
          forks: repository.forks_count,
          openIssues: repository.open_issues_count,
          language: repository.language,
          license: repository.license?.spdx_id || null,
          archived: repository.archived,
          createdAt: repository.created_at,
          updatedAt: repository.updated_at,
          pushedAt: repository.pushed_at,
          url: repository.html_url,
        },
      };
    });
  } catch (error) {
    console.error(
      `Repository Health Error (${repoPath}):`,
      error.response?.data?.message || error.message
    );
    return { score: 0, tier: "low", repository: null };
  }
};

module.exports = {
  calculateRepositoryHealth,
  getHealthTier,
  getRepositoryHealth,
};