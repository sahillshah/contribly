const axios = require("axios");

const GITHUB_BASE_URL = "https://api.github.com";

const createGitHubClient = (userToken = null) => {
  const token = userToken || process.env.GITHUB_TOKEN;

  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Contribly-App",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const client = axios.create({
    baseURL: GITHUB_BASE_URL,
    adapter: config => require("./reliability").github.run(
      () => axios.getAdapter("fetch", config)(config)
    ),
    timeout: 24000,
    headers,
  });

  client.interceptors.request.use((config) => {
    const { remaining, reset } = require("./infra").metrics;
    if (
      !config.url.startsWith("/search/") &&
      config.url !== "/graphql" &&
      remaining === 0 &&
      reset > Date.now() / 1000
    )
      throw Object.assign(
        Error(
          "GitHub quota exhausted. Retry after " +
            new Date(reset * 1000).toISOString(),
        ),
        { statusCode: 429, retryAfter: Math.ceil(reset - Date.now()/1000) },
      );
    return config;
  });
  client.interceptors.response.use(
    (response) => {
      const remaining = Number(response.headers["x-ratelimit-remaining"]);
      if (response.headers["x-ratelimit-resource"] === "core")
        Object.assign(require("./infra").metrics, {
          remaining,
          reset: Number(response.headers["x-ratelimit-reset"]),
        });
      if (!Number.isNaN(remaining) && remaining <= 20) {
        console.warn(`⚠️ GitHub API rate limit low: ${remaining} remaining`);
      }
      return response;
    },
    (error) => {
      const status = error.response?.status;
      const remaining = error.response?.headers?.["x-ratelimit-remaining"];
      const resetHeader = error.response?.headers?.["x-ratelimit-reset"];

      const retry = error.response?.headers?.["retry-after"];
      const exhausted = String(remaining) === "0";
      if (status === 429 || (status === 403 && (exhausted || retry ||
          /rate limit/i.test(error.response?.data?.message || "")))) {
        const now = Date.now() / 1000;
        const delay = /^\d+$/.test(retry) ? Number(retry) : Date.parse(retry)/1000 - now;
        const reset = exhausted ? Number(resetHeader) - now : 0;
        const wait = Math.max(Number.isFinite(delay) ? delay : 0, Number.isFinite(reset) ? reset : 0);
        return Promise.reject(Object.assign(new Error("GitHub request limit reached."), {
          statusCode:429, code:exhausted ? "GITHUB_RATE_LIMIT" : "GITHUB_SECONDARY_RATE_LIMIT",
          retryAfter:Math.ceil(wait > 0 ? wait : 60),
        }));
      }

      return Promise.reject(error);
    },
  );

  return client;
};

const githubApi = createGitHubClient();

const runWithConcurrency = async (items, limit, worker) => {
  const results = new Array(items.length);
  let nextIndex = 0;

  const execute = async () => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex++;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  };

  const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
    execute(),
  );

  await Promise.all(workers);
  return results;
};

module.exports = {
  githubApi,
  createGitHubClient,
  runWithConcurrency,
};
