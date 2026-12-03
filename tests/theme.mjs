import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const base = process.argv[2] || 'http://localhost:8123/';
const pw = process.env.APP_PASSWORD;
if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
mkdirSync('/tmp/theme-shots', { recursive: true });
const profile = '/tmp/theme-chrome-' + Date.now();
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9334', '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const targets = await (await fetch('http://127.0.0.1:9334/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

async function setScheme(scheme) {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync('/tmp/theme-shots/' + name + '.png', Buffer.from(r.result.data, 'base64'));
}
async function info() {
  return ev(`JSON.stringify({
    theme: document.documentElement.getAttribute('data-theme'),
    meta: document.querySelector('meta[name="theme-color"]').content,
    stored: (function(){ try { return localStorage.getItem('theme'); } catch(e){ return 'err'; } })(),
    bg: getComputedStyle(document.body).backgroundColor,
    ink: getComputedStyle(document.body).color,
    lockBg: getComputedStyle(document.querySelector('.lock')||document.body).backgroundColor,
    headerBg: (document.querySelector('header.top')&&getComputedStyle(document.querySelector('header.top')).backgroundColor)||null,
    svgFills: [...document.querySelectorAll('svg text')].slice(0,3).map(t=>getComputedStyle(t).fill),
    barFill: (document.querySelector('svg rect')&&getComputedStyle(document.querySelector('svg rect')).fill)||null,
    yes: (document.querySelector('.yes')&&getComputedStyle(document.querySelector('.yes')).color)||null,
    no: (document.querySelector('.no')&&getComputedStyle(document.querySelector('.no')).color)||null,
    toggle: document.querySelector('[data-theme-toggle]') && document.querySelector('[data-theme-toggle]').getAttribute('aria-label'),
    open: !document.getElementById('app').hidden
  })`);
}
async function unlock() {
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
  await send('Input.insertText', { text: pw });
  await ev(`document.getElementById('f').requestSubmit()`);
  for (let k = 0; k < 40; k++) {
    await sleep(400);
    const s = await ev(`(!document.getElementById('app').hidden)?'open':(document.getElementById('err').hidden?'wait':'err')`);
    if (s === 'open') return 'open';
    if (s === 'err') return await ev(`document.getElementById('err').textContent`);
  }
  return 'timeout';
}

// 1) sistema escuro, sem escolha guardada
await setScheme('dark');
await send('Page.navigate', { url: base });
await sleep(1200);
console.log('boot sistema=dark, sem storage ->', await info());
await shot('lock-dark');

// 2) abrir e ver gráficos escuros
console.log('unlock dark ->', await unlock());
console.log('aberto dark ->', await info());
await ev(`document.getElementById('resumo').scrollIntoView()`); await sleep(300); await shot('resumo-dark');
await ev(`document.getElementById('meses').scrollIntoView()`); await sleep(300); await shot('meses-dark');
await ev(`document.getElementById('poupanca').scrollIntoView()`); await sleep(300); await shot('poupanca-dark');
await ev(`document.getElementById('quando').scrollIntoView()`); await sleep(300); await shot('quando-dark');

// 3) toggle para claro, deve persistir
await ev(`document.querySelector('header [data-theme-toggle]').click()`);
await sleep(200);
console.log('após toggle para claro ->', await info());
await ev(`document.getElementById('meses').scrollIntoView()`); await sleep(300); await shot('meses-light');
await ev(`document.getElementById('poupanca').scrollIntoView()`); await sleep(300); await shot('poupanca-light');
await ev(`document.getElementById('resumo').scrollIntoView()`); await sleep(300); await shot('resumo-light');

// 4) reload com sistema ainda escuro: deve ficar claro (localStorage)
await send('Page.reload'); await sleep(2000);
console.log('reload (sistema dark, storage light), lock ->', await info());
await shot('lock-light-persisted');
console.log('unlock after persist ->', await unlock());
console.log('aberto persistido claro ->', await info());

// 5) toggle de volta a escuro
await ev(`document.querySelector('header [data-theme-toggle]').click()`);
await sleep(200);
console.log('toggle outra vez para escuro ->', await info());

// 6) arranque com sistema claro e storage limpo
await ev(`localStorage.removeItem('theme')`);
await setScheme('light');
await send('Page.reload'); await sleep(1500);
console.log('boot sistema=light, sem storage ->', await info());
await shot('lock-light-system');

ws.close(); ch.kill();
