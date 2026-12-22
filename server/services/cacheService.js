const NodeCache = require("node-cache");

const CACHE_TTL = {
  PROFILE: 6 * 60 * 60, // 6 hours
  REPO_HEALTH: 12 * 60 * 60, // 12 hours
  REPO_CONTEXT: 24 * 60 * 60, // 24 hours
  ISSUES_SEARCH: 10 * 60, // 10 minutes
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

const pending = new Map();
function getOrSet(key, ttlSeconds, fetcher, refresh = false) {
  if (pending.has(key)) return pending.get(key);
  const cached = store.get(key);
  if (!refresh && cached !== undefined) return Promise.resolve(cached);
  const job = Promise.resolve()
    .then(() => require("./infra").cached(key, ttlSeconds, fetcher, refresh))
    .then((value) => {
      if (value != null) {
        if (!store.has(key) && store.keys().length >= 2000)
          store.del(store.keys()[0]);
        store.set(key, value, ttlSeconds);
      }
      return value;
    })
    .finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

module.exports = {
  CACHE_TTL,
  get,
  set,
  del,
  getOrSet,
};
