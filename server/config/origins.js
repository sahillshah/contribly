function parseOrigin(value, production) {
  if (!value) return null;
  try {
    const url = new URL(value);
    // Require a canonical origin without credentials, paths or URL decorations.
    if (url.origin !== value || !/^[a-z0-9.-]+$/.test(url.hostname) ||
        url.hostname.split(".").some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))
      return null;
    if (url.hostname === "localhost")
      return !production && ["http:", "https:"].includes(url.protocol) ? value : null;
    return url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function origins(env) {
  const production = env.NODE_ENV === "production";
  const origin = parseOrigin(env.APP_ORIGIN, production);
  const client = parseOrigin(env.CLIENT_URL, production);
  if (production && ((env.APP_ORIGIN && !origin) || (env.CLIENT_URL && !client) ||
      (!origin && (env.GITHUB_CLIENT_ID || env.GITHUB_CLIENT_SECRET))))
    throw Error("Configure canonical HTTPS origins for production.");
  const allowed = new Set([origin, client].filter(Boolean));
  if (!production)
    for (const port of [5173, 5174, 3000]) allowed.add("http://localhost:" + port);
  return { production, origin, allowed };
}
module.exports = { origins };
