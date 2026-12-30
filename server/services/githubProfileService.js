const { githubApi, runWithConcurrency } = require("./githubClient");
const { CACHE_TTL, getOrSet } = require("./cacheService");
const { buildSkillConfidence } = require("./skillConfidenceService");
const { buildSkillProficiency } = require("./skillProficiencyService");
const { analyzeGitHubContributions } = require("./githubContributionService");

const MAX_REPOS_TO_INSPECT = process.env.GITHUB_TOKEN ? 12 : 2;
const CONCURRENCY_LIMIT = 5;

const JS_ECOSYSTEM_LANGUAGES = new Set([
  "javascript",
  "typescript",
  "html",
  "css",
  "vue",
  "svelte",
]);

const TECHNOLOGY_MAP = {
  react: ["react", "react-dom", "react-router-dom"],
  "next.js": ["next"],
  express: ["express"],
  "node.js": ["node"],
  mongodb: ["mongodb", "mongoose"],
  postgresql: ["pg", "postgres", "sequelize", "prisma", "@prisma/client"],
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
  redis: ["redis", "ioredis"],
  graphql: ["graphql", "@apollo/client", "apollo-server"],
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

const normalizeTechnology = (technology) => {
  if (!technology) return null;
  const normalized = technology.toLowerCase().trim();

  for (const [canonicalTechnology, packages] of Object.entries(TECHNOLOGY_MAP)) {
    if (packages.includes(normalized)) {
      return canonicalTechnology;
    }
  }
  return null;
};

const normalizeLanguage = (language) => {
  if (!language) return null;
  const normalized = language.toLowerCase().trim();
  return LANGUAGE_MAP[normalized] || normalized;
};

const getGitHubUser = async (username) => {
  const response = await githubApi.get(`/users/${encodeURIComponent(username)}`);
  return response.data;
};

const getUserRepositories = async (username) => {
  const repositories = [];
  let page = 1;

  while (page <= 2) {
    const response = await githubApi.get(
      `/users/${encodeURIComponent(username)}/repos`,
      {
        params: {
          per_page: 100,
          page,
          type: "owner",
          sort: "updated",
        },
      }
    );

    if (response.data.length === 0) break;
    repositories.push(...response.data);
    if (response.data.length < 100) break;
    page++;
  }

  return repositories;
};

// Remember absent manifests only for the same public repository revision.
const absent = new (require("node-cache"))({ stdTTL: 43200, checkperiod: 600 });
const getRepositoryFile = async (owner, repo, filePath, revision, refresh) => {
  const key = revision && JSON.stringify([owner, repo, revision, filePath]);
  if (key && !refresh && absent.has(key)) return null;
  try {
    const response = await githubApi.get(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        repo
      )}/contents/${filePath}`
    );

    if (key) absent.del(key);
    if (!response.data?.content) return null;

    const content = Buffer.from(response.data.content, "base64").toString("utf-8");
    return { path: filePath, content };
  } catch (error) {
    if (error.code === "CIRCUIT_OPEN" || error.statusCode === 429) throw error;
    if (key && error.response?.status === 404) {
      if (absent.getStats().keys >= 2000) absent.del(absent.keys()[0]);
      absent.set(key, true);
    }
    if (error.response?.status !== 404) {
      console.error(
        `Repository file error (${owner}/${repo}/${filePath}):`,
        error.response?.data?.message || error.message
      );
    }
    return null;
  }
};

const getRepositoryPackageJsons = async (owner, repo, revision, refresh) => {
  const files = await runWithConcurrency(
    PACKAGE_JSON_PATHS, 2, filePath => getRepositoryFile(owner, repo, filePath, revision, refresh)
  );

  const packageFiles = [];
  for (const file of files) {
    if (!file) continue;
    try {
      packageFiles.push({
        path: file.path,
        data: JSON.parse(file.content),
      });
    } catch (error) {
      console.error(
        `Invalid package.json (${owner}/${repo}/${file.path}):`,
        error.message
      );
    }
  }

  return packageFiles;
};

const getRepositoryPackageJson = async (owner, repo) => {
  const packageFiles = await getRepositoryPackageJsons(owner, repo);
  return packageFiles[0] || null;
};

const extractPackageNames = (packageJson) => {
  if (!packageJson) return [];
  return [
    ...Object.keys(packageJson.dependencies || {}),
    ...Object.keys(packageJson.devDependencies || {}),
  ];
};

const extractPackageEvidence = (packageJson, repositoryName) => {
  if (!packageJson) return [];
  const evidence = [];

  for (const packageName of Object.keys(packageJson.dependencies || {})) {
    evidence.push({
      package: packageName,
      source: "dependency",
      repository: repositoryName,
      packageJsonPath: packageJson.path,
    });
  }

  for (const packageName of Object.keys(packageJson.devDependencies || {})) {
    evidence.push({
      package: packageName,
      source: "devDependency",
      repository: repositoryName,
      packageJsonPath: packageJson.path,
    });
  }

  return evidence;
};

const detectTechnologiesFromPackages = (packageNames) => {
  const detected = new Set();
  for (const packageName of packageNames) {
    const technology = normalizeTechnology(packageName);
    if (technology) detected.add(technology);
  }
  return Array.from(detected);
};

const analyzePackageTechnologies = (packageFiles, repositoryName) => {
  const technologyEvidence = new Map();

  const record = (technology, entry) => {
    if (!technologyEvidence.has(technology)) {
      technologyEvidence.set(technology, []);
    }
    technologyEvidence.get(technology).push(entry);
  };

  for (const packageFile of packageFiles) {
    const dependencies = packageFile.data?.dependencies || {};
    const devDependencies = packageFile.data?.devDependencies || {};

    for (const packageName of Object.keys(dependencies)) {
      const technology = normalizeTechnology(packageName);
      if (technology) {
        record(technology, {
          source: "dependency",
          repository: repositoryName,
          package: packageName,
          packageJsonPath: packageFile.path,
        });
      }
    }

    for (const packageName of Object.keys(devDependencies)) {
      const technology = normalizeTechnology(packageName);
      if (technology) {
        record(technology, {
          source: "devDependency",
          repository: repositoryName,
          package: packageName,
          packageJsonPath: packageFile.path,
        });
      }
    }
  }

  return technologyEvidence;
};

const analyzeRepository = async (repository, shouldScanPackages = true, refresh = false) => {
  const revision = repository.private === false && repository.pushed_at
    ? [repository.id, repository.default_branch, repository.pushed_at] : null;
  const owner = repository.owner?.login;
  const repo = repository.name;
  const normalizedLang = normalizeLanguage(repository.language);

  const baseInfo = {
    name: repository.name || null,
    fullName: repository.full_name || null,
    url: repository.html_url || null,
    language: normalizedLang,
    stars: repository.stargazers_count || 0,
    forks: repository.forks_count || 0,
    updatedAt: repository.updated_at || null,
    topics: repository.topics || [],
    technologies: [],
    technologyEvidence: [],
    packageJsonFound: false,
    packageJsonPaths: [],
  };

  if (!owner || !repo || !shouldScanPackages) {
    return baseInfo;
  }

  if (normalizedLang && !JS_ECOSYSTEM_LANGUAGES.has(normalizedLang)) {
    const info=await require('./manifestService').evidenceFor(normalizedLang,repository.full_name,path=>getRepositoryFile(owner,repo,path,revision,refresh))
    return {...baseInfo,...info};
  }

  const packageFiles = await getRepositoryPackageJsons(owner, repo, revision, refresh);
  const allPackageNames = packageFiles.flatMap((file) =>
    extractPackageNames(file.data)
  );
  const technologies = detectTechnologiesFromPackages(allPackageNames);
  const technologyEvidenceMap = analyzePackageTechnologies(
    packageFiles,
    repository.full_name
  );

  return {
    ...baseInfo,
    technologies,
    technologyEvidence: Array.from(technologyEvidenceMap.entries()).map(
      ([technology, evidence]) => ({ technology, evidence })
    ),
    packageJsonFound: packageFiles.length > 0,
    packageJsonPaths: packageFiles.map((file) => file.path),
  };
};

const calculateLanguageScore = (repositories) => {
  const languageUsage = {};

  for (const repository of repositories) {
    const language = normalizeLanguage(repository.language);
    if (!language) continue;
    languageUsage[language] = (languageUsage[language] || 0) + 1;
  }

  const totalRepositories = Object.values(languageUsage).reduce(
    (total, count) => total + count,
    0
  );

  if (totalRepositories === 0) return [];

  return Object.entries(languageUsage)
    .map(([language, count]) => ({
      skill: language,
      language,
      repositories: count,
      percentage: Math.round((count / totalRepositories) * 100),
    }))
    .sort((a, b) => b.repositories - a.repositories);
};

const buildSkillEvidence = ({ repositories, repositoryAnalysis }) => {
  const evidenceMap = new Map();

  const addEvidence = (skill, evidence) => {
    if (!skill) return;
    if (!evidenceMap.has(skill)) evidenceMap.set(skill, []);
    evidenceMap.get(skill).push(evidence);
  };

  for (const repository of repositories) {
    const language = normalizeLanguage(repository.language);
    if (!language) continue;

    addEvidence(language, {
      source: "language",
      repository: repository.full_name,
      details: `Repository uses ${language}`,
    });
  }

  for (const repository of repositoryAnalysis) {
    for (const technologyInfo of repository.technologyEvidence || []) {
      for (const evidence of technologyInfo.evidence || []) {
        addEvidence(technologyInfo.technology, {
          source: evidence.source,
          repository: evidence.repository,
          package: evidence.package,
          packageJsonPath: evidence.packageJsonPath,
          details: `Found ${evidence.package} in ${evidence.packageJsonPath}`,
        });
      }
    }

    for (const topic of repository.topics || []) {
      const normalizedTopic =
        normalizeTechnology(topic) || normalizeLanguage(topic);
      if (!normalizedTopic) continue;

      addEvidence(normalizedTopic, {
        source: "topic",
        repository: repository.fullName,
        details: `Repository topic: ${topic}`,
      });
    }
  }

  return evidenceMap;
};

const addContributionEvidence = ({
  skillEvidenceMap,
  repositories,
  contributionData,
}) => {
  if (!contributionData) return;

  const repositoryMap = new Map();
  for (const repository of repositories) {
    if (repository.full_name) {
      repositoryMap.set(repository.full_name, repository);
    }
  }

  const pushEvidence = (skill, entry) => {
    if (!skill) return;
    if (!skillEvidenceMap.has(skill)) skillEvidenceMap.set(skill, []);
    skillEvidenceMap.get(skill).push(entry);
  };

  for (const skillContribution of contributionData.skillContributions || []) {
    for (const evidence of skillContribution.evidence || []) {
      pushEvidence(skillContribution.skill, {
        source: evidence.source || "contribution",
        contributionType: evidence.contributionType || "commit",
        repository: evidence.repository || null,
        sha: evidence.sha || null,
        file: evidence.file || null,
        additions: evidence.additions || 0,
        deletions: evidence.deletions || 0,
        changes: evidence.changes || 0,
        details:
          evidence.details || `User contributed to ${skillContribution.skill}`,
      });
    }
  }

  for (const commit of contributionData.commits || []) {
    const repository = repositoryMap.get(commit.repository);
    if (!repository) continue;

    const language = normalizeLanguage(repository.language);
    if (!language) continue;

    const hasSkillEvidence = (commit.detectedSkills || []).length > 0;
    if (!hasSkillEvidence) {
      pushEvidence(language, {
        source: "contribution",
        contributionType: "commit",
        repository: commit.repository,
        sha: commit.sha,
        details: `User authored a commit in ${commit.repository}`,
      });
    }
  }

  const addRepoActivity = (items, type) => {
    for (const item of items || []) {
      if (!item.repository) continue;
      const repository = repositories.find((r) =>
        item.repository.endsWith(`/${r.full_name}`)
      );
      if (!repository) continue;

      const language = normalizeLanguage(repository.language);
      if (!language) continue;

      pushEvidence(language, {
        source: "contribution",
        contributionType: type,
        repository: repository.full_name,
        details: `User authored a ${type} in ${repository.full_name}`,
      });
    }
  };

  addRepoActivity(contributionData.pullRequests, "pull-request");
  addRepoActivity(contributionData.issues, "issue");
};

const analyzeGitHubProfile = async (username, { forceRefresh = false } = {}) => {
  if (!username || !username.trim()) {
    throw new Error("GitHub username is required");
  }

  const cleanUsername = username.trim();
  const cacheKey = `profile:analysis:${cleanUsername.toLowerCase()}`;

  const runAnalysis = async () => {
    const [user, allRepositories] = await Promise.all([
      getGitHubUser(cleanUsername),
      getUserRepositories(cleanUsername),
    ]);

    const ownRepositories = allRepositories.filter((repo) => !repo.fork);
    const repositories =
      ownRepositories;

    const languageAnalysis = calculateLanguageScore(repositories);

    const [repositoryAnalysis, contributionDepth] = await Promise.all([
      runWithConcurrency(repositories, CONCURRENCY_LIMIT, (repository, index) =>
        analyzeRepository(repository, index < MAX_REPOS_TO_INSPECT, forceRefresh)
      ),
      analyzeGitHubContributions({
        username: cleanUsername,
        repositories,
      }),
    ]);

    const detectedTechnologies = new Set();
    for (const repository of repositoryAnalysis) {
      for (const technology of repository.technologies) {
        detectedTechnologies.add(technology);
      }
    }

    const skillEvidence = buildSkillEvidence({
      repositories,
      repositoryAnalysis,
    });

    addContributionEvidence({
      skillEvidenceMap: skillEvidence,
      repositories,
      contributionData: contributionDepth,
    });

    const skillConfidence = buildSkillConfidence(skillEvidence);
    const skillProficiency = buildSkillProficiency({
      skillConfidence,
      skillContributions: contributionDepth.skillContributions || [],
    });

    const skills = Array.from(
      new Set(skillConfidence.map((item) => item.skill))
    );

    const totalStars = repositories.reduce(
      (total, repo) => total + (repo.stargazers_count || 0),
      0
    );
    const totalForks = repositories.reduce(
      (total, repo) => total + (repo.forks_count || 0),
      0
    );

    return {
      profile: {
        username: user.login,
        githubUsername: user.login,
        name: user.name,
        avatar: user.avatar_url,
        bio: user.bio,
        location: user.location,
        profileUrl: user.html_url,
        publicRepositories: user.public_repos,
        followers: user.followers,
        following: user.following,
        createdAt: user.created_at,
      },
      repositories: {
        analyzed: repositories.length,
        forksExcluded: allRepositories.length - ownRepositories.length,
        totalStars,
        totalForks,
      },
      skills,
      skillConfidence,
      skillProficiency,
      contributionDepth,
      languageAnalysis,
      technologies: Array.from(detectedTechnologies),
      repositoryAnalysis: repositoryAnalysis.slice(0, 20),
    };
  };

  return getOrSet(cacheKey, CACHE_TTL.PROFILE, runAnalysis, forceRefresh);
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