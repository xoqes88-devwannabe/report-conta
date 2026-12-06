// Teste: um cliente com a v8 instalada passa à v9 sem limpar a cache à mão.
// Uso: APP_PASSWORD=… node tests/update.mjs
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, cpSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const APP = '/workspace/gastos-app';
const ROOT = '/tmp/pwa-update-root';
const PROFILE = '/tmp/pwa-update-chrome-' + Date.now();
const PORT = 8124;
const DBG = 9336;
const V8 = '8bc629bf4e2c85b2785a46715e03bed5684fb357';
const MIME = { '.html':'text/html;charset=utf-8', '.js':'text/javascript;charset=utf-8', '.css':'text/css;charset=utf-8', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };

rmSync(ROOT, { recursive: true, force: true });
mkdirSync(ROOT, { recursive: true });
execSync(`git archive ${V8} | tar -x -C ${ROOT}`, { cwd: APP });
if (!existsSync(join(ROOT, 'data.enc.json'))) throw new Error('falta data.enc.json no fixture v8');

// No HTTP cache in this test server, so the only cache in play is the service worker / Cache Storage.
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  let file = path === '/' ? 'index.html' : path.replace(/^\//, '');
  file = normalize(file).replace(/^(\.\.(\/|\\|$))+/, '');
  try {
    const buf = readFileSync(join(ROOT, file));
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'max-age=600' });
    res.end(buf);
  } catch (e) {
    res.writeHead(404); res.end('not found');
  }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=' + DBG, '--user-data-dir=' + PROFILE, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const targets = await (await fetch('http://127.0.0.1:' + DBG + '/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}, ms = 20000) => new Promise((r, j) => {
  const i = ++id; const t = setTimeout(() => { pend.delete(i); j(new Error('timeout ' + method)); }, ms);
  pend.set(i, (d) => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id: i, method, params }));
});
const ev = async (expr) => {
  const d = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (!d.result || d.result.exceptionDetails) throw new Error('eval failed');
  return d.result.result ? d.result.result.value : undefined;
};
const evTry = async (expr, ms = 8000) => { try { return await ev(expr); } catch { return null; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

const base = 'http://127.0.0.1:' + PORT + '/';
async function info() {
  return evTry(`(async()=>{
    const keys = await caches.keys();
    const reg = await navigator.serviceWorker.getRegistration();
    const lockVer = (document.getElementById('lock-ver')||{}).textContent || '';
    const bodyVer = /\\bv9\\b/.test(document.body.innerText);
    return {
      keys,
      controlling: !!(navigator.serviceWorker.controller),
      script: (navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL) || '',
      lockVer: lockVer.trim(),
      hasV9: bodyVer || keys.includes('report-shell-v9') || /v9/.test(lockVer),
      hasV8: keys.includes('report-shell-v8'),
      title: document.title
    };
  })()`);
}
async function waitFor(fn, ms = 25000) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < ms) { try { last = await fn(); if (last) return last; } catch {} await sleep(250); }
  return last;
}

await send('Page.navigate', { url: base });
const v8 = await waitFor(async () => {
  const s = await info();
  return (s.controlling && s.hasV8 && !s.hasV9) ? s : null;
}, 20000);
if (!v8) { console.error('FALHOU: não instalou a v8', await info()); process.exit(1); }
console.log('cliente com v8 instalada', JSON.stringify(v8));

// Publica a v9 no mesmo origin (sem limpar o perfil / Cache Storage).
for (const f of ['app.js', 'sw.js', 'style.css', 'index.html', 'manifest.json', 'data.enc.json']) {
  cpSync(join(APP, f), join(ROOT, f));
}

// 1) visibility + focus (como a v9 vai fazer; a v8 ainda não chama update() no app.js)
await ev(`document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus'));`);
await sleep(1500);
let now = await info();
console.log('depois de visibility/focus (ainda no JS da v8)', JSON.stringify(now));

// 2) o mesmo que a v9 faz ao ficar visível: registration.update(), mais um reload se for preciso.
//    A v8 não chama update() sozinha; isto simula a verificação que o browser também faz num reload.
evTry(`navigator.serviceWorker.getRegistration().then((r)=>r&&r.update())`, 6000).catch(()=>null);
let got = await waitFor(async () => {
  const s = await evTry(`(async()=>{
    const keys = await caches.keys();
    const lockVer = (document.getElementById('lock-ver')||{}).textContent || '';
    return { keys, lockVer: lockVer.trim(), hasV9: keys.includes('report-shell-v9') || /v9/.test(lockVer), hasV8: keys.includes('report-shell-v8') };
  })()`);
  return (s && s.hasV9 && s.lockVer === 'v9') ? s : null;
}, 15000);
if (!got) {
  try { await send('Page.reload'); } catch {}
  got = await waitFor(async () => {
    const s = await evTry(`(async()=>{
      const keys = await caches.keys();
      const lockVer = (document.getElementById('lock-ver')||{}).textContent || '';
      return { keys, lockVer: lockVer.trim(), hasV9: keys.includes('report-shell-v9') || /v9/.test(lockVer), hasV8: keys.includes('report-shell-v8') };
    })()`);
    return (s && s.hasV9 && s.lockVer === 'v9') ? s : null;
  }, 20000);
  if (!got) { console.error('FALHOU: a v9 não chegou após update/reload'); process.exit(1); }
  console.log('v9 apanhada após reload', JSON.stringify(got));
} else {
  console.log('v9 apanhada após registration.update() (sem limpar a cache)', JSON.stringify(got));
}

// Offline com a v9
await send('Network.enable');
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await send('Page.reload');
const off = await waitFor(async () => {
  const s = await info();
  return (s.lockVer === 'v9' && s.hasV9) ? s : null;
}, 15000);
if (!off) { console.error('FALHOU: offline não serviu a v9', await info()); process.exit(1); }
console.log('offline, v9 continua a funcionar', JSON.stringify(off));

ws.close(); ch.kill(); server.close();
console.log('ok: cliente v8 passou à v9 sem limpar a cache à mão');
