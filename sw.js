const V = 'report-shell-v10.3.1';
const CACHE_PREFIX = 'report-shell-';
const SHELL = ['./', 'index.html', 'boot.js', 'app.js', 'style.css', 'manifest.json', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'data.enc.json'];

function scopeBase() {
  return new URL(self.registration.scope);
}
function inScope(url) {
  const s = scopeBase();
  return url.origin === s.origin && (url.pathname === s.pathname || url.pathname.startsWith(s.pathname));
}
function isAppNavigation(url) {
  if (!inScope(url)) return false;
  const s = scopeBase();
  const indexPath = new URL('index.html', s).pathname;
  return url.pathname === s.pathname || url.pathname === indexPath || url.pathname === s.pathname.replace(/\/$/, '');
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.all(SHELL.map(async (u) => {
      const res = await fetch(new Request(u, { cache: 'reload' }));
      if (!res.ok) throw new Error('falha ao guardar ' + u);
      await c.put(u, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== V).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (!inScope(u)) return;
  const isData = /(?:^|\/)data\.enc\.json$/.test(u.pathname);
  const isManifest = /(?:^|\/)manifest\.json$/.test(u.pathname);
  const isNav = r.mode === 'navigate' && isAppNavigation(u);
  e.respondWith((async () => {
    const c = await caches.open(V);
    const fromNet = async () => {
      const res = await fetch(new Request(r, { cache: isData || isNav || isManifest ? 'no-cache' : 'reload' }));
      if (res.ok) {
        await c.put(r, res.clone());
        if (isNav) {
          await c.put('index.html', res.clone());
          await c.put('./', res.clone());
        }
      }
      return res;
    };
    const fromCache = async () => {
      const hit = await c.match(r, { ignoreSearch: true });
      if (hit) return hit;
      if (isNav) return (await c.match('index.html')) || (await c.match('./'));
      return undefined;
    };
    const fromNetOrCache = async () => {
      try {
        const res = await fromNet();
        if (res && res.ok) return res;
        const hit = await fromCache();
        if (hit) return hit;
        return res;
      } catch (err) {
        const hit = await fromCache();
        if (hit) return hit;
        throw err;
      }
    };
    if (isData || isNav || isManifest) {
      // Rede primeiro; em HTTP de erro ou falha de rede, usa a cópia em cache.
      return fromNetOrCache();
    }
    const hit = await fromCache();
    const net = fromNet().catch(() => undefined);
    if (hit) {
      e.waitUntil(net.then(() => {}));
      return hit;
    }
    const fresh = await net;
    if (fresh) return fresh;
    return (await c.match('index.html')) || (await c.match('./'));
  })());
});
