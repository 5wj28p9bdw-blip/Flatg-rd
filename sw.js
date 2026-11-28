// Lagrer appen på telefonen så den virker uten nett.
const CACHE = 'forblanding-v3';
const FILER = ['./', './index.html', './manifest.json', './ikon-192.png', './ikon-512.png', './ikon-180.png', './sync.js', './firebase-config.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILER)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
// Nett først (så du får nyeste versjon), lagret kopi når du er uten dekning.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // Bare appens egne filer og Firebase-biblioteket; Firestore håndterer selv sin egen frakoblede lagring.
  if (url.origin !== location.origin && url.hostname !== 'www.gstatic.com') return;
  e.respondWith(fetch(e.request).then(r => {
    const kopi = r.clone(); caches.open(CACHE).then(c => c.put(e.request, kopi)); return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
