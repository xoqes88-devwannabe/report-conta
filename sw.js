const V = 'report-shell-v10.0.0';
const SHELL = ['./', 'index.html', 'app.js', 'style.css', 'manifest.json', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'data.enc.json'];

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
    await Promise.all(keys.filter((k) => k !== V).map((k) => caches.delete(k)));
    await self.clients.claim();
    // Força um reload nos clientes já abertos (incluindo a PWA em v8, que ainda não escuta controllerchange).
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await Promise.all(windows.map((c) => c.url && c.navigate(c.url).catch(() => {})));
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  const isData = u.pathname.endsWith('data.enc.json');
  const isManifest = u.pathname.endsWith('manifest.json');
  const isNav = r.mode === 'navigate' || /\/$|\/index\.html$/.test(u.pathname);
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
    if (isData || isNav || isManifest) {
      // manifest sempre da rede (Chrome lê-o para atualizar a WebAPK); cache só offline.
      try { return await fromNet(); } catch (err) {
        const hit = await fromCache();
        if (hit) return hit;
        throw err;
      }
    }
    const hit = await fromCache();
    const net = fromNet().catch(() => undefined);
    if (hit) { net.then(() => {}); return hit; }
    const fresh = await net;
    if (fresh) return fresh;
    return (await c.match('index.html')) || (await c.match('./'));
  })());
});
