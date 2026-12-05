const V = 'report-shell-v5';
const SHELL = ['./', 'index.html', 'app.js', 'style.css', 'manifest.json', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'data.enc.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return;
  const isData = u.pathname.endsWith('data.enc.json');
  // dados: rede primeiro (para apanhar a atualização mensal), cache se offline
  // resto: cache primeiro, atualiza em segundo plano
  e.respondWith(caches.open(V).then(async (c) => {
    const hit = await c.match(r, { ignoreSearch: true });
    const net = fetch(isData ? new Request(r, { cache: 'no-cache' }) : r).then((res) => { if (res.ok) c.put(r, res.clone()); return res; });
    if (isData) return net.catch(() => hit);
    if (hit) { net.catch(() => {}); return hit; }
    return net.catch(() => c.match('index.html'));
  }));
});
