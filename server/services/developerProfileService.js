const {
  SKILL_DEFINITIONS,
  normalizeText,
  normalizeDeveloperSkills,
} = require("./skillMatchingService");

const normalizeProfileSkills = (skills = []) => {
  if (!Array.isArray(skills)) {
    return {
      skills: [],
      unknownSkills: [],
    };
  }

  const normalizedSkills = [];
  const unknownSkills = [];

  for (const skill of skills) {
    const input = normalizeText(skill);

    if (!input) {
      continue;
    }

    let matchedSkill = null;

    for (const [canonicalSkill, definition] of Object.entries(
      SKILL_DEFINITIONS
    )) {
      const isCanonicalMatch = canonicalSkill === input;

      const isAliasMatch = definition.aliases.some(
        (alias) => normalizeText(alias) === input
      );

      if (isCanonicalMatch || isAliasMatch) {
        matchedSkill = canonicalSkill;
        break;
      }
    }

    if (matchedSkill) {
      if (!normalizedSkills.includes(matchedSkill)) {
        normalizedSkills.push(matchedSkill);
      }
    } else if (!unknownSkills.includes(input)) {
      unknownSkills.push(input);
    }
  }

  return {
    skills: normalizedSkills,
    unknownSkills,
  };
};

const calculateProfileReadiness = (skills = []) => {
  const normalizedSkills = normalizeDeveloperSkills(skills);

  if (normalizedSkills.length === 0) {
    return {
      score: 0,
      level: "not-ready",
      skillCount: 0,
    };
  }

  let score = 0;

  normalizedSkills.forEach((skill) => {
    const definition = SKILL_DEFINITIONS[skill];

    if (!definition) {
      return;
    }

    score += definition.weight * 10;
  });

  score = Math.round(Math.min(score, 100));

  let level = "beginner";

  if (score >= 75) {
    level = "advanced";
  } else if (score >= 50) {
    level = "intermediate";
  }

  return {
    score,
    level,
    skillCount: normalizedSkills.length,
  };
};

const createDeveloperProfile = ({
  skills = [],
  username = null,
  githubUsername = null,
} = {}) => {
  const normalizedProfile =
    normalizeProfileSkills(skills);

  const readiness =
    calculateProfileReadiness(
      normalizedProfile.skills
    );

  return {
    username,
    githubUsername,
    skills: normalizedProfile.skills,
    unknownSkills: normalizedProfile.unknownSkills,
    readiness,
  };
};

module.exports = {
  normalizeProfileSkills,
  calculateProfileReadiness,
  createDeveloperProfile,
};