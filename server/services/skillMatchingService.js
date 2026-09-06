const SKILL_DEFINITIONS = {
  javascript: {
    aliases: ["javascript", "js", "ecmascript"],
    weight: 1,
  },

  typescript: {
    aliases: ["typescript", "ts"],
    weight: 1,
  },

  react: {
    aliases: ["react", "reactjs", "react.js"],
    weight: 1,
  },

  "node.js": {
    aliases: ["node", "nodejs", "node.js"],
    weight: 1,
  },

  "next.js": {
    aliases: ["next", "nextjs", "next.js"],
    weight: 1,
  },

  express: {
    aliases: ["express", "expressjs", "express.js"],
    weight: 1,
  },

  mongodb: {
    aliases: ["mongodb", "mongo", "mongo db"],
    weight: 1,
  },

  postgresql: {
    aliases: ["postgresql", "postgres", "psql"],
    weight: 1,
  },

  python: {
    aliases: ["python", "py"],
    weight: 1,
  },

  java: {
    aliases: ["java"],
    weight: 1,
  },

  cpp: {
    aliases: ["c++", "cpp"],
    weight: 1,
  },

  html: {
    aliases: ["html", "html5"],
    weight: 0.7,
  },

  css: {
    aliases: ["css", "css3"],
    weight: 0.7,
  },

  git: {
    aliases: ["git"],
    weight: 0.6,
  },

  github: {
    aliases: ["github", "github actions"],
    weight: 0.6,
  },

  testing: {
    aliases: [
      "testing",
      "tests",
      "unit testing",
      "integration testing",
    ],
    weight: 0.8,
  },

  api: {
    aliases: [
      "api",
      "apis",
      "rest api",
      "restful api",
    ],
    weight: 0.7,
  },

  rest: {
    aliases: [
      "rest",
      "rest api",
      "restful",
    ],
    weight: 0.8,
  },

  security: {
    aliases: [
      "security",
      "cybersecurity",
      "secure coding",
    ],
    weight: 1,
  },

  docker: {
    aliases: [
      "docker",
      "container",
      "containers",
    ],
    weight: 1,
  },

  kubernetes: {
    aliases: [
      "kubernetes",
      "k8s",
    ],
    weight: 1,
  },
};

const REQUIRED_PATTERNS = [
  "requires",
  "required",
  "require",
  "must",
  "need",
  "needs",
  "needed",
  "should use",
  "should know",
  "experience with",
  "knowledge of",
  "familiarity with",
  "built with",
  "written in",
  "using",
];

const INCIDENTAL_PATTERNS = [
  "for example",
  "e.g.",
  "such as",
  "optionally",
  "optional",
  "bonus",
  "may use",
  "could use",
  "might use",
];

const normalizeText = (text = "") => {
  return text
    .toLowerCase()
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
};

const escapeRegex = (text) => {
  return text.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
};

const containsAlias = (text, alias) => {
  const normalizedAlias =
    normalizeText(alias);

  if (!normalizedAlias) {
    return false;
  }

  const pattern = new RegExp(
    `(^|[^a-z0-9+#.-])${escapeRegex(
      normalizedAlias
    )}($|[^a-z0-9+#.-])`,
    "i"
  );

  return pattern.test(text);
};

const findSkillMentions = (
  text,
  definition
) => {
  return definition.aliases.filter(
    (alias) =>
      containsAlias(text, alias)
  );
};

const classifySkillImportance = (
  text,
  skill
) => {
  const skillIndex =
    text.indexOf(skill);

  if (skillIndex === -1) {
    return "relevant";
  }

  const contextStart =
    Math.max(
      0,
      skillIndex - 100
    );

  const contextEnd =
    Math.min(
      text.length,
      skillIndex +
        skill.length +
        100
    );

  const context =
    text.slice(
      contextStart,
      contextEnd
    );

  if (
    INCIDENTAL_PATTERNS.some(
      (pattern) =>
        context.includes(pattern)
    )
  ) {
    return "incidental";
  }

  if (
    REQUIRED_PATTERNS.some(
      (pattern) =>
        context.includes(pattern)
    )
  ) {
    return "required";
  }

  return "relevant";
};

const importancePriority = {
  incidental: 1,
  relevant: 2,
  required: 3,
};

