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

const getGitHubErrorResponse = (error, fallbackMessage) => {
  const status = error.statusCode || error.response?.status;
  const rawMessage = error.response?.data?.message || error.message;

  if (status === 401) {
    return {
      statusCode: 401,
      message:
        "GitHub token in server/.env is invalid or expired (401 Bad credentials).",
      error: rawMessage,
    };
  }

  if (status === 429 || status === 403) {
    const isSecondary = /secondary rate limit/i.test(rawMessage || "");
    return {
      statusCode: 429,
      message: isSecondary
        ? "GitHub burst limit reached due to rapid searches. Please wait 60 seconds and click Retry."
        : "GitHub API rate limit reached. Please wait a minute and try again.",
      error: rawMessage,
    };
  }

  if (status === 422) {
    return {
      statusCode: 400,
      message:
        "Invalid organization or repository name. Example: oppia or facebook/react",
      error: rawMessage,
    };
  }

  return {
    statusCode: status && status >= 400 && status < 600 ? status : 500,
    message: rawMessage || fallbackMessage,
    error: rawMessage,
  };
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
    const errRes = getGitHubErrorResponse(
      error,
      "Failed to fetch GitHub issues"
    );
    console.error("❌ GitHub Issues Error:", errRes.error);

    res.status(errRes.statusCode).json({
      success: false,
      message: errRes.message,
      error: errRes.error,
    });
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
    const errRes = getGitHubErrorResponse(
      error,
      "Failed to understand GitHub issue"
    );
    console.error("❌ Issue Understanding Error:", errRes.error);

    res.status(errRes.statusCode).json({
      success: false,
      message: errRes.message,
      error: errRes.error,
    });
  }
};

module.exports = {
  getIssues,
  understandIssue,
};