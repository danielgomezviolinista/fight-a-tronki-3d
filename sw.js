const CACHE_NAME = "fight-a-tronki-3d-v4";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./main.js",
  "./vfx.js",
  "./manifest.json",
  "./assets/icon-512.png",
  "./assets/stage/patio_bg.jpeg",
  "./assets/stage/patio_floor.jpeg",
  "./assets/vfx/baguette.png",
  "./assets/vfx/banana.png",
  "./assets/vfx/banana_peel.png",
  "./assets/vfx/drawing_paper.png",
  "./assets/vfx/ring.png",
  "./assets/vfx/harpoon.png",
  "./assets/vfx/luis_meteor.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first + caché dinámico para FBX, escenarios y audio
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
