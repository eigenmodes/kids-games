// Offline support for the learning games.
// Online: always fetch the latest file (so updates show up at once) and refresh the cache.
// Offline: serve the cached copy. Bump VERSION when the file list changes.
const VERSION = 'games-v18';
const FILES = ['./', 'index.html', 'math.html', 'clock.html', 'letters.html', 'english.html', 'concepts.html', 'memory.html', 'logic.html',
  'common.css', 'common.js', 'legacy.css', 'paper.css', 'players.js', 'progress.html', 'monster.html', 'tower.html', 'animals.html', 'dressup.html', 'speech.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !isFont) return;

  // fonts never change: cache first
  if (isFont) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return res;
    })));
    return;
  }
  // own files: network first, cache as fallback
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
