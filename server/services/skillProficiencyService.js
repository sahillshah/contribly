const getProficiencyLevel = (score) => {
  if (score >= 80) return "advanced";
  if (score >= 55) return "intermediate";
  if (score >= 30) return "beginner";
  return "unknown";
};

const calculateContributionBonus = ({
  contributionCount = 0,
  repositories = 0,
}) => {
  if (contributionCount <= 0) return 0;

  let bonus = 0;

  if (contributionCount >= 20) bonus += 35;
  else if (contributionCount >= 10) bonus += 30;
  else if (contributionCount >= 5) bonus += 24;
  else if (contributionCount >= 3) bonus += 18;
  else if (contributionCount >= 2) bonus += 12;
  else bonus += 7;

  if (repositories >= 4) bonus += 15;
  else if (repositories >= 3) bonus += 12;
  else if (repositories >= 2) bonus += 8;
  else if (repositories === 1) bonus += 3;

  return Math.min(bonus, 50);
};

const getContributionData = (skill, skillContributions = []) => {
  if (!Array.isArray(skillContributions)) {
    return { contributionCount: 0, repositories: 0, evidence: [] };
  }

  const contribution = skillContributions.find((item) => item.skill === skill);

  if (!contribution) {
    return { contributionCount: 0, repositories: 0, evidence: [] };
  }

  // Fix: contribution.repositories is an array of repo names, not a number
  const repoCount = Array.isArray(contribution.repositories)
    ? contribution.repositories.length
    : Number(contribution.repositories) || 0;

  return {
    contributionCount: Number(contribution.contributionCount) || 0,
    repositories: repoCount,
    evidence: Array.isArray(contribution.evidence) ? contribution.evidence : [],
  };
};

const calculateSkillProficiency = ({
  confidence = 0,
  contributionCount = 0,
  repositories = 0,
}) => {
  const confidenceScore = Math.round(confidence * 0.5);

  const contributionBonus = calculateContributionBonus({
    contributionCount,
    repositories,
  });

  let practicalBonus = 0;
  if (contributionCount >= 20) practicalBonus = 20;
  else if (contributionCount >= 10) practicalBonus = 16;
  else if (contributionCount >= 5) practicalBonus = 12;
  else if (contributionCount >= 3) practicalBonus = 8;
  else if (contributionCount >= 2) practicalBonus = 5;
  else if (contributionCount === 1) practicalBonus = 2;

  const score = Math.round(
    Math.min(100, Math.max(0, confidenceScore + contributionBonus + practicalBonus))
  );

  const level = getProficiencyLevel(score);

  return {
    score,
    level,
    proficiency: level, // Backward compatibility for callers reading .proficiency
    confidenceScore,
    contributionBonus,
    practicalBonus,
  };
};

const buildSkillProficiency = (input = []) => {
  let skillConfidence = [];
  let skillContributions = [];

  if (Array.isArray(input)) {
    skillConfidence = input;
  } else if (input && typeof input === "object") {
    if (Array.isArray(input.skillConfidence)) {
      skillConfidence = input.skillConfidence;
    }
    if (Array.isArray(input.skillContributions)) {
      skillContributions = input.skillContributions;
    }
  }

  return skillConfidence.map((skillInfo) => {
    const skill = skillInfo.skill;
    const contribution = getContributionData(skill, skillContributions);

    const repositoryCount = Math.max(
      Number(skillInfo.repositoryCount) || 0,
      contribution.repositories
    );

    const proficiency = calculateSkillProficiency({
      confidence: Number(skillInfo.confidence) || 0,
      contributionCount: contribution.contributionCount,
      repositories: repositoryCount,
    });

    return {
      skill,
      level: proficiency.level,
      proficiency: proficiency.proficiency,
      score: proficiency.score,
      confidence: Number(skillInfo.confidence) || 0,
      confidenceScore: proficiency.confidenceScore,
      contributionBonus: proficiency.contributionBonus,
      practicalBonus: proficiency.practicalBonus,
      contributionCount: contribution.contributionCount,
      repositoryCount,
      evidence: Array.isArray(skillInfo.evidence) ? skillInfo.evidence : [],
      contributionEvidence: contribution.evidence,
      evidenceDetails: Array.isArray(skillInfo.evidenceDetails)
        ? skillInfo.evidenceDetails
        : [],
    };
  });
};

module.exports = {
  getProficiencyLevel,
  calculateContributionBonus,
  getContributionData,
  calculateSkillProficiency,
  buildSkillProficiency,
};