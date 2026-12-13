const NodeCache = require("node-cache");

const CACHE_TTL = {
  PROFILE: 6 * 60 * 60,              // 6 hours
  REPO_HEALTH: 12 * 60 * 60,         // 12 hours
  REPO_CONTEXT: 24 * 60 * 60,        // 24 hours
  ISSUES_SEARCH: 10 * 60,            // 10 minutes
  ISSUE_UNDERSTANDING: 24 * 60 * 60, // 24 hours
};

const store = new NodeCache({
  stdTTL: 600,
  checkperiod: 120,
  useClones: false,
  maxKeys: 2000,
});

const get = async (key) => {
  const value = store.get(key);
  return value === undefined ? null : value;
};

const set = async (key, value, ttlSeconds) => {
  store.set(key, value, ttlSeconds);
  return true;
};

const del = async (key) => {
  store.del(key);
  return true;
};

const getOrSet = async (key, ttlSeconds, fetcher) => {
  const cached = await get(key);
  if (cached !== null) {
    return cached;
  }

  const freshValue = await fetcher();
  if (freshValue !== null && freshValue !== undefined) {
    await set(key, freshValue, ttlSeconds);
  }

  return freshValue;
};

module.exports = {
  CACHE_TTL,
  get,
  set,
  del,
  getOrSet,
};