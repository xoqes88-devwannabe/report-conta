// Teste: o menu do topo e os dots acompanham o swipe horizontal (viewport iPhone).
// Uso: APP_PASSWORD=… node tests/nav-sync.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const pw = process.env.APP_PASSWORD;
if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
const APP = '/workspace/gastos-app';
const shots = '/workspace/gastos-app-screens';
mkdirSync(shots, { recursive: true });
const PORT = 8126;
const DBG = 9338;
const MIME = { '.html':'text/html;charset=utf-8', '.js':'text/javascript;charset=utf-8', '.css':'text/css;charset=utf-8', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };

const given = process.argv[2];
let server;
if (!given) {
  server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    let file = path === '/' ? 'index.html' : path.replace(/^\//, '');
    file = normalize(file).replace(/^(\.\.(\/|\\|$))+/, '');
    try {
      const buf = readFileSync(join(APP, file));
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(buf);
    } catch (e) { res.writeHead(404); res.end('not found'); }
  });
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
}
const base = given || ('http://127.0.0.1:' + PORT + '/');

const profile = '/tmp/gastos-nav-sync-' + Date.now();
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=' + DBG, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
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

function fail(msg, s) {
  console.error('FALHOU:', msg, s ? JSON.stringify(s) : '');
  cleanup(1);
}
function cleanup(code) {
  try { ws.close(); } catch {}
  try { ch.kill(); } catch {}
  try { if (server) server.close(); } catch {}
  process.exit(code);
}
async function waitFor(fn, ms = 25000) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < ms) { try { last = await fn(); if (last) return last; } catch {} await sleep(200); }
  return last;
}
async function navState() {
  return ev(`(()=>{
    const deck=document.getElementById('deck'), nav=document.getElementById('nav');
    const on=document.querySelector('#nav a.on');
    const dot=document.querySelector('#dots .dot.on');
    const lock=document.getElementById('lock'), cs=lock&&getComputedStyle(lock);
    const ar=on&&on.getBoundingClientRect(), nr=nav&&nav.getBoundingClientRect();
    const visible = !!(ar && nr && ar.left >= nr.left - 2 && ar.right <= nr.right + 2);
    return {
      booting: document.documentElement.classList.contains('booting'),
      isOpen: document.body.classList.contains('is-open'),
      lockVisible: !!(lock && !lock.hidden && cs && cs.display!=='none' && lock.getBoundingClientRect().height>50),
      navOn: on?on.getAttribute('href'):null,
      navText: on?on.textContent:null,
      dotOn: dot?dot.getAttribute('data-sec'):null,
      deckLeft: deck?Math.round(deck.scrollLeft):null,
      deckW: deck?Math.round(deck.clientWidth):null,
      navLeft: nav?Math.round(nav.scrollLeft):null,
      navMax: nav?Math.round(Math.max(0, nav.scrollWidth - nav.clientWidth)):null,
      activeVisible: visible,
      ver: (document.querySelector('header.top .ver')||{}).textContent||''
    };
  })()`);
}
async function setDeck(left, { snap = true } = {}) {
  await ev(`(()=>{
    const d=document.getElementById('deck');
    if (${snap ? 'false' : 'true'}) { d.style.scrollSnapType='none'; d.style.scrollBehavior='auto'; }
    else { d.style.scrollSnapType=''; d.style.scrollBehavior=''; }
    d.scrollTo({left:${left}, behavior:'instant'});
  })()`);
  await ev(`new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
  await sleep(50);
}

await send('Page.navigate', { url: base });
const locked = await waitFor(async () => { const s = await navState(); return (!s.booting && s.lockVisible && !s.isOpen) ? s : null; });
if (!locked) fail('não apareceu o login', await navState().catch(()=>null));
await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
await send('Input.insertText', { text: pw });
await ev(`document.getElementById('f').requestSubmit()`);
const opened = await waitFor(async () => { const s = await navState(); return (s.isOpen && !s.lockVisible && s.navOn === '#resumo') ? s : null; });
if (!opened) fail('não abriu no Resumo', await navState().catch(()=>null));
const w = opened.deckW;
if (!w) fail('sem largura do deck', opened);
const nav0 = opened.navLeft;
console.log('aberto no resumo', JSON.stringify(opened));

// A meio do swipe (60%) a tab seguinte já deve estar ativa.
await setDeck(w * 0.6, { snap: false });
const mid = await navState();
if (mid.navOn !== '#meses' || mid.dotOn !== 'meses') fail('a meio do swipe a tab/dot não passaram a Mês a mês', mid);
console.log('a 60% do swipe -> Mês a mês', JSON.stringify({ navOn: mid.navOn, dotOn: mid.dotOn, deckLeft: mid.deckLeft }));

await setDeck(w, { snap: true });
const s2 = await navState();
if (s2.navOn !== '#meses' || s2.dotOn !== 'meses') fail('no fim do swipe não ficou em Mês a mês', s2);
console.log('secção 2 alinhada', JSON.stringify({ navOn: s2.navOn, navLeft: s2.navLeft }));

// Secção mais à direita: a pill activa muda e o nav desliza para a mostrar.
const pIdx = await ev(`[...document.querySelectorAll('#deck > section')].findIndex((s) => s.id === 'poupanca')`);
await setDeck(w * pIdx, { snap: true }); // Poupança: índice calculado (as secções mudam com os dados)
const late = await waitFor(async () => {
  const s = await navState();
  return (s.navOn === '#poupanca' && s.dotOn === 'poupanca') ? s : null;
}, 4000);
if (!late) fail('ao ir para Poupança a tab/dot não acompanharam', await navState());
if (!(late.navLeft > nav0)) fail('o nav não deslizou para a direita', late);
if (!late.activeVisible) fail('a tab ativa não ficou visível no nav', late);
console.log('Poupança: nav deslizou e a pill está visível', JSON.stringify({ navOn: late.navOn, navLeft: late.navLeft, navMax: late.navMax, activeVisible: late.activeVisible }));

const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 390, height: 280, scale: 2 } });
writeFileSync(shots + '/nav-sync.png', Buffer.from(shot.result.data, 'base64'));
console.log('screenshot', shots + '/nav-sync.png');

// Toque no nav: volta ao início sem ficar preso (sem loop).
await ev(`document.querySelector('#nav a[href="#resumo"]').click()`);
const back = await waitFor(async () => {
  const s = await navState();
  return (s.navOn === '#resumo' && s.dotOn === 'resumo' && s.deckLeft < 20) ? s : null;
}, 4000);
if (!back) fail('o toque em Resumo no nav não voltou à primeira secção', await navState());
console.log('toque no nav -> Resumo', JSON.stringify({ navOn: back.navOn, deckLeft: back.deckLeft, navLeft: back.navLeft }));

cleanup(0);
