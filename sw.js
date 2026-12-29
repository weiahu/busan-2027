const APP_CACHE = 'busan-2027-shell-v1';
const TILE_CACHE = 'busan-2027-tiles-v1';
const MAX_TILES = 1200;

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== APP_CACHE && k !== TILE_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1. Offline-first tile cache shared with One-Click Offline Map Downloader
  if (url.hostname.endsWith('openstreetmap.org')) {
    event.respondWith(
      caches.open(TILE_CACHE).then(async cache => {
        // Match by URL string so pre-fetched CORS requests and <img> requests share entries cleanly
        const cached = await cache.match(req.url) || await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
          if (res && res.ok) {
            cache.put(req.url, res.clone());
            cache.keys().then(keys => {
              if (keys.length > MAX_TILES) cache.delete(keys[0]);
            });
          }
          return res;
        } catch (_) {
          return new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  // 2. Cache-first with background refresh for same-origin PWA shell files
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(APP_CACHE).then(async cache => {
        const cached = await cache.match(req) || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
        const fetchPromise = fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => null);
        return cached || (await fetchPromise) || new Response('Offline', { status: 503 });
      })
    );
  }
});
