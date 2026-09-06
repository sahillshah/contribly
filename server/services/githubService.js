const axios = require("axios");

const {
  evaluateIssue,
} = require("./issueQualityService");

const {
  getRepositoryHealth,
} = require("./repositoryHealthService");

const {
  evaluateSkillMatch,
} = require("./skillMatchingService");

const {
  evaluateIssueDifficulty,
} = require("./issueDifficultyService");

const {
  generateContributionExplanation,
} = require("./contributionExplanationService");

/*
|--------------------------------------------------------------------------
| GitHub API
|--------------------------------------------------------------------------
*/

const githubApi = axios.create({
  baseURL:
    "https://api.github.com",

  headers: {
    Accept:
      "application/vnd.github+json",

    "X-GitHub-Api-Version":
      "2022-11-28",

    /*
    |--------------------------------------------------------------------------
    | IMPORTANT
    |--------------------------------------------------------------------------
    | Authentication prevents us from unnecessarily hitting
    | GitHub's unauthenticated rate limit.
    |--------------------------------------------------------------------------
    */

    ...(process.env.GITHUB_TOKEN
      ? {
          Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        }
      : {}),
  },
});

/*
|--------------------------------------------------------------------------
| Automated Issue Filtering
|--------------------------------------------------------------------------
*/

const shouldFilterIssue = (
  issue
) => {
  const {
    signals,
    score,
  } = issue.quality;

  if (
    signals.isAutomatedIssue &&
    signals.isBotAuthor
  ) {
    return true;
  }

  if (
    signals.isAutomatedIssue &&
    score < 50
  ) {
    return true;
  }

  return false;
};

/*
|--------------------------------------------------------------------------
| Contribution Score
|--------------------------------------------------------------------------
|
| Issue Quality       → 35%
| Repository Health  → 25%
| Skill Match        → 30%
| Difficulty         → 10%
|
|--------------------------------------------------------------------------
*/

const calculateContributionScore = (
  issueQualityScore,
  repositoryHealthScore,
  skillMatchScore,
  difficultyScore
) => {
  const difficultyScoreNormalized =
    100 - difficultyScore;

  const score =
    issueQualityScore * 0.35 +
    repositoryHealthScore * 0.25 +
    skillMatchScore * 0.30 +
    difficultyScoreNormalized *
      0.10;

  return Math.round(score);
};

/*
|--------------------------------------------------------------------------
| Search Issues
|--------------------------------------------------------------------------
*/

