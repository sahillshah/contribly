const axios = require("axios");

const {
  buildSkillConfidence,
} = require("./skillConfidenceService");

const {
  buildSkillProficiency,
} = require("./skillProficiencyService");

const {
  analyzeGitHubContributions,
} = require("./githubContributionService");

const githubApi = axios.create({
  baseURL: "https://api.github.com",
  headers: {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
  },
});

/*
|--------------------------------------------------------------------------
| Technology Detection
|--------------------------------------------------------------------------
*/

const TECHNOLOGY_MAP = {
  react: ["react", "react-dom", "react-router-dom"],
  "next.js": ["next"],
  express: ["express"],
  "node.js": ["node"],
  mongodb: ["mongodb", "mongoose"],
  postgresql: ["pg", "postgres", "sequelize"],
  typescript: ["typescript"],
  axios: ["axios"],
  redux: ["redux", "@reduxjs/toolkit", "react-redux"],
  vite: ["vite"],
  tailwind: ["tailwindcss"],
  jest: ["jest"],
  vitest: ["vitest"],
  eslint: ["eslint"],
  prettier: ["prettier"],
  docker: ["dockerode"],
};

const LANGUAGE_MAP = {
  javascript: "javascript",
  typescript: "typescript",
  python: "python",
  java: "java",
  "c++": "cpp",
  cpp: "cpp",
  html: "html",
  css: "css",
};

const PACKAGE_JSON_PATHS = [
  "package.json",
  "client/package.json",
  "server/package.json",
  "frontend/package.json",
  "backend/package.json",
];

/*
|--------------------------------------------------------------------------
| Normalization
|--------------------------------------------------------------------------
*/

const normalizeTechnology = (
  technology
) => {
  if (!technology) {
    return null;
  }

  const normalized =
    technology
      .toLowerCase()
      .trim();

  for (const [
    canonicalTechnology,
    packages,
  ] of Object.entries(
    TECHNOLOGY_MAP
  )) {
    if (
      packages.includes(
        normalized
      )
    ) {
      return canonicalTechnology;
    }
  }

  return null;
};

const normalizeLanguage = (
  language
) => {
  if (!language) {
    return null;
  }

  const normalized =
    language
      .toLowerCase()
      .trim();

  return (
    LANGUAGE_MAP[normalized] ||
    normalized
  );
};

/*
|--------------------------------------------------------------------------
| GitHub API
|--------------------------------------------------------------------------
*/

const getGitHubUser = async (
  username
) => {
  const response =
    await githubApi.get(
      `/users/${encodeURIComponent(
        username
      )}`
    );

  return response.data;
};

const getUserRepositories =
  async (username) => {
    const repositories = [];

    let page = 1;

    while (page <= 3) {
      const response =
        await githubApi.get(
          `/users/${encodeURIComponent(
            username
          )}/repos`,
          {
            params: {
              per_page: 100,
              page,
              type: "owner",
              sort: "updated",
            },
          }
        );

      if (
        response.data.length ===
        0
      ) {
        break;
      }

      repositories.push(
        ...response.data
      );

      if (
        response.data.length <
        100
      ) {
        break;
      }

      page++;
    }

    return repositories;
  };

/*
|--------------------------------------------------------------------------
| Repository Files
|--------------------------------------------------------------------------
*/

const getRepositoryFile =
  async (
    owner,
    repo,
    filePath
  ) => {
    try {
      const response =
        await githubApi.get(
          `/repos/${encodeURIComponent(
            owner
          )}/${encodeURIComponent(
            repo
          )}/contents/${filePath}`
        );

      if (
        !response.data?.content
      ) {
        return null;
      }

      const content =
        Buffer.from(
          response.data.content,
          "base64"
        ).toString("utf-8");

      return {
        path: filePath,
        content,
      };
    } catch (error) {
      if (
        error.response?.status !==
        404
      ) {
        console.error(
          `Repository file error (${owner}/${repo}/${filePath}):`,
          error.response?.data ||
            error.message
        );
      }

      return null;
    }
  };

const getRepositoryPackageJsons =
  async (
    owner,
    repo
  ) => {
    const packageFiles = [];

    for (const filePath of PACKAGE_JSON_PATHS) {
      const file =
        await getRepositoryFile(
          owner,
          repo,
          filePath
        );

      if (!file) {
        continue;
      }

      try {
        const data =
          JSON.parse(
            file.content
          );

        packageFiles.push({
          path: file.path,
          data,
        });
      } catch (error) {
        console.error(
          `Invalid package.json (${owner}/${repo}/${filePath}):`,
          error.message
        );
      }
    }

    return packageFiles;
  };

