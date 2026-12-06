// Teste: a sessão sobrevive a recifrar os dados com o mesmo salt (sync Coverflex).
// Uso: APP_PASSWORD=… node tests/salt.mjs
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, cpSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const APP = '/workspace/gastos-app';
const DATA = '/workspace/gastos-data/data.json';
const ROOT = '/tmp/pwa-salt-root';
const PROFILE = '/tmp/pwa-salt-chrome-' + Date.now();
const PORT = 8125;
const DBG = 9337;
const pw = process.env.APP_PASSWORD;
if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
const MIME = { '.html':'text/html;charset=utf-8', '.js':'text/javascript;charset=utf-8', '.css':'text/css;charset=utf-8', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };

rmSync(ROOT, { recursive: true, force: true });
mkdirSync(ROOT, { recursive: true });
for (const f of ['app.js', 'sw.js', 'style.css', 'index.html', 'manifest.json', 'data.enc.json', 'encrypt.mjs', 'decrypt.mjs']) {
  cpSync(join(APP, f), join(ROOT, f));
}

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  let file = path === '/' ? 'index.html' : path.replace(/^\//, '');
  file = normalize(file).replace(/^(\.\.(\/|\\|$))+/, '');
  try {
    const buf = readFileSync(join(ROOT, file));
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(buf);
  } catch (e) { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=' + DBG, '--user-data-dir=' + PROFILE, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const targets = await (await fetch('http://127.0.0.1:' + DBG + '/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r, j) => {
  const i = ++id; const t = setTimeout(() => { pend.delete(i); j(new Error('timeout ' + method)); }, 20000);
  pend.set(i, (d) => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id: i, method, params }));
});
const ev = async (expr) => {
  const d = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (!d.result || d.result.exceptionDetails) throw new Error('eval: ' + JSON.stringify(d.result && d.result.exceptionDetails || d));
  return d.result.result ? d.result.result.value : undefined;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

function fail(msg, s) { console.error('FALHOU:', msg, s ? JSON.stringify(s) : ''); cleanup(1); }
function cleanup(code) {
  try { ws.close(); } catch {}
  try { ch.kill(); } catch {}
  try { server.close(); } catch {}
  rmSync('/tmp/gastos-salt-plain.json', { force: true });
  rmSync(join(ROOT, 'data.json'), { force: true });
  process.exit(code);
}
async function waitFor(fn, ms = 25000) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < ms) { try { last = await fn(); if (last) return last; } catch {} await sleep(200); }
  return last;
}
async function state() {
  return ev(`(()=>{
    const lock=document.getElementById('lock'), app=document.getElementById('app');
    const cs=lock&&getComputedStyle(lock);
    const small=(document.querySelector('header.top small')||{}).textContent||'';
    const cf=document.getElementById('coverflex');
    return {
      booting: document.documentElement.classList.contains('booting'),
      isOpen: document.body.classList.contains('is-open'),
      lockVisible: !!(lock && !lock.hidden && cs && cs.display!=='none' && lock.getBoundingClientRect().height>50),
      appHidden: !app || app.hidden,
      updated: small,
      mesCurso: !!(cf && /m[êe]s em curso/i.test(cf.innerText)),
      burger: !!(cf && /Burger King/.test(cf.innerText))
    };
  })()`);
}

const base = 'http://127.0.0.1:' + PORT + '/';
await send('Page.navigate', { url: base });
const locked = await waitFor(async () => { const s = await state(); return (!s.booting && s.lockVisible && !s.isOpen) ? s : null; });
if (!locked) fail('não apareceu o login', await state().catch(()=>null));
await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
await send('Input.insertText', { text: pw });
await ev(`document.getElementById('f').requestSubmit()`);
const opened = await waitFor(async () => { const s = await state(); return (s.isOpen && !s.lockVisible) ? s : null; });
if (!opened) fail('não abriu o relatório', await state().catch(()=>null));
console.log('desbloqueado', opened.updated);

const before = JSON.parse(readFileSync(join(ROOT, 'data.enc.json'), 'utf8'));
const D = JSON.parse(readFileSync(DATA, 'utf8'));
D.updated = 'teste sync';
writeFileSync(join(ROOT, 'data.json'), JSON.stringify(D));
const out = execSync('node encrypt.mjs "' + join(ROOT, 'data.json') + '" "' + join(ROOT, 'data.enc.json') + '"', {
  cwd: ROOT, env: process.env, encoding: 'utf8'
}).trim();
rmSync(join(ROOT, 'data.json'), { force: true });
console.log(out);
const after = JSON.parse(readFileSync(join(ROOT, 'data.enc.json'), 'utf8'));
if (after.salt !== before.salt || after.iter !== before.iter) fail('o salt ou as iterações mudaram sem --new-salt');
if (after.iv === before.iv) fail('o IV não foi renovado');
if (after.ct === before.ct) fail('o texto cifrado não mudou');
console.log('salt reutilizado, IV novo');

await send('Page.reload');
const again = await waitFor(async () => { const s = await state(); return (s.isOpen && !s.lockVisible && /teste sync/.test(s.updated)) ? s : null; }, 20000);
if (!again) fail('depois de recifrar, devia abrir direto com os dados novos', await state().catch(()=>null));
if (again.lockVisible) fail('o login voltou apesar do mesmo salt', again);
console.log('reload após update (mesmo salt) -> relatório direto com dados novos', again.updated);

// --new-salt deve invalidar a sessão
execSync('node encrypt.mjs --new-salt "' + DATA + '" "' + join(ROOT, 'data.enc.json') + '"', { cwd: ROOT, env: process.env, encoding: 'utf8' });
await send('Page.reload');
const needsLogin = await waitFor(async () => { const s = await state(); return (!s.booting && s.lockVisible && !s.isOpen) ? s : null; }, 20000);
if (!needsLogin) fail('com --new-salt o login devia voltar', await state().catch(()=>null));
console.log('--new-salt -> login volta');
console.log('ok: sessão sobrevive ao update com o mesmo salt');
cleanup(0);
