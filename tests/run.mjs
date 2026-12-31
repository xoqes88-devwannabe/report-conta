// Corre a bateria com dados sintéticos em /report-conta/.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, cpSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { makeSynthetic, TEST_PASSWORD } from './synthetic.mjs';

const APP = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const ROOT = '/tmp/report-conta-test-root';
const SITE = join(ROOT, 'report-conta');
const PORT = 8133;
const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

function run(cmd, args, opt = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: 'inherit', ...opt });
  if (r.status !== 0) process.exit(r.status || 1);
}
function runAsync(cmd, args, opt = {}) {
  return new Promise((resolve, reject) => {
    const ch = spawn(cmd, args, { stdio: 'inherit', ...opt });
    ch.on('exit', (code) => (code ? reject(new Error(cmd + ' saiu ' + code)) : resolve()));
    ch.on('error', reject);
  });
}

console.log('--- scripts ---');
run('node', [join(APP, 'tests/scripts.mjs')]);

rmSync(ROOT, { recursive: true, force: true });
mkdirSync(SITE, { recursive: true });
for (const f of ['app.js', 'boot.js', 'sw.js', 'style.css', 'index.html', 'manifest.json']) cpSync(join(APP, f), join(SITE, f));
mkdirSync(join(SITE, 'icons'), { recursive: true });
for (const f of ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png']) cpSync(join(APP, 'icons', f), join(SITE, 'icons', f));

const plain = '/tmp/report-conta-synthetic.json';
writeFileSync(plain, JSON.stringify(makeSynthetic({ months: 11, updated: 'fixture 11m' })), { mode: 0o600 });
run('node', [join(APP, 'encrypt.mjs'), '--change-password', plain, join(SITE, 'data.enc.json')], { env: { ...process.env, APP_PASSWORD: TEST_PASSWORD }, stdio: 'pipe' });

let failData = 0; // 0 ok, 404, 500
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let path = decodeURIComponent(url.pathname);
  if (path === '/report-conta') { res.writeHead(302, { location: '/report-conta/' }); res.end(); return; }
  if (!path.startsWith('/report-conta/')) { res.writeHead(404); res.end('fora'); return; }
  let file = path.slice('/report-conta/'.length) || 'index.html';
  if (file.endsWith('/')) file += 'index.html';
  file = normalize(file).replace(/^(\.\.(\/|\\|$))+/, '');
  if (file === 'data.enc.json' && failData) { res.writeHead(failData); res.end('erro'); return; }
  try {
    const buf = readFileSync(join(SITE, file));
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(buf);
  } catch (e) { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + PORT + '/report-conta/';
console.log('a servir', base);

console.log('--- regressões browser ---');
await runAsync('node', [join(APP, 'tests/regressions.mjs'), base, TEST_PASSWORD]);

// 404 HTTP não deve apagar a sessão: login, depois 404, reload, sessão mantém-se e há mensagem
console.log('--- 404 com sessão ---');
{
  const profile = '/tmp/gastos-404-' + Date.now();
  const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9345', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 2000));
  const targets = await (await fetch('http://127.0.0.1:9345/json')).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await send('Page.enable');
  await send('Page.navigate', { url: base });
  await sleep(1500);
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.value='';})()`);
  await send('Input.insertText', { text: TEST_PASSWORD });
  await ev(`document.getElementById('f').requestSubmit()`);
  for (let i = 0; i < 40 && !(await ev(`document.body.classList.contains('is-open')`)); i++) await sleep(200);
  if (!(await ev(`document.body.classList.contains('is-open')`))) { console.error('FALHOU: login antes do 404'); process.exit(1); }
  // desliga SW para o 404 chegar à página
  await ev(`navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister())))`);
  failData = 404;
  await send('Page.reload');
  await sleep(2000);
  const st = await ev(`({open:document.body.classList.contains('is-open'), err:(document.getElementById('err')||{}).textContent||'', lock:!document.getElementById('lock').hidden})`);
  const sess = await ev(`(async()=>{ try { return !!(await loadSessionKey()); } catch(e){ return false; } })()`);
  failData = 0;
  ws.close(); ch.kill();
  if (st.open || !st.lock || !/carregar os dados/.test(st.err) || !sess) {
    console.error('FALHOU: 404 devia manter sessão e mostrar erro', st, sess);
    process.exit(1);
  }
  console.log('ok: 404 mantém sessão e mostra mensagem');
}

// 13 meses / viragem de ano
console.log('--- 13 meses ---');
writeFileSync(plain, JSON.stringify(makeSynthetic({ months: 13, updated: 'fixture 13m' })), { mode: 0o600 });
run('node', [join(APP, 'encrypt.mjs'), plain, join(SITE, 'data.enc.json')], { env: { ...process.env, APP_PASSWORD: TEST_PASSWORD }, stdio: 'pipe' });
{
  const profile = '/tmp/gastos-13-' + Date.now();
  const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9346', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 2000));
  const targets = await (await fetch('http://127.0.0.1:9346/json')).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await send('Page.navigate', { url: base + '?m=13' });
  await sleep(1200);
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.value='';})()`);
  await send('Input.insertText', { text: TEST_PASSWORD });
  await ev(`document.getElementById('f').requestSubmit()`);
  for (let i = 0; i < 50 && !(await ev(`document.body.classList.contains('is-open')`)); i++) await sleep(200);
  const info = await ev(`({
    month: document.getElementById('month-sel').selectedOptions[0].textContent,
    options: [...document.querySelectorAll('#month-sel option')].map(o=>o.textContent),
    jan2026: getMonthBiggest(CUR_D, 0).map(b=>b[1]),
    jan2027: getMonthBiggest(CUR_D, 12).map(b=>b[1]),
    spark: document.querySelector('.spark') ? getComputedStyle(document.querySelector('.spark')).gridTemplateColumns.split(' ').length : 0
  })`);
  await ev(`document.querySelector('#tab-mensal .cat-item .cat-btn').click()`);
  await sleep(150);
  const spark2 = await ev(`(()=>{const s=document.querySelector('.spark'); return s? {cols:getComputedStyle(s).gridTemplateColumns.split(' ').filter(Boolean).length, bars:s.querySelectorAll('.spark-col').length}:null})()`);
  ws.close(); ch.kill();
  if (!info || info.month !== 'Janeiro 2027' || info.options[0] !== 'Janeiro 2026' || info.options[12] !== 'Janeiro 2027') {
    console.error('FALHOU: rótulos com 13 meses', info); process.exit(1);
  }
  if (!info.jan2026.includes('Loja 2026-1') || !info.jan2027.includes('Loja 2027-1') || info.jan2026.includes('Loja 2027-1')) {
    console.error('FALHOU: lookup de gastos por ano', info); process.exit(1);
  }
  if (!spark2 || spark2.cols !== 13 || spark2.bars !== 13) {
    console.error('FALHOU: sparkline com 13 colunas', spark2); process.exit(1);
  }
  console.log('ok: 13 meses, Janeiro 2027, lookups por ano, sparkline');
}

