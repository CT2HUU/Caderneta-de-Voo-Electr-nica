// Service worker: guarda a app para funcionar offline. Não guarda dados pessoais (esses estão no IndexedDB).
const V = 'caderneta-v1.8.2';
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/model.js', 'js/ftl.js', 'js/parse.js', 'js/anac.js', 'js/io.js', 'js/db.js', 'js/map.js', 'js/demo.js', 'js/pdfparse.js',
  'lib/xlsx.full.min.js', 'lib/jszip.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'data/airports.json', 'data/land.json', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || e.request.url.includes('version.json')) return;
  // rede primeiro (para receber actualizações), cache se estiver offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
