// Teste: layout responsivo em vários tamanhos (retrato, paisagem, tablet, desktop). Capturas em /workspace/gastos-app-screens/layout/.
// Uso: APP_PASSWORD=… node tests/layout.mjs <baseUrl>
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const base = process.argv[2] || 'http://localhost:8123/';
const pw = process.env.APP_PASSWORD; if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
const out = '/workspace/gastos-app-screens/layout'; mkdirSync(out, { recursive: true });
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9336', '--user-data-dir=/tmp/layout-' + Date.now(), '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const targets = await (await fetch('http://127.0.0.1:9336/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result.result.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (m, x) => { console.error('FALHOU: ' + m, x ? JSON.stringify(x) : ''); ch.kill(); process.exit(1); };
const SIZES = [[375, 812], [812, 375], [768, 1024], [1024, 640], [1280, 800], [1920, 1080]];
const SECS = ['resumo', 'meses', 'categorias', 'coverflex', 'viaverde', 'subscricoes', 'nos', 'poupar'];
await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
await ev(`localStorage.setItem('theme','dark')`);
await send('Page.navigate', { url: base }); await sleep(1500);
await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
await send('Input.insertText', { text: pw });
await ev(`document.getElementById('f').requestSubmit()`);
for (let k = 0; k < 40; k++) { await sleep(400); if (await ev(`!document.getElementById('app').hidden`)) break; }
await sleep(800);
const go = (s) => ev(`document.getElementById(${JSON.stringify(s)}).scrollIntoView({behavior:'instant',inline:'start',block:'nearest'})`);
const measure = (s) => ev(`(()=>{
  const W=innerWidth, sec=document.getElementById(${JSON.stringify(s)}), deck=document.getElementById('deck'), hd=document.querySelector('header.top');
  const kids=[...sec.children].filter(e=>e.offsetHeight>0);
  const cs=getComputedStyle(sec), pl=parseFloat(cs.paddingLeft), pr=parseFloat(cs.paddingRight);
  const left=Math.min(...kids.map(e=>e.getBoundingClientRect().left)), right=Math.max(...kids.map(e=>e.getBoundingClientRect().right));
  const nav=document.getElementById('nav');
  return {W, docOverflowX: document.documentElement.scrollWidth>W+1, secOverflowX: sec.scrollWidth>sec.clientWidth+1,
    contentL: Math.round(left), contentR: Math.round(right), contentW: Math.round(right-left), gapL: Math.round(left), gapR: Math.round(W-right),
    secLeft: Math.round(sec.getBoundingClientRect().left), secW: Math.round(sec.getBoundingClientRect().width), headerW: Math.round(hd.getBoundingClientRect().width),
    navFits: nav.scrollWidth<=nav.clientWidth+1, navOn: (document.querySelector('#nav a.on')||{}).textContent,
    tiles: [...sec.querySelectorAll('.m')].map(m=>{const r=m.getBoundingClientRect();return {w:Math.round(r.width),over:[...m.children].some(c=>c.scrollWidth>c.clientWidth+1||c.getBoundingClientRect().right>r.right+1),fs:parseFloat(getComputedStyle(m.querySelector('b')).fontSize)}}),
    cols: new Set([...sec.querySelectorAll('.m')].map(m=>Math.round(m.getBoundingClientRect().left))).size,
    cards: [...sec.children].filter(e=>e.classList.contains('card')).length, halves: [...sec.children].filter(e=>e.classList.contains('card')&&!e.classList.contains('full')&&e.getBoundingClientRect().width<W*0.7).length,
    clipped: [...sec.querySelectorAll('.card')].filter(c=>c.scrollHeight>c.clientHeight+2||c.getBoundingClientRect().height<40).length,
    svgOver: [...sec.querySelectorAll('svg.chart')].some(s=>s.getBoundingClientRect().height>340),
    tooWide: kids.filter(e=>e.getBoundingClientRect().right>W+1||e.getBoundingClientRect().left<-1).map(e=>e.className||e.tagName).slice(0,3)};
})()`);
for (const [w, h] of SIZES) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 800 || h < 500 });
  await sleep(500);
  for (const s of SECS) {
    await go(s); await sleep(700);
    const m = await measure(s);
    console.log(`${w}x${h} ${s} gaps ${m.gapL}/${m.gapR} contentW ${m.contentW} tiles ${m.tiles.length} (cols ${m.cols}, fonte ${m.tiles.map((x) => x.fs).join('/')}) cards ${m.cards} (meias ${m.halves})`);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${out}/${w}x${h}-${s}.png`, Buffer.from(r.result.data, 'base64'));
    if (m.docOverflowX || m.secOverflowX) fail('overflow horizontal', { w, h, s, m });
    if (m.tooWide.length) fail('conteúdo fora do ecrã', { w, h, s, m });
    if (m.secLeft !== 0 || m.secW !== w) fail('a secção não ocupa a largura toda', { w, h, s, m });
    if (m.tiles.some((x) => x.over)) fail('um cartão de números tem texto cortado', { w, h, s, m });
    if (m.clipped) fail('cartão colapsado ou cortado em altura', { w, h, s, m });
    if (m.svgOver) fail('gráfico demasiado alto', { w, h, s, m });
    if (w >= 700 && m.contentW < Math.min(w - 2 * 28, 1360) * 0.9) fail('conteúdo estreito demais para a largura', { w, h, s, m });
  }
}
// rotação: ficar na secção atual (re-snap)
await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }); await sleep(400);
await go('subscricoes'); await sleep(500);
await send('Emulation.setDeviceMetricsOverride', { width: 812, height: 375, deviceScaleFactor: 1, mobile: true }); await sleep(900);
const rot = await ev(`(()=>{const d=document.getElementById('deck');const i=[...d.children].findIndex(s=>s.id==='subscricoes');return {left:Math.round(d.scrollLeft),want:Math.round(i*d.clientWidth),on:(document.querySelector('#nav a.on')||{}).textContent}})()`);
console.log('rotação', JSON.stringify(rot));
if (Math.abs(rot.left - rot.want) > 2 || rot.on !== 'Subscrições') fail('depois de rodar o ecrã a secção atual perdeu-se', rot);
console.log('layout ok em', SIZES.map((s) => s.join('x')).join(', '));
ws.close(); ch.kill(); process.exit(0);
