// Keep upstream error bodies and credentials out of API responses.
function githubFailure(res, error, fallback) {
  const status = error.statusCode || error.response?.status;
  if (error.code === "CIRCUIT_OPEN") {
    res.set("Retry-After", String(error.retryAfter));
    return res.status(503).json({success:false, message:"GitHub is temporarily unavailable. Retry shortly."});
  }
  if (status === 429) {
    const seconds = Math.min(86400, Math.max(1, Math.ceil(Number(error.retryAfter) || 60)));
    res.set("Retry-After", String(seconds));
    return res.status(429).json({success:false, message:"GitHub request limit reached.", retryAfter:seconds});
  }
  const messages = {
    401: "GitHub authentication failed. Ask the site owner to check the integration.",
    403: "GitHub denied access to this resource.",
    404: "GitHub resource not found. Check the username or repository.",
    422: "Check the GitHub search terms and repository name.",
  };
  const code = status === 422 ? 400 : Number.isInteger(status) && status >= 400 && status < 600 ? status : 500;
  return res.status(code).json({success:false,message:messages[status] || fallback});
}
module.exports = githubFailure;
