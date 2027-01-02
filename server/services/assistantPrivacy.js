// Best effort only. Keep the same checks for pasted input and public file excerpts.
const patterns = [
  /(?:gsk_|gh[pousr]_|github_pat_|AKIA|ASIA|\bsk-(?:proj-|ant-)?|xox[baprs]-)[\w-]{12,}/i,
  /BEGIN [\w ]{0,60}PRIVATE KEY/i,
  /[a-z][a-z0-9+.-]{0,30}:\/\/[^\s/]+@/i,
  /\b(?:Bearer|Basic)[ \t]+[a-z0-9+/_.=-]{12,}/i,
  /\b(?:cbSession|cbState)\s*=\s*[\w-]{12,}/i,
  /(?:password|secret|token|api[_-]?key|smtp_pass)\s*["']?\s*[:=](?!=)\s*["']?[^\s"',;}{]{6,}/i,
  /https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+/i,
];

function hasCredentials(value) {
  return typeof value === "string" && patterns.some(pattern => pattern.test(value));
}

function privateInput(body = {}) {
  return [body.question, body.context, body.title, body.repository].some(hasCredentials);
}

module.exports = { hasCredentials, privateInput };