const detectSkills = (issue) => {
  const title =
    normalizeText(
      issue.title || ""
    );

  const description =
    normalizeText(
      issue.description || ""
    );

  const labels =
    normalizeText(
      (issue.labels || []).join(" ")
    );

  const sources = [
    {
      name: "title",
      text: title,
    },

    {
      name: "description",
      text: description,
    },

    {
      name: "label",
      text: labels,
    },
  ];

  const detected =
    new Map();

  for (const [
    canonicalSkill,
    definition,
  ] of Object.entries(
    SKILL_DEFINITIONS
  )) {
    for (const source of sources) {
      const mentions =
        findSkillMentions(
          source.text,
          definition
        );

      if (
        mentions.length === 0
      ) {
        continue;
      }

      let importance =
        "relevant";

      if (
        source.name === "title" ||
        source.name === "label"
      ) {
        importance =
          "required";
      } else {
        importance =
          classifySkillImportance(
            source.text,
            mentions[0]
          );
      }

      const existing =
        detected.get(
          canonicalSkill
        );

      if (!existing) {
        detected.set(
          canonicalSkill,
          {
            skill:
              canonicalSkill,

            importance,

            sources: [
              source.name,
            ],

            weight:
              definition.weight,

            mentions:
              mentions.length,
          }
        );

        continue;
      }

      existing.mentions +=
        mentions.length;

      if (
        !existing.sources.includes(
          source.name
        )
      ) {
        existing.sources.push(
          source.name
        );
      }

      if (
        importancePriority[
          importance
        ] >
        importancePriority[
          existing.importance
        ]
      ) {
        existing.importance =
          importance;
      }
    }
  }

  return Array.from(
    detected.values()
  );
};

const normalizeDeveloperSkills = (
  skills = []
) => {
  const normalized =
    new Set();

  for (const skill of skills) {
    const input =
      normalizeText(skill);

    if (!input) {
      continue;
    }

    for (const [
      canonicalSkill,
      definition,
    ] of Object.entries(
      SKILL_DEFINITIONS
    )) {
      if (
        canonicalSkill === input ||
        definition.aliases.some(
          (alias) =>
            normalizeText(
              alias
            ) === input
        )
      ) {
        normalized.add(
          canonicalSkill
        );

        break;
      }
    }
  }

  return Array.from(
    normalized
  );
};

/*
|--------------------------------------------------------------------------
| PROFICIENCY HELPERS
|--------------------------------------------------------------------------
*/

const PROFICIENCY_VALUES = {
  unknown: 0,
  beginner: 0.35,
  intermediate: 0.7,
  advanced: 1,
};

const getProficiencyValue = (
  proficiency
) => {
  if (
    typeof proficiency ===
    "number"
  ) {
    return Math.max(
      0,
      Math.min(
        1,
        proficiency
      )
    );
  }

  const normalized =
    normalizeText(
      proficiency || ""
    );

  return (
    PROFICIENCY_VALUES[
      normalized
    ] ?? 0
  );
};

const getDeveloperSkillInfo = (
  developerSkills,
  skill
) => {
  /*
  |--------------------------------------------------------------------------
  | Backward compatibility
  |--------------------------------------------------------------------------
  |
  | Old format:
  | ["react", "javascript"]
  |
  | New format:
  | [
  |   {
  |     skill: "react",
  |     proficiency: "beginner",
  |     score: 35
  |   }
  | ]
  |--------------------------------------------------------------------------
  */

  if (
    !Array.isArray(
      developerSkills
    )
  ) {
    return {
      exists: false,
      proficiency: "unknown",
      proficiencyScore: 0,
    };
  }

  const normalizedSkill =
    normalizeText(skill);

  const skillInfo =
    developerSkills.find(
      (item) => {
        if (
          typeof item ===
          "string"
        ) {
          return (
            normalizeText(
              item
            ) ===
            normalizedSkill
          );
        }

        if (
          item &&
          typeof item ===
            "object"
        ) {
          return (
            normalizeText(
              item.skill
            ) ===
            normalizedSkill
          );
        }

        return false;
      }
    );

  if (!skillInfo) {
    return {
      exists: false,
      proficiency: "unknown",
      proficiencyScore: 0,
    };
  }

  if (
    typeof skillInfo ===
    "string"
  ) {
    return {
      exists: true,
      proficiency:
        "beginner",
      proficiencyScore:
        0.35,
    };
  }

  const proficiency =
    normalizeText(
      skillInfo.proficiency ||
        ""
    );

  let proficiencyScore =
    getProficiencyValue(
      proficiency
    );

  /*
  |--------------------------------------------------------------------------
  | If proficiency label is unavailable,
  | use numerical proficiency score.
  |--------------------------------------------------------------------------
  */

  if (
    proficiencyScore === 0 &&
    typeof skillInfo.score ===
      "number"
  ) {
    proficiencyScore =
      Math.max(
        0,
        Math.min(
          100,
          skillInfo.score
        )
      ) / 100;
  }

  return {
    exists: true,

    proficiency:
      proficiency ||
      "unknown",

    proficiencyScore,
  };
};

