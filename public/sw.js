/* DigiShop Service Worker — Offline Shell & Fast Repeat Loads */
const SHELL_CACHE = 'digishop-shell-v2';
const RUNTIME_CACHE = 'digishop-runtime-v2';

const SHELL_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon.ico',
  '/favicon-32x32.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/assets/aistudio/Digishop_logo_7756044b.png',
  '/assets/aistudio/digishop_favicon_5206958b.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      cache.addAll(SHELL_ASSETS).catch(() => Promise.resolve()),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k)),
      ),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    // Cache Google Fonts assets safely with CacheFirst
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
      event.respondWith(
        caches.open(RUNTIME_CACHE).then(async (cache) => {
          const cached = await cache.match(request);
          if (cached) return cached;
          const fresh = await fetch(request);
          if (fresh.ok || fresh.type === 'opaque') {
            cache.put(request, fresh.clone());
          }
          return fresh;
        }),
      );
    }
    return;
  }

  // Never cache private/authenticated/mutating API routes or dynamic sitemap
  if (
    url.pathname.startsWith('/api/admin') ||
    url.pathname.startsWith('/api/vendor') ||
    url.pathname.startsWith('/api/auth') ||
    url.pathname.startsWith('/api/customer') ||
    url.pathname.startsWith('/api/orders')
  ) {
    return;
  }

  // Network-first for public storefront catalog so prices & stock stay fresh
  if (url.pathname.startsWith('/api/storefront') || url.pathname.startsWith('/api/vendors')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request)),
    );
    return;
  }

  // Navigation requests: network-first with cached SPA shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match('/'))),
    );
    return;
  }

  // Static assets: stale-while-revalidate
  if (
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.woff2')
  ) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
  }
});
