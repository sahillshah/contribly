import { offline } from "./preview";
import orgs from "./orgs.json";
// The production Vercel project proxies /api. Keep other deployments configurable.
export const proxySite = window.location.origin === "https://contribly-puce.vercel.app";
export const base = proxySite ? "" : (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const pauses = new Map();
function rateError(until) {
  const label = new Date(until).toLocaleTimeString();
  return Object.assign(new Error("Request limit reached. Retry after " + label + "."), {retryAt:until});
}
export async function api(path, body) {
  if (offline) {
    if (path === "auth/me") return { enabled: false };
    if (path === "studio/capabilities") return {};
    if (path === "studio/organizations") return orgs;
    throw Error(
      "This is the offline preview. Start the included Express app to access live data.",
    );
  }
  const group = path.startsWith("github/issues?") ? "issues" :
    path.startsWith("developers/github/") ? "profiles" : null;
  if (group && pauses.get(group) > Date.now()) throw rateError(pauses.get(group));
  let res;
  try {
    res = await fetch(base + "/api/" + path, {
      signal: AbortSignal.timeout(90000),
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
  } catch (e) {
    throw Error(
      e.name === "TimeoutError"
        ? "The server took too long. Try again."
        : "Cannot reach Contribly. Check the server and its allowed origins.",
    );
  }
  const result = await res.json().catch(() => ({}));
  if (res.status === 429 && group) {
    const seconds = Number(res.headers.get("Retry-After") || result.retryAfter);
    const until = Date.now() + 1000 * (seconds > 0 ? Math.min(seconds,86400) : 60);
    pauses.set(group, until);
    throw rateError(until);
  }
  if (!res.ok || !result.success)
    {
      const id = res.headers.get("X-Request-Id");
      const ref = res.status >= 500 && /^[a-f0-9-]{36}$/i.test(id) ? " (Ref " + id + ")" : "";
      throw Error((result.message || "Request failed (" + res.status + ")") + ref);
    }
  return result.data;
}
export function normalize(x, lang) {
  const repo = x.repository.name;
  return {
    ...x,
    description: (x.description || "").slice(0, 6500),
    repo,
    lang,
    num: x.url.split("/").pop(),
    level: x.difficulty?.level || "Unknown",
    score: Math.round(x.contributionScore || 0),
    gsoc: x.isGsocOrg,
    tag: x.labels?.[0],
    hours: Math.max(0, (Date.now() - Date.parse(x.updatedAt)) / 3600000),
  };
}
