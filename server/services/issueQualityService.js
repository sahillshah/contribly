const BOT_PATTERN = /\[bot\]$/i;

const AUTOMATION_KEYWORDS = [
  "dependency dashboard",
  "renovate",
  "dependabot",
  "automated",
  "update dependencies",
  "dependency update",
];

const DEPENDENCY_LABELS = [
  "dependencies",
  "dependency",
  "renovate",
  "dependabot",
];

const GOOD_LABELS = [
  "good first issue",
  "help wanted",
  "first-timers-only",
  "beginner",
  "easy",
];

/**
 * Check whether issue author is a GitHub bot.
 */
const isBotAuthor = (issue) => {
  const username = issue.author?.username || "";

  return (
    BOT_PATTERN.test(username) ||
    username.toLowerCase().includes("bot")
  );
};

/**
 * Check whether issue looks automatically generated.
 */
const isAutomatedIssue = (issue) => {
  const title = (issue.title || "").toLowerCase();
  const description = (issue.description || "").toLowerCase();

  const combinedText = `${title} ${description}`;

  return AUTOMATION_KEYWORDS.some((keyword) =>
    combinedText.includes(keyword)
  );
};

/**
 * Check whether issue contains dependency-related labels.
 */
const hasDependencyLabel = (issue) => {
  const labels = (issue.labels || []).map((label) =>
    label.toLowerCase()
  );

  return DEPENDENCY_LABELS.some((dependencyLabel) =>
    labels.includes(dependencyLabel)
  );
};

/**
 * Check whether issue has a meaningful description.
 */
const getDescriptionScore = (issue) => {
  const description = (issue.description || "").trim();

  if (!description) {
    return 0;
  }

  if (description.length < 80) {
    return 4;
  }

  if (description.length < 250) {
    return 8;
  }

  return 12;
};

/**
 * Calculate score based on useful GitHub labels.
 */
const getLabelScore = (issue) => {
  const labels = (issue.labels || []).map((label) =>
    label.toLowerCase()
  );

  let score = 0;

  GOOD_LABELS.forEach((goodLabel) => {
    if (labels.includes(goodLabel)) {
      score += 5;
    }
  });

  return Math.min(score, 15);
};

/**
 * Calculate activity score based on comments.
 */
const getActivityScore = (issue) => {
  const comments = Number(issue.comments) || 0;

  if (comments === 0) {
    return 0;
  }

  if (comments <= 5) {
    return 5;
  }

  if (comments <= 20) {
    return 8;
  }

  return 5;
};

/**
 * Calculate freshness score from updatedAt.
 */
const getFreshnessScore = (issue) => {
  if (!issue.updatedAt) {
    return 0;
  }

  const updatedAt = new Date(issue.updatedAt);

  if (Number.isNaN(updatedAt.getTime())) {
    return 0;
  }

  const now = new Date();

  const difference =
    now.getTime() - updatedAt.getTime();

  const daysSinceUpdate =
    difference / (1000 * 60 * 60 * 24);

  if (daysSinceUpdate <= 3) {
    return 10;
  }

  if (daysSinceUpdate <= 7) {
    return 8;
  }

  if (daysSinceUpdate <= 30) {
    return 5;
  }

  if (daysSinceUpdate <= 90) {
    return 2;
  }

  return 0;
};

/**
 * Calculate penalties for suspicious / automated issues.
 */
const getAutomationPenalty = (issue) => {
  let penalty = 0;

  const botAuthor = isBotAuthor(issue);
  const automated = isAutomatedIssue(issue);
  const dependencyIssue = hasDependencyLabel(issue);

  if (botAuthor) {
    penalty += 15;
  }

  if (automated) {
    penalty += 25;
  }

  if (dependencyIssue) {
    penalty += 5;
  }

  return {
    penalty,
    botAuthor,
    automated,
    dependencyIssue,
  };
};

/**
 * Calculate final contribution quality score.
 */
const calculateQualityScore = (issue) => {
  const descriptionScore = getDescriptionScore(issue);
  const labelScore = getLabelScore(issue);
  const activityScore = getActivityScore(issue);
  const freshnessScore = getFreshnessScore(issue);

  const automation = getAutomationPenalty(issue);

  let score =
    descriptionScore +
    labelScore +
    activityScore +
    freshnessScore;

  /*
   * Base score.
   *
   * We intentionally keep this moderate.
   * An issue should earn its score from
   * actual quality signals.
   */
  score += 50;

  score -= automation.penalty;

  /*
   * Keep score between 0 and 100.
   */
  score = Math.max(0, Math.min(100, score));

  return {
    score,
    breakdown: {
      baseScore: 50,
      descriptionScore,
      labelScore,
      activityScore,
      freshnessScore,
      automationPenalty: automation.penalty,
    },
    signals: {
      isBotAuthor: automation.botAuthor,
      isAutomatedIssue: automation.automated,
      hasDependencyLabel: automation.dependencyIssue,
    },
  };
};

/**
 * Convert numerical score into readable quality tier.
 */
const getQualityTier = (score) => {
  if (score >= 75) {
    return "high";
  }

  if (score >= 50) {
    return "medium";
  }

  return "low";
};

/**
 * Complete issue evaluation.
 */
const evaluateIssue = (issue) => {
  const quality = calculateQualityScore(issue);

  return {
    ...issue,

    quality: {
      ...quality,
      tier: getQualityTier(quality.score),
    },
  };
};

module.exports = {
  isBotAuthor,
  isAutomatedIssue,
  hasDependencyLabel,
  calculateQualityScore,
  getQualityTier,
  evaluateIssue,
};