const getRepositoryPackageJson =
  async (
    owner,
    repo
  ) => {
    const packageFiles =
      await getRepositoryPackageJsons(
        owner,
        repo
      );

    return (
      packageFiles[0] ||
      null
    );
  };

/*
|--------------------------------------------------------------------------
| Package Analysis
|--------------------------------------------------------------------------
*/

const extractPackageNames = (
  packageJson
) => {
  if (!packageJson) {
    return [];
  }

  return [
    ...Object.keys(
      packageJson.dependencies ||
        {}
    ),

    ...Object.keys(
      packageJson.devDependencies ||
        {}
    ),
  ];
};

const extractPackageEvidence = (
  packageJson,
  repositoryName
) => {
  if (!packageJson) {
    return [];
  }

  const evidence = [];

  for (const packageName of Object.keys(
    packageJson.dependencies || {}
  )) {
    evidence.push({
      package: packageName,
      source: "dependency",
      repository:
        repositoryName,
      packageJsonPath:
        packageJson.path,
    });
  }

  for (const packageName of Object.keys(
    packageJson.devDependencies ||
      {}
  )) {
    evidence.push({
      package: packageName,
      source: "devDependency",
      repository:
        repositoryName,
      packageJsonPath:
        packageJson.path,
    });
  }

  return evidence;
};

const detectTechnologiesFromPackages =
  (packageNames) => {
    const detected =
      new Set();

    for (const packageName of packageNames) {
      const normalizedPackage =
        packageName
          .toLowerCase()
          .trim();

      const technology =
        normalizeTechnology(
          normalizedPackage
        );

      if (technology) {
        detected.add(
          technology
        );
      }
    }

    return Array.from(
      detected
    );
  };

const analyzePackageTechnologies =
  (
    packageFiles,
    repositoryName
  ) => {
    const technologyEvidence =
      new Map();

    for (const packageFile of packageFiles) {
      const dependencies =
        packageFile.data
          ?.dependencies || {};

      const devDependencies =
        packageFile.data
          ?.devDependencies || {};

      for (const packageName of Object.keys(
        dependencies
      )) {
        const technology =
          normalizeTechnology(
            packageName
          );

        if (!technology) {
          continue;
        }

        if (
          !technologyEvidence.has(
            technology
          )
        ) {
          technologyEvidence.set(
            technology,
            []
          );
        }

        technologyEvidence
          .get(technology)
          .push({
            source:
              "dependency",

            repository:
              repositoryName,

            package:
              packageName,

            packageJsonPath:
              packageFile.path,
          });
      }

      for (const packageName of Object.keys(
        devDependencies
      )) {
        const technology =
          normalizeTechnology(
            packageName
          );

        if (!technology) {
          continue;
        }

        if (
          !technologyEvidence.has(
            technology
          )
        ) {
          technologyEvidence.set(
            technology,
            []
          );
        }

        technologyEvidence
          .get(technology)
          .push({
            source:
              "devDependency",

            repository:
              repositoryName,

            package:
              packageName,

            packageJsonPath:
              packageFile.path,
          });
      }
    }

    return technologyEvidence;
  };

/*
|--------------------------------------------------------------------------
| Repository Analysis
|--------------------------------------------------------------------------
*/

const analyzeRepository =
  async (repository) => {
    const owner =
      repository.owner?.login;

    const repo =
      repository.name;

    if (!owner || !repo) {
      return {
        name: repo || null,

        fullName:
          repository.full_name ||
          null,

        language:
          normalizeLanguage(
            repository.language
          ),

        topics:
          repository.topics || [],

        technologies: [],

        technologyEvidence: [],

        packageJsonFound:
          false,

        packageJsonPaths: [],
      };
    }

    const packageFiles =
      await getRepositoryPackageJsons(
        owner,
        repo
      );

    const allPackageNames = [];

    for (const packageFile of packageFiles) {
      allPackageNames.push(
        ...extractPackageNames(
          packageFile.data
        )
      );
    }

    const technologies =
      detectTechnologiesFromPackages(
        allPackageNames
      );

    const technologyEvidenceMap =
      analyzePackageTechnologies(
        packageFiles,
        repository.full_name
      );

    const technologyEvidence =
      Array.from(
        technologyEvidenceMap.entries()
      ).map(
        ([
          technology,
          evidence,
        ]) => ({
          technology,
          evidence,
        })
      );

    return {
      name:
        repository.name,

      fullName:
        repository.full_name,

      language:
        normalizeLanguage(
          repository.language
        ),

      topics:
        repository.topics || [],

      technologies,

      technologyEvidence,

      packageJsonFound:
        packageFiles.length > 0,

      packageJsonPaths:
        packageFiles.map(
          (file) => file.path
        ),
    };
  };

