// ============================================================================
// TERS KURAL — Service Worker (PWA Çevrimdışı Önbellek)
// Oyun dosyasını ve manifesti önbelleğe alır; Supabase/leaderboard isteklerini
// KESİNLİKLE önbelleğe almaz.
// ============================================================================

const CACHE_NAME = 'ters-kural-v3.1.0';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
];

function isLeaderboardOrApiRequest(url) {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('.supabase.co') || u.hostname.endsWith('.supabase.in')) {
      return true;
    }
    if (
      u.pathname.includes('/functions/v1/') ||
      u.pathname.includes('/rest/v1/') ||
      u.pathname.includes('/auth/v1/')
    ) {
      return true;
    }
  } catch (_) {}
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (isLeaderboardOrApiRequest(req.url)) return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML gezinmeleri için ağ öncelikli, çevrimdışıysa önbellekten sun
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Diğer yerel statik varlıklar için önbellek öncelikli
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
