const githubService = require("../services/githubService");

const parseSkills = (skills) => {
  if (!skills) {
    return [];
  }

  /*
  |--------------------------------------------------------------------------
  | New format
  |
  | skills = JSON string containing skillProficiency
  |
  | Example:
  | [
  |   {
  |     "skill": "react",
  |     "proficiency": "beginner",
  |     "score": 35
  |   }
  | ]
  |--------------------------------------------------------------------------
  */

  try {
    const parsed =
      JSON.parse(skills);

    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch (error) {
    /*
    |--------------------------------------------------------------------------
    | Backward compatibility
    |
    | Old format:
    | ?skills=react,javascript,html
    |--------------------------------------------------------------------------
    */
  }

  return skills
    .split(",")
    .map((skill) =>
      skill.trim()
    )
    .filter(Boolean);
};

const getIssues = async (
  req,
  res
) => {
  try {
    const {
      language = "javascript",
      label = "good first issue",
      skills = "",
      page = 1,
      perPage = 10,
    } = req.query;

    const developerSkills =
      parseSkills(skills);

    const issues =
      await githubService.searchIssues({
        language,
        label,
        skills:
          developerSkills,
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
      error.response?.data ||
        error.message
    );

    res.status(
      error.response?.status ||
        500
    ).json({
      success: false,

      message:
        "Failed to fetch GitHub issues",

      error:
        error.response?.data
          ?.message ||
        error.message,
    });
  }
};

module.exports = {
  getIssues,
};