const getScoreTier = (score) => {
  if (score >= 85) {
    return {
      label: "Excellent contribution opportunity",
      level: "excellent",
    };
  }

  if (score >= 70) {
    return {
      label: "Great contribution opportunity",
      level: "great",
    };
  }

  if (score >= 55) {
    return {
      label: "Good contribution opportunity",
      level: "good",
    };
  }

  if (score >= 40) {
    return {
      label: "Possible contribution opportunity",
      level: "possible",
    };
  }

  return {
    label: "Low-fit contribution opportunity",
    level: "low",
  };
};

const getSkillReasons = (skillMatch) => {
  const reasons = [];

  const matchedSkills = skillMatch?.matchedSkills || [];
  const missingSkills = skillMatch?.missingSkills || [];

  if (matchedSkills.length > 0) {
    const formattedSkills = matchedSkills.join(", ");

    reasons.push(
      `Your ${formattedSkills} skill${
        matchedSkills.length > 1 ? "s" : ""
      } match this issue`
    );
  }

  if (missingSkills.length > 0) {
    const formattedSkills = missingSkills.join(", ");

    reasons.push(
      `You may need knowledge of ${formattedSkills}`
    );
  }

  return reasons;
};

const getQualityReasons = (quality) => {
  const reasons = [];

  if (!quality) {
    return reasons;
  }

  if (quality.score >= 75) {
    reasons.push("Issue has strong quality signals");
  } else if (quality.score >= 50) {
    reasons.push("Issue has reasonable quality signals");
  }

  if (quality.breakdown?.descriptionScore >= 12) {
    reasons.push("Issue has a clear and detailed description");
  }

  if (quality.breakdown?.freshnessScore >= 8) {
    reasons.push("Issue was recently updated");
  }

  if (quality.breakdown?.activityScore >= 8) {
    reasons.push("Issue has active discussion");
  }

  if (quality.breakdown?.labelScore >= 10) {
    reasons.push("Issue has useful contributor-friendly labels");
  }

  return reasons;
};

const getRepositoryReasons = (repositoryHealth) => {
  const reasons = [];

  if (!repositoryHealth) {
    return reasons;
  }

  if (repositoryHealth.score >= 75) {
    reasons.push("Repository appears healthy and active");
  } else if (repositoryHealth.score >= 50) {
    reasons.push("Repository has moderate health signals");
  }

  const repository = repositoryHealth.repository;

  if (!repository) {
    return reasons;
  }

  if (repository.stars >= 1000) {
    reasons.push("Repository has a strong developer community");
  }

  if (repository.pushedAt) {
    reasons.push("Repository has recent development activity");
  }

  if (repository.archived) {
    reasons.push("Repository is archived");
  }

  return reasons;
};

const getDifficultyReasons = (difficulty) => {
  const reasons = [];

  if (!difficulty) {
    return reasons;
  }

  if (difficulty.level === "easy") {
    reasons.push("Issue appears beginner-friendly");
  }

  if (difficulty.level === "medium") {
    reasons.push("Issue has moderate implementation complexity");
  }

  if (difficulty.level === "hard") {
    reasons.push("Issue may require significant implementation effort");
  }

  if (difficulty.explicitDifficulty) {
    reasons.push(
      `Difficulty is explicitly marked as ${difficulty.explicitDifficulty}`
    );
  }

  if (difficulty.estimatedTime) {
    const {
      minMinutes,
      maxMinutes,
    } = difficulty.estimatedTime;

    if (minMinutes === maxMinutes) {
      reasons.push(
        `Estimated work time is around ${minMinutes} minutes`
      );
    } else {
      reasons.push(
        `Estimated work time is around ${minMinutes}-${maxMinutes} minutes`
      );
    }
  }

  return reasons;
};

const getWarnings = ({
  quality,
  repositoryHealth,
  skillMatch,
  difficulty,
}) => {
  const warnings = [];

  if (quality?.signals?.isBotAuthor) {
    warnings.push("Issue was created by a bot");
  }

  if (quality?.signals?.isAutomatedIssue) {
    warnings.push("Issue appears to be automated");
  }

  if (repositoryHealth?.repository?.archived) {
    warnings.push("Repository is archived");
  }

  if (
    skillMatch?.missingSkills &&
    skillMatch.missingSkills.length > 0
  ) {
    warnings.push(
      `You are missing ${skillMatch.missingSkills.length} relevant skill${
        skillMatch.missingSkills.length > 1 ? "s" : ""
      }`
    );
  }

  if (difficulty?.level === "hard") {
    warnings.push("This issue may be difficult for a beginner");
  }

  return warnings;
};

const generateContributionExplanation = ({
  contributionScore,
  quality,
  repositoryHealth,
  skillMatch,
  difficulty,
}) => {
  const tier = getScoreTier(contributionScore);

  const reasons = [
    ...getSkillReasons(skillMatch),
    ...getQualityReasons(quality),
    ...getRepositoryReasons(repositoryHealth),
    ...getDifficultyReasons(difficulty),
  ];

  const warnings = getWarnings({
    quality,
    repositoryHealth,
    skillMatch,
    difficulty,
  });

  return {
    summary: tier.label,
    level: tier.level,
    reasons: reasons.slice(0, 6),
    warnings: warnings.slice(0, 4),
  };
};

module.exports = {
  getScoreTier,
  getSkillReasons,
  getQualityReasons,
  getRepositoryReasons,
  getDifficultyReasons,
  getWarnings,
  generateContributionExplanation,
};