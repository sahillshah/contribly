const DIFFICULTY_LEVELS = {
  easy: { min: 0, max: 39 },
  medium: { min: 40, max: 69 },
  hard: { min: 70, max: 100 },
};

const DIFFICULTY_LABELS = {
  easy: [
    "easy",
    "beginner",
    "starter",
    "level: easy",
    "level: starter",
    "difficulty: easy",
    "difficulty: beginner",
  ],

  medium: [
    "medium",
    "intermediate",
    "level: medium",
    "level: intermediate",
    "difficulty: medium",
    "difficulty: intermediate",
  ],

  hard: [
    "hard",
    "advanced",
    "difficult",
    "level: hard",
    "level: advanced",
    "difficulty: hard",
    "difficulty: advanced",
    "difficulty: difficult",
  ],
};

const EASY_KEYWORDS = [
  "beginner",
  "easy",
  "starter",
  "simple",
  "small fix",
  "quick fix",
  "documentation",
  "docs",
];

const MEDIUM_KEYWORDS = [
  "refactor",
  "validation",
  "integration",
  "api",
  "testing",
  "multiple files",
  "several files",
];

const HARD_KEYWORDS = [
  "architecture",
  "redesign",
  "migration",
  "performance optimization",
  "security vulnerability",
  "distributed",
  "database migration",
  "breaking change",
  "complex",
  "large refactor",
  "multiple services",
];

const normalizeText = (text = "") => {
  return text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
};

