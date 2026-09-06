const axios = require("axios");

const githubApi = axios.create({
  baseURL: "https://api.github.com",
  headers: {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
  },
});

const MAX_REPOSITORIES_TO_ANALYZE = 5;
const MAX_COMMITS_PER_REPOSITORY = 30;
const MAX_PULL_REQUESTS = 30;
const MAX_ISSUES = 30;

/*
|--------------------------------------------------------------------------
| File -> Skill Mapping
|--------------------------------------------------------------------------
*/

const FILE_SKILL_MAP = {
  ".js": ["javascript"],
  ".jsx": ["javascript", "react"],
  ".ts": ["typescript"],
  ".tsx": ["typescript", "react"],

  ".html": ["html"],
  ".htm": ["html"],

  ".css": ["css"],
  ".scss": ["css"],
  ".sass": ["css"],
  ".less": ["css"],

  ".py": ["python"],
  ".java": ["java"],
  ".cpp": ["cpp"],
  ".cc": ["cpp"],
  ".cxx": ["cpp"],
  ".c": ["cpp"],

  ".json": [],
  ".md": [],
  ".txt": [],
};

const PATH_SKILL_PATTERNS = [
  {
    pattern: /(^|\/)components?(\/|$)/i,
    skills: ["react"],
  },
  {
    pattern: /(^|\/)hooks?(\/|$)/i,
    skills: ["react"],
  },
  {
    pattern: /(^|\/)pages?(\/|$)/i,
    skills: ["react"],
  },
  {
    pattern: /(^|\/)routes?(\/|$)/i,
    skills: ["express", "node.js"],
  },
  {
    pattern: /(^|\/)controllers?(\/|$)/i,
    skills: ["express", "node.js"],
  },
  {
    pattern: /(^|\/)middleware(\/|$)/i,
    skills: ["express", "node.js"],
  },
  {
    pattern: /(^|\/)models?(\/|$)/i,
    skills: ["node.js"],
  },
  {
    pattern: /(^|\/)api(\/|$)/i,
    skills: ["api", "node.js"],
  },
  {
    pattern: /(^|\/)server(\/|$)/i,
    skills: ["node.js"],
  },
  {
    pattern: /(^|\/)backend(\/|$)/i,
    skills: ["node.js"],
  },
  {
    pattern: /(^|\/)frontend(\/|$)/i,
    skills: ["react"],
  },
];

const getFileExtension = (filename = "") => {
  const cleanFilename = filename
    .split("?")[0]
    .split("#")[0];

  const lastDotIndex =
    cleanFilename.lastIndexOf(".");

  if (
    lastDotIndex === -1 ||
    lastDotIndex === cleanFilename.length - 1
  ) {
    return "";
  }

  return cleanFilename
    .slice(lastDotIndex)
    .toLowerCase();
};

const detectSkillsFromFile = (filename = "") => {
  const detectedSkills = new Set();

  const extension = getFileExtension(filename);

  const extensionSkills =
    FILE_SKILL_MAP[extension] || [];

  extensionSkills.forEach((skill) => {
    detectedSkills.add(skill);
  });

  for (const rule of PATH_SKILL_PATTERNS) {
    if (rule.pattern.test(filename)) {
      rule.skills.forEach((skill) => {
        detectedSkills.add(skill);
      });
    }
  }

  return Array.from(detectedSkills);
};

/*
|--------------------------------------------------------------------------
| Commit Details
|--------------------------------------------------------------------------
*/

const getCommitDetails = async (
  username,
  repository,
  sha
) => {
  try {
    const response =
      await githubApi.get(
        `/repos/${encodeURIComponent(
          repository.owner.login
        )}/${encodeURIComponent(
          repository.name
        )}/commits/${encodeURIComponent(sha)}`
      );

    return response.data;
  } catch (error) {
    console.error(
      `Commit detail error (${repository.full_name}/${sha}):`,
      error.response?.data ||
        error.message
    );

    return null;
  }
};

/*
|--------------------------------------------------------------------------
| Recent Commits
|--------------------------------------------------------------------------
*/

