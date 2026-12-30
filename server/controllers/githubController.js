const githubFailure = require("../services/githubFailure");
const githubService = require("../services/githubService");
const {
  generateIssueUnderstanding,
} = require("../services/issueUnderstandingService");

const parseSkills = (skills) => {
  if (!skills) return [];
  if (Array.isArray(skills)) return skills;

  const raw = String(skills).trim();
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fall back to comma-separated strings
  }

  return raw
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean);
};

const getIssues = async (req, res) => {
  try {
    const {
      language = "javascript",
      label = "all",
      skills = "",
      page = 1,
      perPage = 15,
      mode = "popular",
      experienceLevel = "all",
      target = "",
      unassignedOnly = "true",
      noLinkedPr = "true",
    } = req.query;

    const developerSkills = parseSkills(skills);
    const safePage = Math.max(1, Number(page) || 1);
    const safePerPage = Math.min(30, Math.max(1, Number(perPage) || 15));

    const issues = await githubService.searchIssues({
      language,
      label,
      skills: developerSkills,
      page: safePage,
      perPage: safePerPage,
      mode,
      experienceLevel,
      target,
      unassignedOnly: unassignedOnly !== "false",
      noLinkedPr: noLinkedPr !== "false",
    });

    res.status(200).json({
      success: true,
      data: issues,
    });
  } catch (error) {
    return githubFailure(res, error, "Failed to fetch GitHub issues");
  }
};

const understandIssue = async (req, res) => {
  try {
    const {
      title,
      description = "",
      labels = [],
      repository = {},
      url = "",
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        message: "Issue title is required",
      });
    }

    console.log(`🧠 Understanding GitHub issue: ${title}`);

    const understanding = await generateIssueUnderstanding({
      title: String(title).trim(),
      description: String(description || ""),
      labels: Array.isArray(labels) ? labels : [],
      repository:
        repository && typeof repository === "object" ? repository : {},
      url: String(url || ""),
    });

    res.status(200).json({
      success: true,
      message: "Issue understanding generated successfully",
      data: understanding,
    });
  } catch (error) {
    return githubFailure(res, error, "Failed to understand GitHub issue");
  }
};

module.exports = {
  getIssues,
  understandIssue,
};