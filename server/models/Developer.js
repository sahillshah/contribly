const mongoose = require("mongoose");

/* =========================================================
   SKILL CONFIDENCE
========================================================= */

const skillConfidenceSchema = new mongoose.Schema(
  {
    skill: {
      type: String,
      required: true,
    },

    confidence: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    level: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "low",
    },

    evidenceCount: {
      type: Number,
      default: 0,
    },

    repositoryCount: {
      type: Number,
      default: 0,
    },

    evidence: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    evidenceDetails: {
      type: [String],
      default: [],
    },
  },
  {
    _id: false,
  }
);


/* =========================================================
   SKILL PROFICIENCY
========================================================= */

const skillProficiencySchema = new mongoose.Schema(
  {
    skill: {
      type: String,
      required: true,
    },

    level: {
      type: String,
      enum: [
        "unknown",
        "beginner",
        "intermediate",
        "advanced",
      ],
      default: "unknown",
    },

    score: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    confidenceScore: {
      type: Number,
      default: 0,
    },

    contributionBonus: {
      type: Number,
      default: 0,
    },

    practicalBonus: {
      type: Number,
      default: 0,
    },

    contributionCount: {
      type: Number,
      default: 0,
    },

    repositoryCount: {
      type: Number,
      default: 0,
    },
  },
  {
    _id: false,
  }
);


/* =========================================================
   SKILL CONTRIBUTION
========================================================= */

const skillContributionSchema = new mongoose.Schema(
  {
    skill: {
      type: String,
      required: true,
    },

    contributionCount: {
      type: Number,
      default: 0,
    },

    repositories: {
      type: [String],
      default: [],
    },

    evidence: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
  },
  {
    _id: false,
  }
);


/* =========================================================
   CONTRIBUTION DEPTH
========================================================= */

const contributionDepthSchema = new mongoose.Schema(
  {
    summary: {
      commitsAnalyzed: {
        type: Number,
        default: 0,
      },

      pullRequestsAnalyzed: {
        type: Number,
        default: 0,
      },

      issuesAnalyzed: {
        type: Number,
        default: 0,
      },

      repositoriesWithContributions: {
        type: Number,
        default: 0,
      },

      contributionScore: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },

      contributionLevel: {
        type: String,
        default: "none",
      },
    },

    skillContributions: {
      type: [skillContributionSchema],
      default: [],
    },

    commits: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    pullRequests: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    issues: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
  },
  {
    _id: false,
  }
);


/* =========================================================
   REPOSITORY
========================================================= */

/*
  GitHub profile analysis can return different information
  for different repositories.

  Using Mixed here allows us to preserve the complete
  repository analysis returned by GitHub.
*/

const repositorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      default: null,
    },

    fullName: {
      type: String,
      default: null,
    },

    url: {
      type: String,
      default: null,
    },

    language: {
      type: String,
      default: null,
    },

    stars: {
      type: Number,
      default: 0,
    },

    forks: {
      type: Number,
      default: 0,
    },

    openIssues: {
      type: Number,
      default: 0,
    },

    archived: {
      type: Boolean,
      default: false,
    },

    topics: {
      type: [String],
      default: [],
    },

    technologies: {
      type: [String],
      default: [],
    },

    technologyEvidence: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    packageJsonFound: {
      type: Boolean,
      default: false,
    },

    packageJsonPaths: {
      type: [String],
      default: [],
    },
  },
  {
    _id: false,
    strict: false,
  }
);


/* =========================================================
   DEVELOPER SCHEMA
========================================================= */

const developerSchema = new mongoose.Schema(
  {
    /* =====================================================
       BASIC PROFILE
    ===================================================== */

    username: {
      type: String,
      trim: true,
      default: null,
    },

    githubUsername: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    avatarUrl: {
      type: String,
      default: null,
    },

    githubUrl: {
      type: String,
      default: null,
    },

    bio: {
      type: String,
      default: null,
    },

    company: {
      type: String,
      default: null,
    },

    location: {
      type: String,
      default: null,
    },


    /* =====================================================
       GITHUB STATS
    ===================================================== */

    publicRepositories: {
      type: Number,
      default: 0,
    },

    followers: {
      type: Number,
      default: 0,
    },

    following: {
      type: Number,
      default: 0,
    },


    /* =====================================================
       SKILLS
    ===================================================== */

    skills: {
      type: [String],
      default: [],
    },

    unknownSkills: {
      type: [String],
      default: [],
    },

    skillConfidence: {
      type: [skillConfidenceSchema],
      default: [],
    },

    skillProficiency: {
      type: [skillProficiencySchema],
      default: [],
    },


    /* =====================================================
       CONTRIBUTION DEPTH
    ===================================================== */

    contributionDepth: {
      type: contributionDepthSchema,
      default: {},
    },


    /* =====================================================
       REPOSITORIES
    ===================================================== */

    repositories: {
      type: [repositorySchema],
      default: [],
    },


    /* =====================================================
       LANGUAGE ANALYSIS
    ===================================================== */

    languageAnalysis: {
      type: mongoose.Schema.Types.Mixed,
      default: [],
    },


    /* =====================================================
       TECHNOLOGIES
    ===================================================== */

    technologies: {
      type: [String],
      default: [],
    },


    /* =====================================================
       REPOSITORY ANALYSIS
    ===================================================== */

    repositoryAnalysis: {
      type: mongoose.Schema.Types.Mixed,
      default: [],
    },


    /* =====================================================
       LAST ANALYSIS
    ===================================================== */

    lastAnalyzedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);


/* =========================================================
   MODEL
========================================================= */

const Developer = mongoose.model(
  "Developer",
  developerSchema
);

module.exports = Developer;