// Service worker: guarda a app para funcionar offline. Não guarda dados pessoais (esses estão no IndexedDB).
const V = 'caderneta-v1.20.0';
const FILES = ['./', 'index.html', 'css/app.css', 'js/theme.js', 'js/app.js', 'js/model.js', 'js/ftl.js', 'js/parse.js', 'js/anac.js', 'js/io.js', 'js/db.js', 'js/map.js', 'js/demo.js', 'js/pdfparse.js', 'js/planparse.js', 'js/transparse.js', 'js/pedidos.js', 'js/adsb.js', 'js/rest.js',
  'lib/xlsx.full.min.js', 'lib/jszip.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'data/airports.json', 'data/land.json', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('caderneta-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || e.request.url.includes('version.json')) return;
  // rede primeiro (para receber actualizações); com rede fraca, ao fim de 3 s usa a cópia guardada; sem rede, a cópia.
  // Só respostas válidas (200, do próprio site) vão para a cache: um erro nunca substitui um ficheiro bom.
  const net = fetch(e.request, { cache: 'no-cache' });
  e.waitUntil(net.then((r) => { if (r.ok && r.type === 'basic') { const c = r.clone(); return caches.open(V).then((ca) => ca.put(e.request, c)); } }).catch(() => {}));
  const cached = () => caches.match(e.request, { ignoreSearch: true });
  const slow = new Promise((ok) => setTimeout(ok, 3000)).then(cached);
  e.respondWith(Promise.race([net.catch(() => null), slow.then((c) => c || net)]).then((r) => r || cached().then((c) => c || net)));
});
