const express = require("express");

const {
  getIssues,
  understandIssue,
} = require("../controllers/githubController");

const router = express.Router();


/* =========================================================
   GET OPEN-SOURCE ISSUES
========================================================= */

router.get(
  "/issues",
  getIssues
);


/* =========================================================
   UNDERSTAND AN ISSUE
========================================================= */

router.post(
  "/issues/understand",
  understandIssue
);


module.exports = router;