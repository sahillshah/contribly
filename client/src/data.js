import { offline } from "./preview";
import orgs from "./orgs.json";
export const base = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
export async function api(path, body) {
  if (offline) {
    if (path === "auth/me") return { enabled: false };
    if (path === "studio/capabilities") return {};
    if (path === "studio/organizations") return orgs;
    throw Error(
      "This is the offline preview. Start the included Express app to access live data.",
    );
  }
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
  if (!res.ok || !result.success)
    throw Error(result.message || "Request failed (" + res.status + ")");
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