/*
|--------------------------------------------------------------------------
| SKILL MATCHING
|--------------------------------------------------------------------------
*/

const calculateSkillMatch = (
  developerSkills = [],
  detectedSkills = []
) => {
  /*
  |--------------------------------------------------------------------------
  | No skills detected
  |--------------------------------------------------------------------------
  */

  if (
    detectedSkills.length ===
    0
  ) {
    return {
      score: 50,
      weightedMatch: 0.5,
      matchedSkills: [],
      missingSkills: [],
      skillDetails: [],
    };
  }

  let totalWeight = 0;
  let matchedWeight = 0;

  const matchedSkills = [];
  const missingSkills = [];
  const skillDetails = [];

  for (const skillInfo of detectedSkills) {
    let importanceMultiplier =
      1;

    if (
      skillInfo.importance ===
      "required"
    ) {
      importanceMultiplier =
        1.25;
    }

    if (
      skillInfo.importance ===
      "incidental"
    ) {
      importanceMultiplier =
        0.5;
    }

    const weight =
      skillInfo.weight *
      importanceMultiplier;

    totalWeight += weight;

    const developerSkill =
      getDeveloperSkillInfo(
        developerSkills,
        skillInfo.skill
      );

    const proficiencyScore =
      developerSkill.proficiencyScore;

    const skillContribution =
      weight *
      proficiencyScore;

    matchedWeight +=
      skillContribution;

    /*
    |--------------------------------------------------------------------------
    | Skill classification
    |--------------------------------------------------------------------------
    */

    if (
      developerSkill.exists &&
      proficiencyScore > 0
    ) {
      matchedSkills.push(
        skillInfo.skill
      );
    }

    if (
      !developerSkill.exists ||
      proficiencyScore === 0
    ) {
      if (
        skillInfo.importance !==
        "incidental"
      ) {
        missingSkills.push(
          skillInfo.skill
        );
      }
    }

    skillDetails.push({
      skill:
        skillInfo.skill,

      importance:
        skillInfo.importance,

      required:
        skillInfo.importance ===
        "required",

      developerHasSkill:
        developerSkill.exists,

      developerProficiency:
        developerSkill.proficiency,

      proficiencyScore:
        Number(
          proficiencyScore.toFixed(
            2
          )
        ),

      weight:

        Number(
          weight.toFixed(2)
        ),

      matchContribution:
        Number(
          skillContribution.toFixed(
            2
          )
        ),
    });
  }

  const weightedMatch =
    totalWeight === 0
      ? 0
      : matchedWeight /
        totalWeight;

  const score =
    Math.round(
      weightedMatch * 100
    );

  return {
    score,

    weightedMatch:
      Number(
        weightedMatch.toFixed(
          2
        )
      ),

    matchedSkills,

    missingSkills,

    skillDetails,
  };
};

const evaluateSkillMatch = (
  developerSkills = [],
  issue
) => {
  const detectedSkills =
    detectSkills(issue);

  const skillMatch =
    calculateSkillMatch(
      developerSkills,
      detectedSkills
    );

  const requiredSkills =
    detectedSkills
      .filter(
        (skill) =>
          skill.importance ===
          "required"
      )
      .map(
        (skill) =>
          skill.skill
      );

  const relevantSkills =
    detectedSkills
      .filter(
        (skill) =>
          skill.importance ===
          "relevant"
      )
      .map(
        (skill) =>
          skill.skill
      );

  const incidentalSkills =
    detectedSkills
      .filter(
        (skill) =>
          skill.importance ===
          "incidental"
      )
      .map(
        (skill) =>
          skill.skill
      );

  return {
    skillMatch: {
      ...skillMatch,

      detectedSkills:
        detectedSkills.map(
          (skill) =>
            skill.skill
        ),

      requiredSkills,

      relevantSkills,

      incidentalSkills,

      analysis:
        detectedSkills,
    },
  };
};

module.exports = {
  SKILL_DEFINITIONS,

  PROFICIENCY_VALUES,

  normalizeText,

  normalizeDeveloperSkills,

  detectSkills,

  getProficiencyValue,

  getDeveloperSkillInfo,

  calculateSkillMatch,

  evaluateSkillMatch,
};