const searchIssues = async ({
  language = "javascript",
  label = "good first issue",
  skills = [],
  page = 1,
  perPage = 10,
}) => {
  /*
  |--------------------------------------------------------------------------
  | GitHub Search Query
  |--------------------------------------------------------------------------
  */

  const query =
    `is:issue is:open label:"${label}" language:${language}`;

  const response =
    await githubApi.get(
      "/search/issues",
      {
        params: {
          q: query,

          page,

          per_page:
            perPage,

          sort: "updated",

          order: "desc",
        },
      }
    );

  /*
  |--------------------------------------------------------------------------
  | Clean GitHub Issues
  |--------------------------------------------------------------------------
  */

  const cleanIssues =
    response.data.items.map(
      (issue) => {
        const repository =
          issue.repository_url
            ? issue.repository_url
                .split("/")
                .slice(-2)
                .join("/")
            : null;

        return {
          id: issue.id,

          title:
            issue.title,

          description:
            issue.body,

          url:
            issue.html_url,

          repository: {
            name:
              repository,

            url:
              issue.repository_url,
          },

          labels:
            issue.labels.map(
              (label) =>
                label.name
            ),

          author: {
            username:
              issue.user?.login ||
              null,

            avatar:
              issue.user
                ?.avatar_url ||
              null,
          },

          comments:
            issue.comments,

          createdAt:
            issue.created_at,

          updatedAt:
            issue.updated_at,
        };
      }
    );

  /*
  |--------------------------------------------------------------------------
  | Issue Quality Evaluation
  |--------------------------------------------------------------------------
  */

  const evaluatedIssues =
    cleanIssues.map(
      (issue) =>
        evaluateIssue(issue)
    );

  /*
  |--------------------------------------------------------------------------
  | Remove Low-Quality Automated Issues
  |--------------------------------------------------------------------------
  */

  const filteredIssues =
    evaluatedIssues.filter(
      (issue) =>
        !shouldFilterIssue(
          issue
        )
    );

  /*
  |--------------------------------------------------------------------------
  | Repository Health Cache
  |--------------------------------------------------------------------------
  |
  | Multiple issues can belong to the same repository.
  | We only fetch repository information once.
  |--------------------------------------------------------------------------
  */

  const repositoryHealthCache =
    new Map();

  const enrichedIssues = [];

  /*
  |--------------------------------------------------------------------------
  | Enrich Every Issue
  |--------------------------------------------------------------------------
  */

  for (
    const issue of filteredIssues
  ) {
    const repositoryUrl =
      issue.repository?.url;

    let repositoryHealth;

    /*
    |--------------------------------------------------------------------------
    | Repository Health
    |--------------------------------------------------------------------------
    */

    if (!repositoryUrl) {
      repositoryHealth = {
        score: 0,
        tier: "low",
        repository: null,
      };
    } else if (
      repositoryHealthCache.has(
        repositoryUrl
      )
    ) {
      repositoryHealth =
        repositoryHealthCache.get(
          repositoryUrl
        );
    } else {
      repositoryHealth =
        await getRepositoryHealth(
          repositoryUrl
        );

      repositoryHealthCache.set(
        repositoryUrl,
        repositoryHealth
      );
    }

    /*
    |--------------------------------------------------------------------------
    | Skill Matching
    |--------------------------------------------------------------------------
    |
    | `skills` can now contain:
    |
    | [
    |   {
    |     skill: "react",
    |     proficiency: "beginner",
    |     score: 35
    |   }
    | ]
    |--------------------------------------------------------------------------
    */

    const skillEvaluation =
      evaluateSkillMatch(
        skills,
        issue
      );

    const skillMatch =
      skillEvaluation.skillMatch;

    /*
    |--------------------------------------------------------------------------
    | Issue Difficulty
    |--------------------------------------------------------------------------
    */

    const difficultyEvaluation =
      evaluateIssueDifficulty(
        issue
      );

    const difficulty =
      difficultyEvaluation.difficulty;

    /*
    |--------------------------------------------------------------------------
    | Final Contribution Score
    |--------------------------------------------------------------------------
    */

    const contributionScore =
      calculateContributionScore(
        issue.quality.score,

        repositoryHealth.score,

        skillMatch.score,

        difficulty.score
      );

    /*
    |--------------------------------------------------------------------------
    | Human-readable Explanation
    |--------------------------------------------------------------------------
    */

    const scoreExplanation =
      generateContributionExplanation(
        {
          contributionScore,

          quality:
            issue.quality,

          repositoryHealth,

          skillMatch,

          difficulty,
        }
      );

    /*
    |--------------------------------------------------------------------------
    | Final Issue Object
    |--------------------------------------------------------------------------
    */

    enrichedIssues.push({
      ...issue,

      repositoryHealth,

      skillMatch,

      difficulty,

      contributionScore,

      scoreExplanation,
    });
  }

  /*
  |--------------------------------------------------------------------------
  | Highest Contribution Opportunity First
  |--------------------------------------------------------------------------
    */

  enrichedIssues.sort(
    (a, b) =>
      b.contributionScore -
      a.contributionScore
  );

  /*
  |--------------------------------------------------------------------------
  | Final Response
  |--------------------------------------------------------------------------
  */

  return {
    totalCount:
      response.data.total_count,

    filteredCount:
      enrichedIssues.length,

    developerSkills:
      skills,

    issues:
      enrichedIssues,
  };
};

module.exports = {
  searchIssues,

  calculateContributionScore,
};