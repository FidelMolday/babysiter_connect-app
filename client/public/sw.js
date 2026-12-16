// ---- Install: precache manifest entries ----
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(
    (async () => {
      try {
        const manifest = self.__WB_MANIFEST || [];
        const cache = await caches.open("precache-v1");
        await Promise.allSettled(
          manifest
            .filter(entry => entry.url)
            .map(entry =>
              cache.add(entry.url).catch(() => {})
            )
        );
      } catch (err) {
        console.error("[SW] Precaching failed:", err);
      }
    })()
  );
});

// ---- Activate: claim clients, delete old caches ----
self.addEventListener("activate", e => {
  e.waitUntil(
    Promise.all([
      clients.claim(),
      // Flush stale image cache (e.g. OSM blocked-tile placeholders cached at 200)
      caches.delete("images"),
      caches.keys().then(keys =>
        Promise.all(
          keys
            .filter(k => k !== "precache-v1" && k !== "images" && k !== "runtime")
            .map(k => caches.delete(k))
        )
      ),
    ])
  );
});

// ---- Fetch: serve from cache, network fallback for SPA ----
self.addEventListener("fetch", e => {
  const { request } = e;
  const url = new URL(request.url);

  // SPA navigation: serve index.html from precache
  if (request.mode === "navigate") {
    e.respondWith(
      caches.match("/index.html").then(cached =>
        cached || fetch(request).catch(() => new Response("Offline", { status: 503 }))
      )
    );
    return;
  }

  // Images: cache-first with background refresh
  if (request.destination === "image") {
    e.respondWith(
      caches.open("images").then(cache =>
        cache.match(request).then(cached => {
          const fetchPromise = fetch(request)
            .then(res => {
              // Don't cache OSM blocked-tile placeholders (200 with x-blocked header)
              const isOSMTile = url.hostname.endsWith(".tile.openstreetmap.org");
              if (res.ok && !(isOSMTile && res.headers.has("x-blocked"))) {
                cache.put(request, res.clone());
              }
              return res;
            })
            .catch(() => cached || fetch(request).catch(() => new Response("", { status: 504 })));
          return cached || fetchPromise;
        })
      )
    );
    return;
  }

  // Static assets (JS, CSS): precache or network
  if (request.destination === "script" || request.destination === "style") {
    e.respondWith(
      caches.match(request).then(cached =>
        cached || fetch(request).catch(() => new Response("", { status: 504 }))
      )
    );
    return;
  }

  // Everything else: network first, cache fallback, never undefined
  e.respondWith(
    fetch(request).catch(() =>
      caches.match(request).then(cached => cached || new Response("Service Unavailable", { status: 503 }))
    )
  );
});
