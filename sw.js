const CACHE_NAME = "my-apps-v1";

const FILES_TO_CACHE = [
  "/",
  "/index.html",
  "/manifest.json",
  "/css/style.css",
  "/js/main.js",

  "/apps/timer/index.html",
  "/apps/timer/style.css",
  "/apps/timer/script.js",

  "/apps/srt-convert/index.html",
  "/apps/srt-convert/style.css",
  "/apps/srt-convert/script.js"
];

// تخزين الملفات عند تثبيت Service Worker
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(FILES_TO_CACHE))
  );
});

// حذف النسخ القديمة عند تحديث الموقع
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );
});

// تقديم الملفات المخزنة عند الطلب
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      return cachedResponse ||
        fetch(event.request);
    })
  );
});