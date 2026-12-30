const githubFailure = require("../services/githubFailure");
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
    console.error("Developer Profile Error:", error.message);

    res.status(500).json({
      success: false,
      message: error.message || "Failed to create developer profile",
    });
  }
};

/* =========================================================
   ANALYZE GITHUB DEVELOPER
========================================================= */

const analyzeGitHubDeveloper = async (req, res) => {
  try {
    const rawUsername = req.params.username;
    const forceRefresh = req.query.refresh === "true";

    if (!rawUsername || !/^[a-zA-Z0-9-]{1,39}$/.test(rawUsername.trim())) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid GitHub username",
      });
    }

    const cleanUsername = rawUsername.trim();
    console.log(`🔍 Analyzing GitHub profile: ${cleanUsername}`);

    const analysis = await analyzeGitHubProfile(cleanUsername, {
      forceRefresh,
    });

    const profile = analysis.profile || {};
    const normalizedHandle = (
      profile.username || cleanUsername
    ).toLowerCase();

    const developerData = {
      username: profile.username || cleanUsername,
      githubUsername: normalizedHandle,
      avatarUrl: profile.avatar || null,
      githubUrl: profile.profileUrl || null,
      bio: profile.bio || null,
      company: profile.company || null,
      location: profile.location || null,
      publicRepositories: profile.publicRepositories || 0,
      followers: profile.followers || 0,
      following: profile.following || 0,
      skills: analysis.skills || [],
      skillConfidence: analysis.skillConfidence || [],
      skillProficiency: analysis.skillProficiency || [],
      contributionDepth: analysis.contributionDepth || {},
      repositories: analysis.repositoryAnalysis || [],
      languageAnalysis: analysis.languageAnalysis || [],
      technologies: analysis.technologies || [],
      repositoryAnalysis: analysis.repositoryAnalysis || [],
      lastAnalyzedAt: new Date(),
    };

    // Save to MongoDB without breaking the live analysis response if schema/DB hiccups
    let developer = developerData;
    try {
      if (Developer.db.readyState === 1) developer = await Developer.findOneAndUpdate(
        { githubUsername: normalizedHandle },
        developerData,
        {
          returnDocument: "after",
          upsert: true,
          runValidators: true,
        }
      );
    } catch (dbError) {
      console.error("⚠️ MongoDB Developer Save Warning:", dbError.message);
    }

    res.status(200).json({
      success: true,
      message: "GitHub profile analyzed successfully",
      data: {
        analysis,
        developer,
      },
    });
  } catch (error) {
    return githubFailure(res, error, "Unable to analyze this GitHub profile.");
  }
};

module.exports = {
  createProfile,
  analyzeGitHubDeveloper,
};