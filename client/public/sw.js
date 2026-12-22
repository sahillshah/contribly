const name = "contribly-premium-v1";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll([
          "/",
          "/logo.svg",
          "/icon192.png",
          "/icon512.png",
          "/manifest.webmanifest",
        ]),
      ),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    e.request.method !== "GET" ||
    u.pathname.startsWith("/api/") ||
    u.pathname === "/privacy" || u.pathname.endsWith(".html")
  )
    return;
  if (
    e.request.mode !== "navigate" &&
    !/^\/(assets\/|icon|logo|manifest)/.test(u.pathname)
  )
    return;
  const key = e.request.mode === "navigate" ? "/" : e.request;
  e.respondWith(
    (async () => {
      const cache = await caches.open(name);
      try {
        const response = await fetch(e.request);
        if (response.ok) await cache.put(key, response.clone());
        return response;
      } catch {
        return (await cache.match(key)) || Response.error();
      }
    })(),
  );
});
