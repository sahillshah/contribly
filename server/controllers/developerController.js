const {
  createDeveloperProfile,
} = require("../services/developerProfileService");

const {
  analyzeGitHubProfile,
} = require("../services/githubProfileService");

const Developer = require("../models/Developer");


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
        message: "Skills must be provided as an array",
      });
    }

    const profile = createDeveloperProfile({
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
      message: "Failed to create developer profile",
      error: error.message,
    });
  }
};


/* =========================================================
   ANALYZE GITHUB DEVELOPER
========================================================= */

const analyzeGitHubDeveloper = async (req, res) => {
  try {
    const { username } = req.params;

    if (!username) {
      return res.status(400).json({
        success: false,
        message: "GitHub username is required",
      });
    }

    console.log(
      `🔍 Analyzing GitHub profile: ${username}`
    );

    /* =====================================================
       GET COMPLETE GITHUB ANALYSIS
    ===================================================== */

    const analysis =
      await analyzeGitHubProfile(username);

    const profile =
      analysis.profile || {};

    /* =====================================================
       MAP PROFILE DATA CORRECTLY
       
       Important:
       githubProfileService returns:

       profile.avatar
       profile.profileUrl
       profile.publicRepositories

       NOT:

       avatar_url
       html_url
       public_repos
    ===================================================== */

    const developerData = {
      /* ===================================================
         BASIC PROFILE
      =================================================== */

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


      /* ===================================================
         GITHUB STATS
      =================================================== */

      publicRepositories:
        profile.publicRepositories ||
        0,

      followers:
        profile.followers ||
        0,

      following:
        profile.following ||
        0,


      /* ===================================================
         SKILLS
      =================================================== */

      skills:
        analysis.skills ||
        [],

      skillConfidence:
        analysis.skillConfidence ||
        [],

      skillProficiency:
        analysis.skillProficiency ||
        [],


      /* ===================================================
         CONTRIBUTION ANALYSIS
      =================================================== */

      contributionDepth:
        analysis.contributionDepth ||
        {},


      /* ===================================================
         REPOSITORIES
      =================================================== */

      /*
        analysis.repositories is NOT an array.

        It contains summary:

        {
          analyzed: 5,
          totalStars: 2,
          totalForks: 0
        }

        The actual repository details are inside:

        analysis.repositoryAnalysis
      */

      repositories:
        analysis.repositoryAnalysis ||
        [],


      /* ===================================================
         LANGUAGE ANALYSIS
      =================================================== */

      languageAnalysis:
        analysis.languageAnalysis ||
        [],


      /* ===================================================
         TECHNOLOGIES
      =================================================== */

      technologies:
        analysis.technologies ||
        [],


      /* ===================================================
         REPOSITORY ANALYSIS
      =================================================== */

      repositoryAnalysis:
        analysis.repositoryAnalysis ||
        [],


      /* ===================================================
         LAST ANALYZED
      =================================================== */

      lastAnalyzedAt:
        new Date(),
    };


    /* =====================================================
       SAVE / UPDATE DEVELOPER
    ===================================================== */

    const developer =
      await Developer.findOneAndUpdate(
        {
          githubUsername:
            username.toLowerCase(),
        },

        developerData,

        {
          new: true,
          upsert: true,
          runValidators: true,
        }
      );


    /* =====================================================
       SUCCESS RESPONSE
    ===================================================== */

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
   EXPORTS
========================================================= */

module.exports = {
  createProfile,
  analyzeGitHubDeveloper,
};