const normalizeMarkdownText = (text = "") => {
  return normalizeText(
    text
      .replace(/[*_`~]/g, "")
      .replace(/#{1,6}\s*/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
  );
};

const normalizeLabels = (labels = []) => {
  return labels.map((label) => {
    return normalizeText(label)
      .replace(/\s*:\s*/g, ": ")
      .replace(/\s*-\s*/g, " - ");
  });
};

const detectDifficultyFromLabels = (issue) => {
  const labels = normalizeLabels(issue.labels || []);

  for (const label of labels) {
    if (DIFFICULTY_LABELS.hard.includes(label)) {
      return "hard";
    }
  }

  for (const label of labels) {
    if (DIFFICULTY_LABELS.medium.includes(label)) {
      return "medium";
    }
  }

  for (const label of labels) {
    if (DIFFICULTY_LABELS.easy.includes(label)) {
      return "easy";
    }
  }

  return null;
};

const detectExplicitDifficulty = (issue) => {
  const text = normalizeMarkdownText(
    `${issue.title || ""} ${issue.description || ""}`
  );

  const difficultyMatch = text.match(
    /\bdifficulty\s*(?::|=|-)\s*(beginner|easy|intermediate|medium|advanced|hard|difficult)\b/i
  );

  if (difficultyMatch) {
    const value = difficultyMatch[1].toLowerCase();

    if (value === "beginner" || value === "easy") {
      return "easy";
    }

    if (value === "intermediate" || value === "medium") {
      return "medium";
    }

    if (
      value === "advanced" ||
      value === "hard" ||
      value === "difficult"
    ) {
      return "hard";
    }
  }

  const difficultyIsMatch = text.match(
    /\bdifficulty\s+is\s+(beginner|easy|intermediate|medium|advanced|hard|difficult)\b/i
  );

  if (difficultyIsMatch) {
    const value = difficultyIsMatch[1].toLowerCase();

    if (value === "beginner" || value === "easy") {
      return "easy";
    }

    if (value === "intermediate" || value === "medium") {
      return "medium";
    }

    if (
      value === "advanced" ||
      value === "hard" ||
      value === "difficult"
    ) {
      return "hard";
    }
  }

  return null;
};

const extractEstimatedTime = (issue) => {
  const text = normalizeMarkdownText(
    `${issue.title || ""} ${issue.description || ""}`
  );

  const rangeMatch = text.match(
    /(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|min|mins|minute|minutes)\b/i
  );

  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);

    const unit = rangeMatch[3].toLowerCase();

    const multiplier = unit.startsWith("h") ? 60 : 1;

    const minMinutes = min * multiplier;
    const maxMinutes = max * multiplier;

    return {
      minMinutes,
      maxMinutes,
      averageMinutes: (minMinutes + maxMinutes) / 2,
      raw: rangeMatch[0],
    };
  }

  const singleMatch = text.match(
    /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|min|mins|minute|minutes)\b/i
  );

  if (singleMatch) {
    const value = Number(singleMatch[1]);
    const unit = singleMatch[2].toLowerCase();

    const minutes = unit.startsWith("h")
      ? value * 60
      : value;

    return {
      minMinutes: minutes,
      maxMinutes: minutes,
      averageMinutes: minutes,
      raw: singleMatch[0],
    };
  }

  return null;
};

const getTimeDifficultyScore = (estimatedTime) => {
  if (!estimatedTime) {
    return 0;
  }

  const minutes = estimatedTime.averageMinutes;

  if (minutes <= 30) {
    return 5;
  }

  if (minutes <= 60) {
    return 10;
  }

  if (minutes <= 120) {
    return 20;
  }

  if (minutes <= 240) {
    return 30;
  }

  return 40;
};

const getScopeScore = (issue) => {
  const text = normalizeMarkdownText(issue.description || "");

  let score = 0;

  if (
    text.includes("multiple files") ||
    text.includes("several files")
  ) {
    score += 10;
  }

  if (
    text.includes("multiple services") ||
    text.includes("several services")
  ) {
    score += 15;
  }

  if (
    text.includes("across the repository") ||
    text.includes("throughout the repository")
  ) {
    score += 10;
  }

  if (
    text.includes("migration") ||
    text.includes("redesign")
  ) {
    score += 15;
  }

  return Math.min(score, 30);
};

const countKeywordMatches = (text, keywords) => {
  let count = 0;

  for (const keyword of keywords) {
    if (text.includes(keyword)) {
      count++;
    }
  }

  return count;
};

const getComplexityKeywordScore = (issue) => {
  const text = normalizeMarkdownText(
    `${issue.title || ""} ${issue.description || ""}`
  );

  const easyMatches = countKeywordMatches(
    text,
    EASY_KEYWORDS
  );

  const mediumMatches = countKeywordMatches(
    text,
    MEDIUM_KEYWORDS
  );

  const hardMatches = countKeywordMatches(
    text,
    HARD_KEYWORDS
  );

  let score = 0;

  score += hardMatches * 12;
  score += mediumMatches * 6;
  score -= easyMatches * 5;

  return Math.max(0, Math.min(score, 40));
};

const getExplicitDifficultyScore = (difficulty) => {
  if (difficulty === "easy") {
    return 10;
  }

  if (difficulty === "medium") {
    return 50;
  }

  if (difficulty === "hard") {
    return 80;
  }

  return null;
};

const calculateDifficultyScore = (issue) => {
  const explicitDifficulty =
    detectExplicitDifficulty(issue);

  const labelDifficulty =
    detectDifficultyFromLabels(issue);

  const estimatedTime =
    extractEstimatedTime(issue);

  const scopeScore =
    getScopeScore(issue);

  const complexityScore =
    getComplexityKeywordScore(issue);

  if (explicitDifficulty) {
    let score = getExplicitDifficultyScore(
      explicitDifficulty
    );

    score +=
      getTimeDifficultyScore(estimatedTime) * 0.25;

    score += scopeScore * 0.15;

    score += complexityScore * 0.15;

    return Math.max(
      0,
      Math.min(Math.round(score), 100)
    );
  }

  if (labelDifficulty) {
    let score = getExplicitDifficultyScore(
      labelDifficulty
    );

    score +=
      getTimeDifficultyScore(estimatedTime) * 0.25;

    score += scopeScore * 0.15;

    score += complexityScore * 0.15;

    return Math.max(
      0,
      Math.min(Math.round(score), 100)
    );
  }

  let score = 0;

  score += getTimeDifficultyScore(estimatedTime);
  score += scopeScore;
  score += complexityScore;

  if (
    !estimatedTime &&
    scopeScore === 0 &&
    complexityScore === 0
  ) {
    score = 50;
  }

  return Math.max(
    0,
    Math.min(score, 100)
  );
};

const getDifficultyLevel = (score) => {
  if (score <= 39) {
    return "easy";
  }

  if (score <= 69) {
    return "medium";
  }

  return "hard";
};

const evaluateIssueDifficulty = (issue) => {
  const explicitDifficulty =
    detectExplicitDifficulty(issue);

  const labelDifficulty =
    detectDifficultyFromLabels(issue);

  const estimatedTime =
    extractEstimatedTime(issue);

  const scopeScore =
    getScopeScore(issue);

  const complexityScore =
    getComplexityKeywordScore(issue);

  const score =
    calculateDifficultyScore(issue);

  const level =
    getDifficultyLevel(score);

  return {
    difficulty: {
      score,
      level,
      explicitDifficulty,
      labelDifficulty,
      estimatedTime,
      scopeScore,
      complexityScore,
    },
  };
};

module.exports = {
  DIFFICULTY_LEVELS,
  DIFFICULTY_LABELS,
  normalizeText,
  normalizeMarkdownText,
  normalizeLabels,
  detectDifficultyFromLabels,
  detectExplicitDifficulty,
  extractEstimatedTime,
  getTimeDifficultyScore,
  getScopeScore,
  getComplexityKeywordScore,
  getExplicitDifficultyScore,
  calculateDifficultyScore,
  getDifficultyLevel,
  evaluateIssueDifficulty,
};