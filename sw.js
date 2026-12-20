// Service worker: precaches the whole app so it works offline.
// Online: always tries the network first (so updates show up immediately).
// Offline (or network slower than NETWORK_TIMEOUT_MS): serves the cached copy.
// Bump CACHE_VERSION whenever the list of cached files changes.
const CACHE_VERSION = 'v10';
const CACHE_NAME = `hk-mahjong-${CACHE_VERSION}`;
const NETWORK_TIMEOUT_MS = 3000;

const PRECACHE = [
  './',
  'index.html',
  'hands.html',
  'css/style.css',
  'js/app.js',
  'js/engine.js',
  'js/hands-page.js',
  'js/tiles.js',
  'js/hand-examples.js',
  'js/pwa.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // cache: 'reload' bypasses the browser HTTP cache so we never precache stale files.
      Promise.all(
        PRECACHE.map(async (url) => {
          const res = await fetch(new Request(url, { cache: 'reload' }));
          if (!res.ok) throw new Error(`Precache failed for ${url}: ${res.status}`);
          await cache.put(url, res);
        })
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('hk-mahjong-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function fetchFresh(req, cache) {
  return fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  });
}

// Network first, cache fallback.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const fromCache = () => cache.match(req, { ignoreSearch: true });
      const network = fetchFresh(req, cache);
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_TIMEOUT_MS));

      try {
        const res = await Promise.race([network, timeout]);
        if (res) return res;
      } catch {
        // offline: fall through to the cache
      }
      const cached = await fromCache();
      if (cached) {
        network.catch(() => {}); // let the slow request finish and refresh the cache
        return cached;
      }
      try {
        return await network;
      } catch {
        if (req.mode === 'navigate') {
          const shell = await cache.match('index.html');
          if (shell) return shell;
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })
  );
});
