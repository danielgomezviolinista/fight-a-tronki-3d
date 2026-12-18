const CACHE_PREFIX = "fight-a-tronki-3d-";
const CACHE_NAME = `${CACHE_PREFIX}v5`;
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

// Solo se borran versiones viejas de ESTE juego: el dominio github.io lo comparten otras PWA
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

async function fetchAndStore(event) {
  const res = await fetch(event.request);
  if (res.status === 200) {
    const clone = res.clone();
    // Si el móvil no tiene espacio, el juego sigue funcionando sin guardar el archivo
    event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)).catch(() => {}));
  }
  return res;
}

// Assets y three.js: primero caché (no se vuelven a descargar en cada combate).
// Al cambiar cualquier asset hay que subir la versión de CACHE_NAME.
async function cacheFirst(event) {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match(event.request)) || fetchAndStore(event);
}

// Código: primero red; si tarda más de 4 s o falla, la copia guardada
async function networkFirst(event) {
  const network = fetchAndStore(event);
  network.catch(() => {});
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(event.request, { ignoreSearch: true });
  if (!cached) return network;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), 4000));
  return Promise.race([network.catch(() => cached), timeout]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  const isAsset = (url.origin === self.location.origin && url.pathname.includes("/assets/")) || url.hostname === "cdn.jsdelivr.net";
  event.respondWith(isAsset ? cacheFirst(event) : networkFirst(event));
});