const getRecentCommits = async (
  username,
  repository
) => {
  try {
    const response =
      await githubApi.get(
        `/repos/${encodeURIComponent(
          repository.owner.login
        )}/${encodeURIComponent(
          repository.name
        )}/commits`,
        {
          params: {
            author: username,
            per_page:
              MAX_COMMITS_PER_REPOSITORY,
          },
        }
      );

    return response.data;
  } catch (error) {

    /*
    |--------------------------------------------------------------------------
    | Empty GitHub Repository
    |--------------------------------------------------------------------------
    |
    | GitHub returns HTTP 409 when a repository
    | has no commits yet.
    |
    | This is not a real application error.
    |
    */

    if (error.response?.status === 409) {
      console.log(
        `ℹ️ Skipping empty repository: ${repository.full_name}`
      );

      return [];
    }

    console.error(
      `Commit analysis error (${repository.full_name}):`,
      error.response?.data ||
        error.message
    );

    return [];
  }
};

/*
|--------------------------------------------------------------------------
| Pull Requests
|--------------------------------------------------------------------------
*/

const getPullRequests = async (
  username
) => {
  try {
    const response =
      await githubApi.get(
        `/search/issues`,
        {
          params: {
            q: `author:${username} is:pr`,
            per_page:
              MAX_PULL_REQUESTS,
            sort: "updated",
            order: "desc",
          },
        }
      );

    return response.data.items || [];
  } catch (error) {
    console.error(
      "Pull request analysis error:",
      error.response?.data ||
        error.message
    );

    return [];
  }
};

/*
|--------------------------------------------------------------------------
| Authored Issues
|--------------------------------------------------------------------------
*/

const getAuthoredIssues = async (
  username
) => {
  try {
    const response =
      await githubApi.get(
        `/search/issues`,
        {
          params: {
            q: `author:${username} is:issue`,
            per_page:
              MAX_ISSUES,
            sort: "updated",
            order: "desc",
          },
        }
      );

    return response.data.items || [];
  } catch (error) {
    console.error(
      "Issue analysis error:",
      error.response?.data ||
        error.message
    );

    return [];
  }
};

/*
|--------------------------------------------------------------------------
| Recency
|--------------------------------------------------------------------------
*/

const calculateRecencyScore = (
  dates = []
) => {
  const validDates = dates
    .map(
      (date) =>
        new Date(date)
    )
    .filter(
      (date) =>
        !Number.isNaN(
          date.getTime()
        )
    );

  if (validDates.length === 0) {
    return 0;
  }

  const latestDate =
    Math.max(
      ...validDates.map(
        (date) =>
          date.getTime()
      )
    );

  const daysSinceActivity =
    (Date.now() -
      latestDate) /
    (1000 * 60 * 60 * 24);

  if (daysSinceActivity <= 7) {
    return 25;
  }

  if (daysSinceActivity <= 30) {
    return 20;
  }

  if (daysSinceActivity <= 90) {
    return 15;
  }

  if (daysSinceActivity <= 180) {
    return 8;
  }

  return 3;
};

/*
|--------------------------------------------------------------------------
| Contribution Depth Score
|--------------------------------------------------------------------------
*/

const calculateContributionDepth = ({
  commitCount = 0,
  pullRequestCount = 0,
  issueCount = 0,
  repositoryCount = 0,
  activityDates = [],
}) => {
  let score = 0;

  if (commitCount >= 100) score += 30;
  else if (commitCount >= 50) score += 25;
  else if (commitCount >= 20) score += 20;
  else if (commitCount >= 10) score += 15;
  else if (commitCount >= 3) score += 10;
  else if (commitCount >= 1) score += 5;

  if (pullRequestCount >= 20) score += 30;
  else if (pullRequestCount >= 10) score += 25;
  else if (pullRequestCount >= 5) score += 20;
  else if (pullRequestCount >= 2) score += 15;
  else if (pullRequestCount >= 1) score += 10;

  if (issueCount >= 20) score += 15;
  else if (issueCount >= 10) score += 12;
  else if (issueCount >= 5) score += 9;
  else if (issueCount >= 2) score += 6;
  else if (issueCount >= 1) score += 3;

  if (repositoryCount >= 10) score += 15;
  else if (repositoryCount >= 5) score += 12;
  else if (repositoryCount >= 3) score += 8;
  else if (repositoryCount >= 2) score += 5;
  else if (repositoryCount === 1) score += 3;

  score += calculateRecencyScore(
    activityDates
  );

  return Math.min(score, 100);
};