/*
|--------------------------------------------------------------------------
| Language Analysis
|--------------------------------------------------------------------------
*/

const calculateLanguageScore =
  (repositories) => {
    const languageUsage = {};

    for (const repository of repositories) {
      const language =
        normalizeLanguage(
          repository.language
        );

      if (!language) {
        continue;
      }

      languageUsage[language] =
        (languageUsage[language] ||
          0) + 1;
    }

    const totalRepositories =
      Object.values(
        languageUsage
      ).reduce(
        (total, count) =>
          total + count,
        0
      );

    if (
      totalRepositories === 0
    ) {
      return [];
    }

    return Object.entries(
      languageUsage
    )
      .map(
        ([
          language,
          count,
        ]) => ({
          skill: language,

          repositories: count,

          percentage:
            Math.round(
              (count /
                totalRepositories) *
                100
            ),
        })
      )
      .sort(
        (a, b) =>
          b.repositories -
          a.repositories
      );
  };

/*
|--------------------------------------------------------------------------
| Skill Evidence
|--------------------------------------------------------------------------
*/

const buildSkillEvidence = ({
  repositories,
  repositoryAnalysis,
}) => {
  const evidenceMap =
    new Map();

  const addEvidence = (
    skill,
    evidence
  ) => {
    if (!skill) {
      return;
    }

    if (
      !evidenceMap.has(skill)
    ) {
      evidenceMap.set(
        skill,
        []
      );
    }

    evidenceMap
      .get(skill)
      .push(evidence);
  };

  /*
  |--------------------------------------------------------------------------
  | Repository Languages
  |--------------------------------------------------------------------------
  */

  for (const repository of repositories) {
    const language =
      normalizeLanguage(
        repository.language
      );

    if (!language) {
      continue;
    }

    addEvidence(
      language,
      {
        source: "language",

        repository:
          repository.full_name,

        details:
          `Repository uses ${language}`,
      }
    );
  }

  /*
  |--------------------------------------------------------------------------
  | Package Technologies
  |--------------------------------------------------------------------------
  */

  for (const repository of repositoryAnalysis) {
    for (const technologyInfo of
      repository.technologyEvidence ||
      []) {
      for (const evidence of
        technologyInfo.evidence ||
        []) {
        addEvidence(
          technologyInfo.technology,
          {
            source:
              evidence.source,

            repository:
              evidence.repository,

            package:
              evidence.package,

            packageJsonPath:
              evidence.packageJsonPath,

            details:
              `Found ${evidence.package} in ${evidence.packageJsonPath}`,
          }
        );
      }
    }

    /*
    |--------------------------------------------------------------------------
    | Repository Topics
    |--------------------------------------------------------------------------
    */

    for (const topic of
      repository.topics || []) {
      const normalizedTopic =
        normalizeTechnology(
          topic
        ) ||
        normalizeLanguage(
          topic
        );

      if (!normalizedTopic) {
        continue;
      }

      addEvidence(
        normalizedTopic,
        {
          source: "topic",

          repository:
            repository.fullName,

          details:
            `Repository topic: ${topic}`,
        }
      );
    }
  }

  return evidenceMap;
};

/*
|--------------------------------------------------------------------------
| Contribution Evidence
|--------------------------------------------------------------------------
*/

