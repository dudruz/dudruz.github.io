/* Abre sem internet e mostra os avisos. Sempre tenta a versão nova primeiro. */
const C = 'cume-1', CASCA = ['./', 'index.html', 'nuvem.js', 'vendor/supabase.js', 'manifest.webmanifest', 'img/192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(CASCA))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('cume-') && x != C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), fonte = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method != 'GET' || !(u.origin == location.origin && u.href.startsWith(registration.scope) || fonte)) return;
  const rede = () => fetch(e.request).then(r => { if (r.ok || r.type == 'opaque') { const c = r.clone(); e.waitUntil(caches.open(C).then(x => x.put(e.request, c))); } return r; });
  e.respondWith(fonte ? caches.match(e.request).then(r => r || rede()) : rede().catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(registration.showNotification(d.titulo || 'Cume', { body: d.corpo || '', icon: 'img/192.png', badge: 'img/192.png', data: d.url || './' })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const u = new URL(e.notification.data, registration.scope).href; e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => x.url.startsWith(registration.scope)); return c ? c.focus().then(w => w.navigate(u)).catch(() => {}) : clients.openWindow(u); })); });
