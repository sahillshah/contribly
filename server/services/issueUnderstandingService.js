const axios = require("axios");

const githubApi = axios.create({
  baseURL: "https://api.github.com",
  headers: {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Contribly",
    ...(process.env.GITHUB_TOKEN
      ? {
          Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        }
      : {}),
  },
});


/* =========================================================
   REPOSITORY URL
========================================================= */

const parseRepository = (repositoryUrl = "") => {
  if (!repositoryUrl) {
    return null;
  }

  try {
    const cleanUrl = repositoryUrl
      .replace("https://api.github.com/repos/", "")
      .replace("https://github.com/", "")
      .replace(/\.git$/, "")
      .replace(/\/$/, "");

    const parts = cleanUrl.split("/");

    if (parts.length < 2) {
      return null;
    }

    return {
      owner: parts[0],
      repo: parts[1],
    };
  } catch (error) {
    return null;
  }
};


/* =========================================================
   TEXT HELPERS
========================================================= */

const normalizeText = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[`"'()[\]{}<>:;,.!?/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();


const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "this",
  "that",
  "have",
  "has",
  "will",
  "would",
  "should",
  "could",
  "into",
  "when",
  "where",
  "what",
  "which",
  "there",
  "their",
  "they",
  "then",
  "than",
  "been",
  "being",
  "using",
  "use",
  "used",
  "need",
  "needs",
  "issue",
  "please",
  "make",
  "made",
  "does",
  "doesn",
  "not",
  "are",
  "was",
  "were",
  "you",
  "your",
  "can",
  "all",
  "but",
  "our",
  "its",
  "also",
  "only",
  "more",
  "some",
  "any",
  "how",
  "why",
  "add",
  "fix",
  "change",
]);


const extractKeywords = ({
  title = "",
  description = "",
  labels = [],
}) => {
  const labelText = Array.isArray(labels)
    ? labels.join(" ")
    : "";

  const text = normalizeText(
    `${title} ${description} ${labelText}`
  );

  const words = text
    .split(" ")
    .map((word) => word.trim())
    .filter(Boolean)
    .filter((word) => word.length >= 3)
    .filter((word) => !STOP_WORDS.has(word));

  return [...new Set(words)].slice(0, 30);
};


/* =========================================================
   GITHUB CONTENT DECODER
========================================================= */

const decodeGitHubContent = (content) => {
  if (!content) {
    return "";
  }

  try {
    return Buffer.from(
      content.replace(/\n/g, ""),
      "base64"
    ).toString("utf8");
  } catch (error) {
    return "";
  }
};


/* =========================================================
   README
========================================================= */

const extractReadmeSections = (readme = "") => {
  if (!readme) {
    return [];
  }

  return readme
    .split("\n")
    .filter((line) => /^#{1,3}\s+/.test(line))
    .map((line) =>
      line
        .replace(/^#{1,3}\s+/, "")
        .trim()
    )
    .filter(Boolean)
    .slice(0, 20);
};


const getReadmeSummary = (readme = "") => {
  if (!readme) {
    return "";
  }

  const cleaned = readme
    .replace(/```[\s\S]*?```/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\r/g, "")
    .trim();

  return cleaned.slice(0, 1500);
};


/* =========================================================
   FILE RELEVANCE
========================================================= */

const ignoredDirectories = [
  "node_modules/",
  "dist/",
  "build/",
  ".git/",
  "coverage/",
  ".next/",
  ".nuxt/",
  "vendor/",
];


const usefulExtensions = [
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".py",
  ".java",
  ".cpp",
  ".c",
  ".cs",
  ".go",
  ".rs",
  ".php",
  ".rb",
  ".swift",
  ".kt",
  ".vue",
  ".svelte",
  ".html",
  ".css",
  ".scss",
  ".md",
  ".json",
  ".yml",
  ".yaml",
];


const calculateFileRelevance = (
  filePath,
  keywords = []
) => {
  const path = filePath.toLowerCase();

  if (
    ignoredDirectories.some((directory) =>
      path.includes(directory)
    )
  ) {
    return {
      score: 0,
      matchedKeywords: [],
    };
  }

  const extension = usefulExtensions.find(
    (ext) => path.endsWith(ext)
  );

  if (!extension) {
    return {
      score: 0,
      matchedKeywords: [],
    };
  }

  const normalizedPath = normalizeText(
    filePath.replace(/\.[^/.]+$/, "")
  );

  const matchedKeywords = keywords.filter(
    (keyword) =>
      normalizedPath.includes(
        normalizeText(keyword)
      )
  );

  let score = matchedKeywords.length * 15;

  if (
    path.includes("src/") ||
    path.includes("app/") ||
    path.includes("lib/")
  ) {
    score += 5;
  }

  if (
    path.includes("test") ||
    path.includes("spec")
  ) {
    score += 3;
  }

  return {
    score: Math.min(score, 100),
    matchedKeywords,
  };
};


const getFileCategory = (filePath) => {
  const path = filePath.toLowerCase();

  if (
    path.includes("test") ||
    path.includes("spec")
  ) {
    return "Testing";
  }

  if (
    path.includes("config") ||
    path.endsWith(".json") ||
    path.endsWith(".yml") ||
    path.endsWith(".yaml")
  ) {
    return "Configuration";
  }

  if (
    path.endsWith(".md") ||
    path.includes("docs/")
  ) {
    return "Documentation";
  }

  if (
    path.includes("component") ||
    path.endsWith(".jsx") ||
    path.endsWith(".tsx") ||
    path.endsWith(".vue")
  ) {
    return "UI / Component";
  }

  return "Implementation";
};


const findRelevantFileDetails = (
  tree = [],
  keywords = []
) => {
  return tree
    .filter((item) => item.type === "blob")
    .map((item) => {
      const relevance =
        calculateFileRelevance(
          item.path,
          keywords
        );

      return {
        path: item.path,
        score: relevance.score,
        matchedKeywords:
          relevance.matchedKeywords,
        category: getFileCategory(item.path),
      };
    })
    .filter((file) => file.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((file) => ({
      ...file,

      strength:
        file.score >= 30
          ? "strong"
          : file.score >= 15
          ? "medium"
          : "possible",

      reason:
        file.matchedKeywords.length > 0
          ? `This file matches issue keywords: ${file.matchedKeywords
              .slice(0, 4)
              .join(", ")}.`
          : "This file may be related based on its repository location.",
    }));
};


/* =========================================================
   PROBLEM TYPE
========================================================= */

const detectProblemType = (
  title = "",
  description = "",
  labels = []
) => {
  const text = normalizeText(
    `${title} ${description} ${
      Array.isArray(labels)
        ? labels.join(" ")
        : ""
    }`
  );

  if (
    /\b(bug|error|crash|broken|fails|failure|fix)\b/.test(
      text
    )
  ) {
    return "bug-fix";
  }

  if (
    /\b(feature|implement|support|add|introduce)\b/.test(
      text
    )
  ) {
    return "feature";
  }

  if (
    /\b(documentation|docs|readme|guide)\b/.test(
      text
    )
  ) {
    return "documentation";
  }

  if (
    /\b(test|testing|coverage|spec)\b/.test(text)
  ) {
    return "testing";
  }

  if (
    /\b(refactor|cleanup|restructure)\b/.test(text)
  ) {
    return "refactoring";
  }

  if (
    /\b(performance|slow|optimize|optimization)\b/.test(
      text
    )
  ) {
    return "performance";
  }

  if (
    /\b(security|vulnerability|authentication|authorization)\b/.test(
      text
    )
  ) {
    return "security";
  }

  return "general";
};


/* =========================================================
   TECHNOLOGY DETECTION
========================================================= */

const detectTechnologies = ({
  tree = [],
  readme = "",
  issueText = "",
  repository = {},
}) => {
  const text = normalizeText(
    `${readme} ${issueText} ${
      repository.language || ""
    }`
  );

  const technologies = [];

  const checks = [
    ["react", "React"],
    ["nextjs", "Next.js"],
    ["next js", "Next.js"],
    ["vue", "Vue"],
    ["angular", "Angular"],
    ["express", "Express"],
    ["node", "Node.js"],
    ["typescript", "TypeScript"],
    ["javascript", "JavaScript"],
    ["python", "Python"],
    ["django", "Django"],
    ["flask", "Flask"],
    ["java", "Java"],
    ["spring", "Spring"],
    ["c++", "C++"],
    ["golang", "Go"],
    ["rust", "Rust"],
    ["php", "PHP"],
    ["ruby", "Ruby"],
    ["docker", "Docker"],
    ["graphql", "GraphQL"],
    ["mongodb", "MongoDB"],
    ["postgres", "PostgreSQL"],
    ["mysql", "MySQL"],
    ["redis", "Redis"],
  ];

  checks.forEach(([keyword, name]) => {
    if (text.includes(keyword)) {
      if (!technologies.includes(name)) {
        technologies.push(name);
      }
    }
  });

  if (
    repository.language &&
    !technologies.includes(
      repository.language
    )
  ) {
    technologies.unshift(
      repository.language
    );
  }

  return technologies.slice(0, 12);
};


/* =========================================================
   PACKAGE MANAGER
========================================================= */

const detectPackageManager = (
  tree = []
) => {
  const paths = tree
    .filter((item) => item.type === "blob")
    .map((item) => item.path.toLowerCase());

  if (
    paths.includes("pnpm-lock.yaml")
  ) {
    return "pnpm";
  }

  if (
    paths.includes("yarn.lock")
  ) {
    return "yarn";
  }

  if (
    paths.includes("bun.lockb") ||
    paths.includes("bun.lock")
  ) {
    return "bun";
  }

  if (
    paths.includes("package-lock.json")
  ) {
    return "npm";
  }

  if (
    paths.includes("requirements.txt") ||
    paths.includes("pyproject.toml")
  ) {
    return "pip";
  }

  if (
    paths.includes("cargo.toml")
  ) {
    return "cargo";
  }

  return "npm";
};


/* =========================================================
   SETUP PLAN
========================================================= */

const buildSetupPlan = ({
  tree = [],
  readme = "",
  repository = {},
  issueUrl = "",
}) => {
  const paths = tree
    .filter((item) => item.type === "blob")
    .map((item) =>
      item.path.toLowerCase()
    );

  const packageManager =
    detectPackageManager(tree);

  const hasPackageJson =
    paths.includes("package.json");

  const hasEnvExample =
    paths.some(
      (path) =>
        path === ".env.example" ||
        path === ".env.sample" ||
        path.endsWith("/.env.example") ||
        path.endsWith("/.env.sample")
    );

  const hasDocker =
    paths.includes("dockerfile") ||
    paths.includes("docker-compose.yml") ||
    paths.includes("docker-compose.yaml");

  const hasTests =
    paths.some(
      (path) =>
        path.includes("test") ||
        path.includes("spec")
    );

  const installCommands = {
    npm: "npm install",
    yarn: "yarn install",
    pnpm: "pnpm install",
    bun: "bun install",
    pip: "pip install -r requirements.txt",
    cargo: "cargo build",
  };

  const runCommands = {
    npm: "npm run dev",
    yarn: "yarn dev",
    pnpm: "pnpm dev",
    bun: "bun run dev",
    pip: "python main.py",
    cargo: "cargo run",
  };

  const testCommands = {
    npm: "npm test",
    yarn: "yarn test",
    pnpm: "pnpm test",
    bun: "bun test",
    pip: "pytest",
    cargo: "cargo test",
  };

  const steps = [
    {
      id: "clone",
      title: "Clone the repository",
      description:
        "Create your local copy of the repository before making any changes.",
      command: repository.url
        ? `git clone ${repository.url}`
        : "git clone <repository-url>",
      required: true,
    },

    {
      id: "branch",
      title: "Create a feature branch",
      description:
        "Work on a separate branch so your changes stay isolated from the default branch.",
      command:
        "git checkout -b contribly/<short-description>",
      required: true,
    },

    {
      id: "install",
      title: "Install dependencies",
      description: hasPackageJson
        ? `Contribly detected ${packageManager} from the repository structure.`
        : "Install the dependencies required by this project.",
      command:
        installCommands[packageManager] ||
        "Install project dependencies",
      required: true,
    },
  ];

  if (hasEnvExample) {
    steps.push({
      id: "environment",
      title: "Configure environment variables",
      description:
        "An environment example file was detected. Copy it to the expected local environment file and configure the required values.",
      command:
        "cp .env.example .env",
      required: true,
    });
  }

  if (hasDocker) {
    steps.push({
      id: "docker",
      title: "Check Docker setup",
      description:
        "Docker configuration was detected. Check the repository instructions before starting the application.",
      command:
        "docker compose up",
      required: false,
    });
  }

  steps.push({
    id: "run",
    title: "Run the project",
    description:
      "Start the application locally and verify that it works before editing anything.",
    command:
      runCommands[packageManager] ||
      "Run the project using the README instructions",
    required: true,
  });

  if (hasTests) {
    steps.push({
      id: "test",
      title: "Run the existing tests",
      description:
        "Run the project's tests before making changes so you have a baseline.",
      command:
        testCommands[packageManager] ||
        "Run the repository test command",
      required: true,
    });
  }

  steps.push({
    id: "issue",
    title: "Return to the issue",
    description:
      "Once the project runs locally, inspect the relevant files and start implementing the issue.",
    command: issueUrl
      ? `Open issue: ${issueUrl}`
      : "Open the GitHub issue",
    required: true,
  });

  return {
    available: true,

    packageManager,

    hasPackageJson,

    hasEnvExample,

    hasDocker,

    hasTests,

    steps,

    notes: [
      readme
        ? "Repository README was analyzed to build this setup context."
        : "README was not available, so setup commands are based on repository structure.",

      hasEnvExample
        ? "Environment configuration appears to be required."
        : "No environment example file was detected.",

      hasTests
        ? "Test-related files were detected in the repository."
        : "No obvious test files were detected.",
    ],
  };
};


/* =========================================================
   MAIN ISSUE UNDERSTANDING
========================================================= */

const generateIssueUnderstanding = async ({
  title,
  description = "",
  labels = [],
  repository = {},
  url = "",
}) => {
  const keywords = extractKeywords({
    title,
    description,
    labels,
  });

  const problemType =
    detectProblemType(
      title,
      description,
      labels
    );

  let repositoryContext = {
    available: false,
    fileCount: 0,
    stars: 0,
    defaultBranch: "main",
    readmeSections: [],
    readmeExcerpt: "",
    url:
      repository.html_url ||
      repository.url ||
      "",
  };

  let tree = [];
  let readme = "";

  const parsedRepository =
    parseRepository(
      repository.url ||
        repository.html_url ||
        ""
    );

  if (parsedRepository) {
    try {
      const repoResponse =
        await githubApi.get(
          `/repos/${parsedRepository.owner}/${parsedRepository.repo}`
        );

      const repoData =
        repoResponse.data;

      repositoryContext = {
        available: true,

        fileCount: 0,

        stars:
          repoData.stargazers_count || 0,

        defaultBranch:
          repoData.default_branch ||
          "main",

        language:
          repoData.language ||
          null,

        description:
          repoData.description ||
          null,

        license:
          repoData.license?.spdx_id ||
          null,

        readmeSections: [],

        readmeExcerpt: "",

        url:
          repoData.html_url ||
          repository.url ||
          "",
      };


      /* -----------------------------------------------------
         README
      ----------------------------------------------------- */

      try {
        const readmeResponse =
          await githubApi.get(
            `/repos/${parsedRepository.owner}/${parsedRepository.repo}/readme`
          );

        readme =
          decodeGitHubContent(
            readmeResponse.data.content
          );

        repositoryContext.readmeSections =
          extractReadmeSections(
            readme
          );

        repositoryContext.readmeExcerpt =
          getReadmeSummary(readme);

      } catch (error) {
        console.log(
          "README unavailable for repository."
        );
      }


      /* -----------------------------------------------------
         REPOSITORY TREE
      ----------------------------------------------------- */

      try {
        const treeResponse =
          await githubApi.get(
            `/repos/${parsedRepository.owner}/${parsedRepository.repo}/git/trees/${repoData.default_branch}`,
            {
              params: {
                recursive: 1,
              },
            }
          );

        tree =
          treeResponse.data.tree || [];

        repositoryContext.fileCount =
          tree.filter(
            (item) =>
              item.type === "blob"
          ).length;

      } catch (error) {
        console.log(
          "Repository tree unavailable."
        );
      }

    } catch (error) {
      console.error(
        "Repository context error:",
        error.response?.data ||
          error.message
      );
    }
  }


  /* =========================================================
     TECHNOLOGIES
  ========================================================= */

  const issueText =
    `${title} ${description}`;

  const technologies =
    detectTechnologies({
      tree,
      readme,
      issueText,
      repository,
    });


  /* =========================================================
     RELEVANT FILES
  ========================================================= */

  const relevantFileDetails =
    findRelevantFileDetails(
      tree,
      keywords
    );

  const relevantFiles =
    relevantFileDetails.map(
      (file) => file.path
    );


  /* =========================================================
     SETUP PLAN
  ========================================================= */

  const setupPlan =
    buildSetupPlan({
      tree,
      readme,

      repository: {
        ...repository,

        url:
          repositoryContext.url ||
          repository.url ||
          "",
      },

      issueUrl: url,
    });


  /* =========================================================
     ISSUE SUMMARY
  ========================================================= */

  const summary =
    description.trim()
      ? description
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 500)
      : `This ${problemType} issue requires changes in the ${
          repositoryContext.language ||
          "project"
        } codebase.`;


  /* =========================================================
     WHAT NEEDS TO CHANGE
     IMPORTANT: ARRAY
========================================================= */

  let whatNeedsToChange = [
    "Inspect the relevant repository files.",
    "Understand or reproduce the issue.",
    "Implement the smallest change that satisfies the issue requirements.",
  ];


  if (problemType === "bug-fix") {
    whatNeedsToChange = [
      "Reproduce the reported problem.",
      "Trace the affected code path.",
      "Identify the root cause.",
      "Implement a focused fix without breaking existing behavior.",
    ];
  }


  if (problemType === "feature") {
    whatNeedsToChange = [
      "Understand the existing architecture first.",
      "Identify where the new behavior belongs.",
      "Implement the feature consistently with existing patterns.",
    ];
  }


  if (problemType === "documentation") {
    whatNeedsToChange = [
      "Identify the documentation section affected by the issue.",
      "Update it using the repository's existing documentation structure.",
      "Keep terminology consistent with the project.",
    ];
  }


  if (problemType === "testing") {
    whatNeedsToChange = [
      "Inspect the existing test structure.",
      "Identify the missing scenario.",
      "Add focused tests for the expected behavior.",
    ];
  }


  if (problemType === "refactoring") {
    whatNeedsToChange = [
      "Understand the current implementation.",
      "Identify duplicated or unnecessarily complex logic.",
      "Refactor without changing the expected behavior.",
      "Run the existing tests to verify nothing broke.",
    ];
  }


  if (problemType === "performance") {
    whatNeedsToChange = [
      "Identify the slow or expensive code path.",
      "Measure or reason about the current performance bottleneck.",
      "Implement a focused optimization.",
      "Verify that the optimization does not change expected behavior.",
    ];
  }


  if (problemType === "security") {
    whatNeedsToChange = [
      "Identify the security-sensitive code path.",
      "Understand the vulnerability or unsafe behavior.",
      "Implement the smallest safe fix.",
      "Run relevant tests and verify the affected behavior.",
    ];
  }


  /* =========================================================
     FIRST STEPS
  ========================================================= */

  const firstSteps = [
    "Read the issue completely and identify the expected behavior.",

    "Read the repository README and contribution instructions.",

    "Complete the local setup and make sure the project runs.",

    relevantFileDetails.length > 0
      ? `Start investigating ${relevantFileDetails
          .slice(0, 3)
          .map((file) => file.path)
          .join(", ")}.`
      : "Search the repository for the keywords and components mentioned in the issue.",

    "Run the existing tests before changing the code.",
  ];


  /* =========================================================
     CONTEXT EXPLANATION
  ========================================================= */

  const contextExplanation =
    repositoryContext.available
      ? `Contribly analyzed the repository structure, README, and issue text to create this contribution context. ${relevantFileDetails.length} potentially relevant files were identified.`
      : "Contribly could not retrieve the repository structure, so the analysis is based primarily on the issue information.";


  /* =========================================================
     FINAL RESPONSE
  ========================================================= */

  return {
    problemType,

    summary,

    whatNeedsToChange,

    technologies,

    relevantFiles,

    relevantFileDetails,

    firstSteps,

    setupPlan,

    githubIssueUrl: url,

    repositoryContext,

    issueKeywords: keywords,

    contextExplanation,

    generatedAt:
      new Date().toISOString(),
  };
};


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  generateIssueUnderstanding,

  parseRepository,

  extractKeywords,

  findRelevantFiles:
    findRelevantFileDetails,

  findRelevantFileDetails,

  calculateFileRelevance,

  getReadmeSummary,

  buildSetupPlan,
};