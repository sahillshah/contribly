const githubService = require("../services/githubService");

const {
  createDeveloperProfile,
} = require("../services/developerProfileService");

const {
  analyzeGitHubProfile,
} = require("../services/githubProfileService");

const {
  generateIssueUnderstanding,
} = require("../services/issueUnderstandingService");

const Developer = require("../models/Developer");


/* =========================================================
   PARSE SKILLS
========================================================= */

const parseSkills = (skills) => {
  if (!skills) {
    return [];
  }

  try {
    const parsed = JSON.parse(skills);

    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch (error) {
    // Fall back to comma-separated skills
  }

  return skills
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean);
};


/* =========================================================
   GET GITHUB ISSUES
========================================================= */

const getIssues = async (req, res) => {
  try {
    const {
      language = "javascript",
      label = "good first issue",
      skills = "",
      page = 1,
      perPage = 10,
    } = req.query;

    const developerSkills = parseSkills(skills);

    const issues = await githubService.searchIssues({
      language,
      label,
      skills: developerSkills,
      page: Number(page),
      perPage: Number(perPage),
    });

    res.status(200).json({
      success: true,
      data: issues,
    });

  } catch (error) {

    console.error(
      "GitHub API Error:",
      error.response?.data || error.message
    );

    res.status(
      error.response?.status || 500
    ).json({
      success: false,
      message: "Failed to fetch GitHub issues",
      error:
        error.response?.data?.message ||
        error.message,
    });
  }
};


/* =========================================================
   CREATE MANUAL DEVELOPER PROFILE
========================================================= */

const createProfile = async (req, res) => {
  try {

    const {
      username = null,
      githubUsername = null,
      skills = [],
    } = req.body;

    if (!Array.isArray(skills)) {

      return res.status(400).json({
        success: false,
        message:
          "Skills must be provided as an array",
      });

    }

    const profile =
      createDeveloperProfile({
        username,
        githubUsername,
        skills,
      });

    res.status(200).json({
      success: true,
      data: profile,
    });

  } catch (error) {

    console.error(
      "Developer Profile Error:",
      error.message
    );

    res.status(500).json({
      success: false,
      message:
        "Failed to create developer profile",
      error: error.message,
    });
  }
};


/* =========================================================
   ANALYZE GITHUB DEVELOPER
========================================================= */

const analyzeGitHubDeveloper = async (
  req,
  res
) => {

  try {

    const { username } =
      req.params;


    if (!username) {

      return res.status(400).json({
        success: false,
        message:
          "GitHub username is required",
      });

    }


    console.log(
      `🔍 Analyzing GitHub profile: ${username}`
    );


    const analysis =
      await analyzeGitHubProfile(
        username
      );


    const profile =
      analysis.profile || {};


    const developerData = {

      username:
        profile.username ||
        username,

      githubUsername:
        profile.username ||
        username,

      avatarUrl:
        profile.avatar ||
        null,

      githubUrl:
        profile.profileUrl ||
        null,

      bio:
        profile.bio ||
        null,

      company:
        profile.company ||
        null,

      location:
        profile.location ||
        null,

      publicRepositories:
        profile.publicRepositories ||
        0,

      followers:
        profile.followers ||
        0,

      following:
        profile.following ||
        0,

      skills:
        analysis.skills ||
        [],

      skillConfidence:
        analysis.skillConfidence ||
        [],

      skillProficiency:
        analysis.skillProficiency ||
        [],

      contributionDepth:
        analysis.contributionDepth ||
        {},

      repositories:
        analysis.repositoryAnalysis ||
        [],

      languageAnalysis:
        analysis.languageAnalysis ||
        [],

      technologies:
        analysis.technologies ||
        [],

      repositoryAnalysis:
        analysis.repositoryAnalysis ||
        [],

      lastAnalyzedAt:
        new Date(),
    };


    const developer =
      await Developer.findOneAndUpdate(

        {
          githubUsername:
            username.toLowerCase(),
        },

        developerData,

        {
          returnDocument: "after",
          upsert: true,
          runValidators: true,
        }
      );


    res.status(200).json({

      success: true,

      message:
        "GitHub profile analyzed and saved successfully",

      data: {
        analysis,
        developer,
      },

    });

  } catch (error) {

    console.error(
      "❌ GitHub Profile Analysis Error:",
      error.response?.data ||
        error.message
    );


    const statusCode =
      error.response?.status === 404
        ? 404
        : 500;


    res.status(statusCode).json({

      success: false,

      message:
        error.response?.status === 404
          ? "GitHub user not found"
          : "Failed to analyze GitHub profile",

      error:
        error.response?.data?.message ||
        error.message,

    });
  }
};


/* =========================================================
   UNDERSTAND GITHUB ISSUE
========================================================= */

const understandIssue = async (
  req,
  res
) => {

  try {

    const {
      title,
      description = "",
      labels = [],
      repository = {},
      url = "",
    } = req.body;


    /* -----------------------------------------------------
       VALIDATION
    ----------------------------------------------------- */

    if (!title) {

      return res.status(400).json({

        success: false,

        message:
          "Issue title is required",

      });

    }


    console.log(
      `🧠 Understanding GitHub issue: ${title}`
    );


    /* -----------------------------------------------------
       GENERATE UNDERSTANDING

       IMPORTANT:
       generateIssueUnderstanding is async because it
       fetches repository context from GitHub.

       Therefore await is REQUIRED here.
    ----------------------------------------------------- */

    const understanding =
      await generateIssueUnderstanding({

        title,

        description,

        labels,

        repository,

        url,

      });


    /* -----------------------------------------------------
       RESPONSE
    ----------------------------------------------------- */

    res.status(200).json({

      success: true,

      message:
        "Issue understanding generated successfully",

      data:
        understanding,

    });

  } catch (error) {

    console.error(
      "❌ Issue Understanding Error:",
      error.response?.data ||
        error.message
    );


    res.status(500).json({

      success: false,

      message:
        "Failed to understand GitHub issue",

      error:
        error.response?.data?.message ||
        error.message,

    });
  }
};


/* =========================================================
   EXPORT CONTROLLERS
========================================================= */

module.exports = {

  getIssues,

  createProfile,

  analyzeGitHubDeveloper,

  understandIssue,

};