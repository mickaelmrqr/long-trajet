// Garde l'appli disponible sans réseau : réseau d'abord (toujours vérifié auprès du serveur), copie locale sinon.
const CACHE = 'long-trajet-v11';
const FICHIERS = ['./', 'index.html', 'app.js', 'config.js', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const mode = e.request.cache === 'reload' ? 'reload' : 'no-cache';
  e.respondWith(fetch(u.href, { cache: mode }).then(r => {
    if (r.redirected) return Response.redirect(r.url, 302);
    if (r.ok) { const copie = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copie)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
