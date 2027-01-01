// Lagrer appen på telefonen så den virker uten nett.
const CACHE = 'forblanding-v79';
const FILER = ['./', './index.html', './manifest.json', './ikon-192.png', './ikon-512.png', './ikon-180.png', './sync.js', './firebase-config.js', './pdfimport.js', './forliste.js', './melking.js', './brunst.js', './utmeldt.js', './ytelse.js', './skifter.js', './sproyting.js', './idag.js', './backup.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILER.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
// Nett først (så du får nyeste versjon), lagret kopi når du er uten dekning.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // Bare appens egne filer og Firebase-biblioteket; Firestore håndterer selv sin egen frakoblede lagring.
  if (url.origin !== location.origin && !['www.gstatic.com', 'cdnjs.cloudflare.com'].includes(url.hostname)) return;
  // Appens egne filer hentes forbi nettleserens HTTP-mellomlager, så nyeste versjon alltid brukes når du har nett.
  const hent = url.origin === location.origin ? fetch(e.request, { cache: 'no-cache' }) : fetch(e.request);
  e.respondWith(hent.then(r => {
    if (r.ok) { const kopi = r.clone(); caches.open(CACHE).then(c => c.put(e.request, kopi)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
