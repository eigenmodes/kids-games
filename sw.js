// Offline cache for the learning games. Bump VERSION after changing any file.
const VERSION = 'games-v5';
const FILES = ['./', 'index.html', 'math.html', 'clock.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'common.css', 'common.js', 'letters.html', 'concepts.html', 'memory.html', 'logic.html', 'english.html', 'legacy.css'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Own files: cache first. Google Fonts: cache after first load, so the font works offline too.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !isFont) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(e.request, copy));
    }
    return res;
  })));
});
