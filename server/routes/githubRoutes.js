const express = require("express");
const { getIssues } = require("../controllers/githubController");

const router = express.Router();

router.get("/issues", getIssues);

module.exports = router;