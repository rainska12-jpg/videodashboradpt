const CACHE_NAME = "video-work-dashboard-v249";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/design-tokens.css?v=3",
  "/styles.css?v=92",
  "/overview-geist.css?v=8",
  "/overview-refined.css?v=7",
  "/mobile-responsive.css?v=4",
  "/work-task.css?v=40",
  "/work-studio.css?v=3",
  "/mobile-studio.css?v=59",
  "/mobile-calendar.css?v=38",
  "/notifications.css?v=60",
  "/work-geist.css?v=15",
  "/task-geist.css?v=5",
  "/calendar-geist.css?v=5",
  "/studio-geist.css?v=17",
  "/board-geist.css?v=5",
  "/admin-geist.css?v=23",
  "/monthly-report-geist.css?v=4",
  "/account-geist.css?v=11",
  "/mobile-task-geist.css?v=11",
  "/mobile-video-geist.css?v=20",
  "/mobile-work-geist.css?v=35",
  "/mobile-calendar-geist.css?v=9",
  "/mobile-notification-geist.css?v=6",
  "/mobile-more-geist.css?v=10",
  "/mobile-board-geist.css?v=7",
  "/mobile-studio-geist.css?v=12",
  "/lib/monthly-report-core.js?v=14",
  "/lib/monthly-report-docx.js?v=7",
  "/templates/monthly-report-template.docx?v=1",
  "/lib/backup-panel.js?v=1",
  "/app.js?v=201",
  "/lib/dashboard-sync.js?v=3",
  "/dashboard-improvements.css?v=12",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("video-work-dashboard-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;

  if (event.request.mode === "navigate") {
    if (!["/", "/index.html"].includes(url.pathname)) return;
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok && !response.redirected && !url.search) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("/index.html", { cacheName: CACHE_NAME }))
    );
    return;
  }

  if (!CORE_ASSETS.includes(url.pathname + url.search)) return;
  event.respondWith(
    caches.match(event.request, { cacheName: CACHE_NAME }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok && url.origin === location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    })
  );
});
