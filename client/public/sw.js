const name = "contribly-premium-v2";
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
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  await caches.delete("contribly-premium-v1");
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    e.request.method !== "GET" ||
    u.pathname.startsWith("/api/") || u.search ||
    (e.request.mode === "navigate" && u.pathname !== "/") ||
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
        if (u.pathname.startsWith("/assets/")) {
          const saved = await cache.match(key);
          if (saved) return saved;
        }
        const response = await fetch(e.request);
        if (response.ok && !response.redirected && !/no-store|private/i.test(response.headers.get("cache-control") || ""))
          await cache.put(key, response.clone()).catch(() => {});
        return response;
      } catch {
        return (await cache.match(key)) || Response.error();
      }
    })(),
  );
});
