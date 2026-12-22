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
    adapter: "fetch",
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
        { statusCode: 429 },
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

      if (status === 403 && remaining === "0") {
        const resetTime = resetHeader
          ? new Date(Number(resetHeader) * 1000).toISOString()
          : "soon";
        const rateError = new Error(
          `GitHub API rate limit exceeded. Resets at ${resetTime}`,
        );
        rateError.statusCode = 429;
        rateError.code = "GITHUB_RATE_LIMIT";
        return Promise.reject(rateError);
      }

      if (status === 429) {
        const secondaryError = new Error(
          "GitHub secondary rate limit hit. Please retry in a minute.",
        );
        secondaryError.statusCode = 429;
        secondaryError.code = "GITHUB_SECONDARY_RATE_LIMIT";
        return Promise.reject(secondaryError);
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
