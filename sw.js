// Network-first: always fresh when online (new words show up right after a push), cached for offline.
const CACHE = 'espanol-v6';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'check.js', 'data.js', 'manifest.webmanifest', 'icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // no-cache: always ask the server whether a file changed, so the phone's own HTTP cache
    // can never serve an old app.js after a push
    fetch(e.request.url, { cache: 'no-cache' })
      .then((res) => {
        // never let an error page (404/500/captive portal) replace a good cached copy
        if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
