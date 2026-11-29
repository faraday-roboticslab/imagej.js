/* LUMEN : service worker (mode hors ligne). Application mise en cache, bibliothèques CDN (Pyodide, ONNX Runtime) mémorisées à la première utilisation. */
const V = 'lumen-v0.6';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url), cdn = u.hostname === 'cdn.jsdelivr.net', same = u.origin === location.origin;
  if (!cdn && !same) return;
  if (same && (r.mode === 'navigate' || u.pathname.endsWith('.html'))) { e.respondWith(fetch(r).then(x => { const c = x.clone(); caches.open(V).then(ch => ch.put(r, c)); return x; }).catch(() => caches.match(r).then(m => m || caches.match('./index.html')))); return; }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(x => { if (x.ok) { const c = x.clone(); caches.open(V).then(ch => ch.put(r, c)); } return x; })));
});
