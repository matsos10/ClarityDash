// Service worker da PWA: funciona offline (o cofre é local).
const CACHE = 'claritypass-v1';
const FILES = [
  './', 'index.html', 'styles.css', 'app.js', 'icons.js', 'platform.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'core/crypto.js', 'core/storage.js', 'core/vault.js', 'core/csv.js', 'core/importers.js', 'core/generator.js', 'core/words.js',
  'core/totp.js', 'core/health.js', 'core/sync.js',
];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // rede primeiro (atualizações), cache como alternativa offline
  e.respondWith(fetch(e.request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request)));
});
