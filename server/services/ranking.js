// Unknown requirements are not evidence of a strong match.
function rank(skill, quality, health, fit, unassigned) {
  const missing = (skill.requiredSkills || []).filter((s) =>
    skill.missingSkills?.includes(s),
  );
  const uncertain = !skill.detectedSkills?.length;
  const score = Math.round(
    0.4 * skill.score +
      0.2 * quality +
      0.15 * health +
      0.2 * fit +
      (unassigned ? 5 : 0),
  );
  let cap = 100,
    reason = "";
  if (uncertain) {
    cap = 60;
    reason = "Issue requirements are unclear.";
  } else if (!skill.matchedSkills?.length) {
    cap = 39;
    reason = "No skill overlap detected.";
  } else if (missing.length) {
    cap = 59;
    reason = "Missing required skills: " + missing.join(", ");
  }
  return {
    score: Math.min(cap, score),
    reason,
    missing,
    confidence: uncertain ? "unknown" : "estimated",
  };
}
module.exports = { rank };
