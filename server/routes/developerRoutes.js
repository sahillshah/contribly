const express = require("express");

const {
  createProfile,
  analyzeGitHubDeveloper,
} = require("../controllers/developerController");

const router = express.Router();

router.post("/profile", createProfile);

router.get(
  "/github/:username",
  analyzeGitHubDeveloper
);

module.exports = router;