// menos de 4 meses + médias a zero
console.log('--- 3 meses e zeros ---');
writeFileSync(plain, JSON.stringify(makeSynthetic({ months: 3, zeroCoverflex: true, zeroContinente: true, zeroMerchant: true, zeroLanco: true })), { mode: 0o600 });
run('node', [join(APP, 'encrypt.mjs'), '--change-password', plain, join(SITE, 'data.enc.json')], { env: { ...process.env, APP_PASSWORD: TEST_PASSWORD }, stdio: 'pipe' });
{
  const profile = '/tmp/gastos-3-' + Date.now();
  const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9347', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 2000));
  const targets = await (await fetch('http://127.0.0.1:9347/json')).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await send('Page.navigate', { url: base + '?m=3' });
  await sleep(1200);
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.value='';})()`);
  await send('Input.insertText', { text: TEST_PASSWORD });
  await ev(`document.getElementById('f').requestSubmit()`);
  for (let i = 0; i < 50 && !(await ev(`document.body.classList.contains('is-open')`)); i++) await sleep(200);
  await ev(`document.querySelector('#bottom-nav button[data-tab="poupar"]').click()`);
  await sleep(200);
  const poupar = await ev(`document.getElementById('tab-poupar').innerText`);
  await ev(`document.querySelector('#bottom-nav button[data-tab="anual"]').click()`);
  await sleep(150);
  const anual = await ev(`document.getElementById('tab-anual').innerText`);
  await ev(`document.querySelector('#bottom-nav button[data-tab="contas"]').click()`);
  await sleep(150);
  await ev(`document.querySelector('#acct-toggle button[data-acct="coverflex"]').click()`);
  await sleep(150);
  const cf = await ev(`document.getElementById('tab-contas').innerText`);
  await ev(`document.querySelector('#acct-toggle button[data-acct="continente"]').click()`);
  await sleep(150);
  const ct = await ev(`document.getElementById('tab-contas').innerText`);
  ws.close(); ch.kill();
  const blob = [poupar, anual, cf, ct].join('\n');
  if (/undefined/.test(poupar) || /NaN/.test(blob) || /Média undefined/.test(poupar)) {
    console.error('FALHOU: textos com undefined/NaN', { poupar: poupar.slice(0, 400), anualHasNan: /NaN/.test(anual) });
    process.exit(1);
  }
  console.log('ok: 3 meses e divisões por zero sem NaN/undefined');
}

// SW: não apaga caches alheias; navegação fora do âmbito não grava index
console.log('--- service worker ---');
{
  const sw = readFileSync(join(APP, 'sw.js'), 'utf8');
  if (!/startsWith\(CACHE_PREFIX\)/.test(sw) || /keys\.filter\(\(k\) => k !== V\)/.test(sw)) {
    console.error('FALHOU: activate ainda pode apagar caches alheias'); process.exit(1);
  }
  if (!/e\.waitUntil\(net/.test(sw)) {
    console.error('FALHOU: refresh em fundo sem waitUntil'); process.exit(1);
  }
  if (!/fromNetOrCache/.test(sw) || !/res\.ok/.test(sw)) {
    console.error('FALHOU: SW sem fallback em HTTP de erro'); process.exit(1);
  }
  console.log('ok: SW limitado ao prefixo, waitUntil e fallback HTTP');
}

rmSync(plain, { force: true });
server.close();
console.log('todos os testes passaram');