const addContributionEvidence = ({
  skillEvidenceMap,
  repositories,
  contributionData,
}) => {
  if (!contributionData) {
    return;
  }

  /*
  |--------------------------------------------------------------------------
  | Repository lookup
  |--------------------------------------------------------------------------
  */

  const repositoryMap =
    new Map();

  for (const repository of repositories) {
    if (repository.full_name) {
      repositoryMap.set(
        repository.full_name,
        repository
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | Skill-specific contribution evidence
  |--------------------------------------------------------------------------
  */

  for (const skillContribution of
    contributionData.skillContributions ||
    []) {
    const skill =
      skillContribution.skill;

    if (!skill) {
      continue;
    }

    if (
      !skillEvidenceMap.has(
        skill
      )
    ) {
      skillEvidenceMap.set(
        skill,
        []
      );
    }

    for (const evidence of
      skillContribution.evidence ||
      []) {
      skillEvidenceMap
        .get(skill)
        .push({
          source:
            evidence.source ||
            "contribution",

          contributionType:
            evidence.contributionType ||
            "commit",

          repository:
            evidence.repository ||
            null,

          sha:
            evidence.sha ||
            null,

          file:
            evidence.file ||
            null,

          additions:
            evidence.additions ||
            0,

          deletions:
            evidence.deletions ||
            0,

          changes:
            evidence.changes ||
            0,

          details:
            evidence.details ||
            `User contributed to ${skill}`,
        });
    }
  }

  /*
  |--------------------------------------------------------------------------
  | Fallback: commit -> repository language
  |--------------------------------------------------------------------------
  */

  for (const commit of
    contributionData.commits ||
    []) {
    const repository =
      repositoryMap.get(
        commit.repository
      );

    if (!repository) {
      continue;
    }

    const language =
      normalizeLanguage(
        repository.language
      );

    if (!language) {
      continue;
    }

    if (
      !skillEvidenceMap.has(
        language
      )
    ) {
      skillEvidenceMap.set(
        language,
        []
      );
    }

    /*
    |--------------------------------------------------------------------------
    | Only add fallback evidence when
    | no file-level evidence exists.
    |--------------------------------------------------------------------------
    */

    const hasFileEvidence =
      (commit.changedFiles ||
        []).some(
        (file) =>
          (file.skills || [])
            .length > 0
      );

    if (!hasFileEvidence) {
      skillEvidenceMap
        .get(language)
        .push({
          source:
            "contribution",

          contributionType:
            "commit",

          repository:
            commit.repository,

          sha:
            commit.sha,

          details:
            `User authored a commit in ${commit.repository}`,
        });
    }
  }

  /*
  |--------------------------------------------------------------------------
  | Pull Requests
  |--------------------------------------------------------------------------
  */

  for (const pullRequest of
    contributionData.pullRequests ||
    []) {
    const repositoryUrl =
      pullRequest.repository;

    if (!repositoryUrl) {
      continue;
    }

    const repository =
      repositories.find(
        (item) =>
          repositoryUrl.endsWith(
            `/${item.full_name}`
          )
      );

    if (!repository) {
      continue;
    }

    const language =
      normalizeLanguage(
        repository.language
      );

    if (!language) {
      continue;
    }

    if (
      !skillEvidenceMap.has(
        language
      )
    ) {
      skillEvidenceMap.set(
        language,
        []
      );
    }

    skillEvidenceMap
      .get(language)
      .push({
        source:
          "contribution",

        contributionType:
          "pull-request",

        repository:
          repository.full_name,

        details:
          `User authored a pull request in ${repository.full_name}`,
      });
  }

  /*
  |--------------------------------------------------------------------------
  | Authored Issues
  |--------------------------------------------------------------------------
  */

  for (const issue of
    contributionData.issues ||
    []) {
    const repositoryUrl =
      issue.repository;

    if (!repositoryUrl) {
      continue;
    }

    const repository =
      repositories.find(
        (item) =>
          repositoryUrl.endsWith(
            `/${item.full_name}`
          )
      );

    if (!repository) {
      continue;
    }

    const language =
      normalizeLanguage(
        repository.language
      );

    if (!language) {
      continue;
    }

    if (
      !skillEvidenceMap.has(
        language
      )
    ) {
      skillEvidenceMap.set(
        language,
        []
      );
    }

    skillEvidenceMap
      .get(language)
      .push({
        source:
          "contribution",

        contributionType:
          "issue",

        repository:
          repository.full_name,

        details:
          `User authored an issue in ${repository.full_name}`,
      });
  }
};

/*
|--------------------------------------------------------------------------
| Main GitHub Profile Analysis
|--------------------------------------------------------------------------
*/

const analyzeGitHubProfile =
  async (username) => {
    if (
      !username ||
      !username.trim()
    ) {
      throw new Error(
        "GitHub username is required"
      );
    }

    const cleanUsername =
      username.trim();

    /*
    |--------------------------------------------------------------------------
    | Basic profile
    |--------------------------------------------------------------------------
    */

    const user =
      await getGitHubUser(
        cleanUsername
      );

    /*
    |--------------------------------------------------------------------------
    | Repositories
    |--------------------------------------------------------------------------
    */

    const repositories =
      await getUserRepositories(
        cleanUsername
      );

    /*
    |--------------------------------------------------------------------------
    | Language analysis
    |--------------------------------------------------------------------------
    */

    const languageAnalysis =
      calculateLanguageScore(
        repositories
      );

    /*
    |--------------------------------------------------------------------------
    | Repository analysis
    |--------------------------------------------------------------------------
    */

    const repositoryAnalysis =
      [];

    for (const repository of repositories) {
      const analysis =
        await analyzeRepository(
          repository
        );

      repositoryAnalysis.push(
        analysis
      );
    }

    /*
    |--------------------------------------------------------------------------
    | Technologies
    |--------------------------------------------------------------------------
    */

    const detectedTechnologies =
      new Set();

    for (const repository of
      repositoryAnalysis) {
      for (const technology of
        repository.technologies) {
        detectedTechnologies.add(
          technology
        );
      }
    }

    /*
    |--------------------------------------------------------------------------
    | Base skill evidence
    |--------------------------------------------------------------------------
    */

    const skillEvidence =
      buildSkillEvidence({
        repositories,
        repositoryAnalysis,
      });

    /*
    |--------------------------------------------------------------------------
    | Contribution analysis
    |--------------------------------------------------------------------------
    */

    const contributionDepth =
      await analyzeGitHubContributions({
        username:
          cleanUsername,

        repositories,
      });

    /*
    |--------------------------------------------------------------------------
    | Add contribution evidence
    |--------------------------------------------------------------------------
    */

    addContributionEvidence({
      skillEvidenceMap:
        skillEvidence,

      repositories,

      contributionData:
        contributionDepth,
    });

    /*
    |--------------------------------------------------------------------------
    | Skill confidence
    |--------------------------------------------------------------------------
    */

    const skillConfidence =
      buildSkillConfidence(
        skillEvidence
      );

    /*
    |--------------------------------------------------------------------------
    | Skill proficiency
    |--------------------------------------------------------------------------
    | IMPORTANT:
    | Pass both confidence AND
    | skill-specific contributions.
    |--------------------------------------------------------------------------
    */

    const skillProficiency =
      buildSkillProficiency({
        skillConfidence,

        skillContributions:
          contributionDepth.skillContributions ||
          [],
      });

    /*
    |--------------------------------------------------------------------------
    | Final skills
    |--------------------------------------------------------------------------
    */

    const skills = new Set(
      skillConfidence.map(
        (item) => item.skill
      )
    );

    /*
    |--------------------------------------------------------------------------
    | Repository statistics
    |--------------------------------------------------------------------------
    */

    const totalStars =
      repositories.reduce(
        (
          total,
          repository
        ) =>
          total +
          (repository.stargazers_count ||
            0),
        0
      );

    const totalForks =
      repositories.reduce(
        (
          total,
          repository
        ) =>
          total +
          (repository.forks_count ||
            0),
        0
      );

    /*
    |--------------------------------------------------------------------------
    | Final response
    |--------------------------------------------------------------------------
    */

    return {
      profile: {
        username:
          user.login,

        name:
          user.name,

        avatar:
          user.avatar_url,

        bio:
          user.bio,

        profileUrl:
          user.html_url,

        publicRepositories:
          user.public_repos,

        followers:
          user.followers,

        following:
          user.following,

        createdAt:
          user.created_at,
      },

      repositories: {
        analyzed:
          repositories.length,

        totalStars,

        totalForks,
      },

      skills:
        Array.from(skills),

      skillConfidence,

      skillProficiency,

      contributionDepth,

      languageAnalysis,

      technologies:
        Array.from(
          detectedTechnologies
        ),

      repositoryAnalysis,
    };
  };

module.exports = {
  normalizeLanguage,
  normalizeTechnology,
  calculateLanguageScore,
  getGitHubUser,
  getUserRepositories,
  getRepositoryFile,
  getRepositoryPackageJson,
  getRepositoryPackageJsons,
  extractPackageNames,
  extractPackageEvidence,
  detectTechnologiesFromPackages,
  analyzePackageTechnologies,
  analyzeRepository,
  buildSkillEvidence,
  addContributionEvidence,
  analyzeGitHubProfile,
};