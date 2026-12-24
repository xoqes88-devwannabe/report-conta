// Teste: layout responsivo v10.2.0 em vários tamanhos + capturas em /workspace/gastos-app-screens/v10/.
// Uso: APP_PASSWORD=… node tests/layout.mjs <baseUrl>
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const base = process.argv[2] || 'http://localhost:8123/';
const pw = process.env.APP_PASSWORD; if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
const out = '/workspace/gastos-app-screens/v10.2'; mkdirSync(out, { recursive: true });
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9336', '--user-data-dir=/tmp/layout-' + Date.now(), '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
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
const TABS = ['mensal', 'anual', 'fixos', 'contas', 'poupar'];

await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: base }); await sleep(1500);
await ev(`localStorage.setItem('theme','light');applyTheme('light',true)`);
await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
await send('Input.insertText', { text: pw });
await ev(`document.getElementById('f').requestSubmit()`);
for (let k = 0; k < 40; k++) { await sleep(350); if (await ev(`!document.getElementById('app').hidden`)) break; }
await sleep(600);

const go = (t) => ev(`setTab(${JSON.stringify(t)})`);
const measure = (t) => ev(`(()=>{
  const W=innerWidth, wide=W>=960, main=document.getElementById('main'), sec=document.getElementById('tab-'+${JSON.stringify(t)});
  const topNav=document.getElementById('top-nav'), botNav=document.getElementById('bottom-nav');
  const kids=[...sec.children].filter(e=>e.offsetHeight>0);
  const left=Math.min(...kids.map(e=>e.getBoundingClientRect().left)), right=Math.max(...kids.map(e=>e.getBoundingClientRect().right));
  return {
    W, wide,
    docOverflowX: document.documentElement.scrollWidth > W + 1,
    mainOverflowX: main.scrollWidth > main.clientWidth + 1,
    contentW: Math.round(right - left),
    topNavVis: getComputedStyle(topNav).display !== 'none',
    botNavVis: getComputedStyle(botNav).display !== 'none',
    tilesOver: [...sec.querySelectorAll('.m')].filter(m=>{const r=m.getBoundingClientRect();return [...m.children].some(c=>c.scrollWidth>c.clientWidth+1||c.getBoundingClientRect().right>r.right+1)}).length,
    clipped: [...sec.querySelectorAll('.card')].filter(c=>c.scrollHeight>c.clientHeight+2||c.getBoundingClientRect().height<36).length,
    svgOver: [...sec.querySelectorAll('svg.chart')].some(s=>s.getBoundingClientRect().height>340),
    tooWide: kids.filter(e=>e.getBoundingClientRect().right>W+1||e.getBoundingClientRect().left<-1).map(e=>e.className||e.tagName).slice(0,3)
  };
})()`);

for (const [w, h] of SIZES) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w === 375 ? 2 : 1, mobile: w < 800 || h < 500 });
  await sleep(350);
  for (const t of TABS) {
    await go(t); await sleep(350);
    const m = await measure(t);
    console.log(`${w}x${h} ${t} contentW=${m.contentW} topNav=${m.topNavVis} botNav=${m.botNavVis} overX=${m.docOverflowX||m.mainOverflowX} clipped=${m.clipped}`);
    if (m.docOverflowX || m.mainOverflowX) fail('overflow horizontal', { w, h, t, m });
    if (m.tooWide.length) fail('conteúdo fora do ecrã', { w, h, t, m });
    if (m.tilesOver) fail('tile KPI com texto cortado', { w, h, t, m });
    if (m.clipped) fail('cartão colapsado ou cortado', { w, h, t, m });
    if (m.svgOver) fail('gráfico demasiado alto', { w, h, t, m });
    if (m.wide && (!m.topNavVis || m.botNavVis)) fail('desktop devia mostrar top-nav e esconder bottom-nav', { w, h, t, m });
    if (!m.wide && (m.topNavVis || !m.botNavVis)) fail('mobile devia mostrar bottom-nav e esconder top-nav', { w, h, t, m });
    if (w >= 700 && m.contentW < Math.min(w - 2 * 28, 1360) * 0.88) fail('conteúdo estreito demais', { w, h, t, m });

    // Capturas principais para revisão visual
    if (w === 375 && h === 812) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(`${out}/mobile-${t}.png`, Buffer.from(r.result.data, 'base64'));
    }
    if (w === 1280 && h === 800 && (t === 'mensal' || t === 'anual' || t === 'poupar')) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(`${out}/desktop-${t}.png`, Buffer.from(r.result.data, 'base64'));
    }
  }
}

// Captura extra em tema escuro (desktop Mensal) para confirmar contraste
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await ev(`applyTheme('dark', true)`); await go('mensal'); await sleep(350);
const rDark = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(`${out}/desktop-mensal-dark.png`, Buffer.from(rDark.result.data, 'base64'));

// Rotação mantém separador ativo
await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }); await sleep(300);
await go('fixos'); await sleep(300);
await send('Emulation.setDeviceMetricsOverride', { width: 812, height: 375, deviceScaleFactor: 1, mobile: true }); await sleep(500);
const rot = await ev(`({tab:document.querySelector('.tab-panel:not([hidden])').dataset.tab, nav:document.querySelector('#bottom-nav button.on').dataset.tab})`);
if (rot.tab !== 'fixos' || rot.nav !== 'fixos') fail('rotação perdeu o separador ativo', rot);
console.log('layout ok em', SIZES.map((s) => s.join('x')).join(', '));
ws.close(); ch.kill(); process.exit(0);