/*
|--------------------------------------------------------------------------
| Contribution Level
|--------------------------------------------------------------------------
*/

const getContributionLevel = (
  score
) => {
  if (score >= 80) return "deep";
  if (score >= 55) return "moderate";
  if (score >= 30) return "developing";
  if (score > 0) return "early";

  return "none";
};

/*
|--------------------------------------------------------------------------
| Main Contribution Analysis
|--------------------------------------------------------------------------
*/

const analyzeGitHubContributions =
  async ({
    username,
    repositories = [],
  }) => {
    if (!username) {
      throw new Error(
        "GitHub username is required"
      );
    }

    const repositoriesToAnalyze =
      repositories.slice(
        0,
        MAX_REPOSITORIES_TO_ANALYZE
      );

    let commitCount = 0;

    const commitEvidence = [];

    const skillContributionMap =
      new Map();

    const activityDates = [];

    const addSkillContribution = (
      skill,
      evidence
    ) => {
      if (!skill) return;

      if (
        !skillContributionMap.has(
          skill
        )
      ) {
        skillContributionMap.set(
          skill,
          []
        );
      }

      skillContributionMap
        .get(skill)
        .push(evidence);
    };

    /*
    |--------------------------------------------------------------------------
    | Analyze Commits
    |--------------------------------------------------------------------------
    */

    for (
      const repository of repositoriesToAnalyze
    ) {
      const commits =
        await getRecentCommits(
          username,
          repository
        );

      commitCount +=
        commits.length;

      for (const commit of commits) {
        const commitDate =
          commit.commit?.author
            ?.date ||
          commit.commit?.committer
            ?.date;

        if (commitDate) {
          activityDates.push(
            commitDate
          );
        }

        /*
        |--------------------------------------------------------------------------
        | Get changed files for this commit
        |--------------------------------------------------------------------------
        */

        const commitDetails =
          await getCommitDetails(
            username,
            repository,
            commit.sha
          );

        const changedFiles =
          commitDetails?.files || [];

        const commitSkills =
          new Set();

        for (
          const file of changedFiles
        ) {
          const fileSkills =
            detectSkillsFromFile(
              file.filename
            );

          fileSkills.forEach(
            (skill) => {
              commitSkills.add(skill);

              addSkillContribution(
                skill,
                {
                  source:
                    "contribution",
                  contributionType:
                    "commit",
                  repository:
                    repository.full_name,
                  sha:
                    commit.sha,
                  file:
                    file.filename,
                  additions:
                    file.additions || 0,
                  deletions:
                    file.deletions || 0,
                  changes:
                    file.changes || 0,
                  details:
                    `User changed ${file.filename} in ${repository.full_name}`,
                }
              );
            }
          );
        }

        commitEvidence.push({
          type: "commit",
          repository:
            repository.full_name,
          sha:
            commit.sha,
          date:
            commitDate || null,
          message:
            commit.commit?.message
              ?.split("\n")[0] ||
            null,
          changedFiles:
            changedFiles.map(
              (file) => ({
                filename:
                  file.filename,
                status:
                  file.status,
                additions:
                  file.additions || 0,
                deletions:
                  file.deletions || 0,
                changes:
                  file.changes || 0,
                skills:
                  detectSkillsFromFile(
                    file.filename
                  ),
              })
            ),
          detectedSkills:
            Array.from(
              commitSkills
            ),
        });
      }
    }

    /*
    |--------------------------------------------------------------------------
    | Pull Requests
    |--------------------------------------------------------------------------
    */

    const pullRequests =
      await getPullRequests(
        username
      );

    const pullRequestDates =
      pullRequests
        .map(
          (pullRequest) =>
            pullRequest.updated_at
        )
        .filter(Boolean);

    activityDates.push(
      ...pullRequestDates
    );

    /*
    |--------------------------------------------------------------------------
    | Issues
    |--------------------------------------------------------------------------
    */

    const issues =
      await getAuthoredIssues(
        username
      );

    const issueDates =
      issues
        .map(
          (issue) =>
            issue.updated_at
        )
        .filter(Boolean);

    activityDates.push(
      ...issueDates
    );

    /*
    |--------------------------------------------------------------------------
    | Contribution Repositories
    |--------------------------------------------------------------------------
    */

    const pullRequestRepositories =
      new Set(
        pullRequests
          .map(
            (pullRequest) =>
              pullRequest.repository_url
          )
          .filter(Boolean)
      );

    const commitRepositories =
      new Set(
        commitEvidence
          .map(
            (commit) =>
              commit.repository
          )
          .filter(Boolean)
      );

    const issueRepositories =
      new Set(
        issues
          .map(
            (issue) =>
              issue.repository_url
          )
          .filter(Boolean)
      );

    const uniqueContributionRepositories =
      new Set([
        ...commitRepositories,
        ...pullRequestRepositories,
        ...issueRepositories,
      ]);

    /*
    |--------------------------------------------------------------------------
    | Overall Contribution Score
    |--------------------------------------------------------------------------
    */

    const contributionScore =
      calculateContributionDepth({
        commitCount,
        pullRequestCount:
          pullRequests.length,
        issueCount:
          issues.length,
        repositoryCount:
          uniqueContributionRepositories.size,
        activityDates,
      });

    /*
    |--------------------------------------------------------------------------
    | Skill Contribution Summary
    |--------------------------------------------------------------------------
    */

    const skillContributions =
      Array.from(
        skillContributionMap.entries()
      )
        .map(
          ([skill, evidence]) => ({
            skill,

            contributionCount:
              evidence.length,

            repositories: [
              ...new Set(
                evidence
                  .map(
                    (item) =>
                      item.repository
                  )
                  .filter(Boolean)
              ),
            ],

            evidence,
          })
        )
        .sort(
          (a, b) =>
            b.contributionCount -
            a.contributionCount
        );

    return {
      summary: {
        commitsAnalyzed:
          commitCount,

        pullRequestsAnalyzed:
          pullRequests.length,

        issuesAnalyzed:
          issues.length,

        repositoriesWithContributions:
          uniqueContributionRepositories.size,

        contributionScore,

        contributionLevel:
          getContributionLevel(
            contributionScore
          ),
      },

      /*
      |--------------------------------------------------------------------------
      | Skill-specific contribution data
      |--------------------------------------------------------------------------
      */

      skillContributions,

      commits:
        commitEvidence,

      pullRequests:
        pullRequests.map(
          (pullRequest) => ({
            title:
              pullRequest.title,

            url:
              pullRequest.html_url,

            state:
              pullRequest.state,

            createdAt:
              pullRequest.created_at,

            updatedAt:
              pullRequest.updated_at,

            repository:
              pullRequest.repository_url,
          })
        ),

      issues:
        issues.map(
          (issue) => ({
            title:
              issue.title,

            url:
              issue.html_url,

            state:
              issue.state,

            createdAt:
              issue.created_at,

            updatedAt:
              issue.updated_at,

            repository:
              issue.repository_url,
          })
        ),
    };
  };

module.exports = {
  FILE_SKILL_MAP,
  PATH_SKILL_PATTERNS,
  getFileExtension,
  detectSkillsFromFile,
  getCommitDetails,
  getRecentCommits,
  getPullRequests,
  getAuthoredIssues,
  calculateRecencyScore,
  calculateContributionDepth,
  getContributionLevel,
  analyzeGitHubContributions,
};