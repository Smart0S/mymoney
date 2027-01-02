// Keeps the app files on the phone so it opens without internet. Your data is not here.
const CACHE = 'my-money-27';
const FILES = ['./', 'index.html', 'voice.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'onest-latin.woff2', 'onest-latin-ext.woff2', 'onest-cyrillic.woff2', 'onest-cyrillic-ext.woff2', 'poiret-latin.woff2', 'poiret-cyrillic.woff2', 'poiret-cyrillic-ext.woff2', 'handjet-latin.woff2', 'handjet-cyrillic.woff2', 'handjet-cyrillic-ext.woff2', 'caveat-latin.woff2', 'caveat-cyrillic.woff2', 'caveat-cyrillic-ext.woff2'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('my-money-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
// Answer from the phone at once, and fetch a newer version for the next start.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  }));
});
