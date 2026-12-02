/**
 * Chef Knight Offline PWA Service Worker.
 * - NEVER caches version.json so useAppUpdateCheck always detects new GitHub Pages deploys immediately.
 * - Network-First for HTML navigation so fresh deploys load right away while still launching offline.
 * - Stale-While-Revalidate for hashed static assets, sprites, and manifest for instant offline startup.
 */

const CACHE_NAME = 'chef-knight-offline-v3';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('chef-knight-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // CRITICAL: Never cache version.json so automatic update notifications remain 100% accurate.
  if (url.pathname.endsWith('/version.json') || url.pathname === '/version.json') {
    event.respondWith(fetch(request));
    return;
  }

  // Navigation requests (index.html): network-first with offline cache fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const fallback = await caches.match('./');
          return fallback || Response.error();
        }),
    );
    return;
  }

  // Static assets (JS, CSS, sprites, manifest): stale-while-revalidate.
  const isStaticAsset =
    /\.(?:js|css|webp|png|jpg|jpeg|svg|woff2|webmanifest)$/i.test(url.pathname);
  if (!isStaticAsset) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            void cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkPromise;
    }),
  );
});
