const CACHE_NAME = "video-work-dashboard-v244";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/design-tokens.css?v=2",
  "/styles.css?v=90",
  "/overview-geist.css?v=6",
  "/overview-refined.css?v=7",
  "/mobile-responsive.css?v=3",
  "/work-task.css?v=39",
  "/work-studio.css?v=2",
  "/mobile-studio.css?v=58",
  "/mobile-calendar.css?v=37",
  "/notifications.css?v=59",
  "/work-geist.css?v=14",
  "/task-geist.css?v=4",
  "/calendar-geist.css?v=4",
  "/studio-geist.css?v=16",
  "/board-geist.css?v=4",
  "/admin-geist.css?v=21",
  "/monthly-report-geist.css?v=3",
  "/account-geist.css?v=10",
  "/mobile-task-geist.css?v=10",
  "/mobile-video-geist.css?v=19",
  "/mobile-work-geist.css?v=34",
  "/mobile-calendar-geist.css?v=8",
  "/mobile-notification-geist.css?v=5",
  "/mobile-more-geist.css?v=9",
  "/mobile-board-geist.css?v=6",
  "/mobile-studio-geist.css?v=11",
  "/lib/monthly-report-core.js?v=14",
  "/lib/monthly-report-docx.js?v=7",
  "/templates/monthly-report-template.docx?v=1",
  "/app.js?v=199",
  "/lib/dashboard-sync.js?v=3",
  "/dashboard-improvements.css?v=11",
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
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.hostname.includes("supabase.co")) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", copy));
          return response;
        })
        .catch(() => caches.match("/index.html"))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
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
