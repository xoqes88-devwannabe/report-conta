import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const base = process.argv[2] || 'http://localhost:8123/';
const pw = process.env.APP_PASSWORD;
if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
mkdirSync('/tmp/chart-shots', { recursive: true });
const profile = '/tmp/chart-chrome-' + Date.now();
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9335', '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const targets = await (await fetch('http://127.0.0.1:9335/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function goSection(id) {
  await ev(`document.getElementById(${JSON.stringify(id)}).scrollIntoView({behavior:'instant',inline:'start',block:'nearest'})`);
  await sleep(300);
}

await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

async function setTheme(t) {
  await ev(`applyTheme(${JSON.stringify(t)}, true)`);
  await sleep(150);
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync('/tmp/chart-shots/' + name + '.png', Buffer.from(r.result.data, 'base64'));
}
async function unlock() {
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
  await send('Input.insertText', { text: pw });
  await ev(`document.getElementById('f').requestSubmit()`);
  for (let k = 0; k < 40; k++) {
    await sleep(400);
    const s = await ev(`(!document.getElementById('app').hidden)?'open':(document.getElementById('err').hidden?'wait':'err')`);
    if (s === 'open') return 'open';
    if (s === 'err') return 'err';
  }
  return 'timeout';
}
async function tipInfo() {
  return ev(`(()=>{const t=document.getElementById('chart-tip'); return JSON.stringify({
    hidden: !t || t.hidden,
    text: t && !t.hidden ? t.innerText.replace(/\\u00a0/g,' ') : '',
    on: document.querySelectorAll('.c-on').length,
    theme: document.documentElement.getAttribute('data-theme')
  });})()`);
}
async function tapHit(sel) {
  // pointer/touch + click, to mimic iOS
  const box = await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; el.scrollIntoView({block:'center'}); const r=el.getBoundingClientRect(); return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2,ok:true});})()`);
  if (!box) return 'missing';
  const { x, y } = JSON.parse(box);
  await sleep(250);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(80);
  // also click at same point in case touch doesn't synthesize click in this chrome
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(200);
  return await tipInfo();
}

await ev(`localStorage.setItem('theme','light')`);
await send('Page.navigate', { url: base });
await sleep(1200);
console.log('unlock ->', await unlock());
console.log('hits', await ev(`JSON.stringify({meses:[...document.querySelectorAll('#meses .c-hit')].length, wd:[...document.querySelectorAll('#quando .c-hit')].length, poup:[...document.querySelectorAll('#poupanca .c-hit')].length, svgs:[...document.querySelectorAll('svg.chart')].length})`));

await goSection('meses');
// Mês a mês: junho (índice 5) — gasto + crédito
console.log('jun light', await tapHit('#meses .c-hit[data-g="meses-5"]'));
await shot('meses-jun-light');

// fechar ao tocar fora
await ev(`document.querySelector('#meses h2').click()`);
await sleep(150);
console.log('fora fecha', await tipInfo());

// dia da semana: sábado (índice 5)
await goSection('quando');
console.log('sab light', await tapHit('#quando .c-hit[data-g="wd-5"]'));
await shot('quando-sab-light');

// poupança junho (índice 5) — retirou
await goSection('poupanca');
console.log('poup jun light', await tapHit('#poupanca .c-hit[data-g="poup-5"]'));
await shot('poupanca-jun-light');

// tema escuro, mesmos toques
await ev(`document.querySelector('#meses h2').click()`);
await setTheme('dark');
await goSection('meses');
console.log('jun dark', await tapHit('#meses .c-hit[data-g="meses-5"]'));
await shot('meses-jun-dark');
await goSection('quando');
console.log('sab dark', await tapHit('#quando .c-hit[data-g="wd-5"]'));
await shot('quando-sab-dark');
await goSection('poupanca');
console.log('poup jun dark', await tapHit('#poupanca .c-hit[data-g="poup-5"]'));
await shot('poupanca-jun-dark');
// jan poupança (reforçou), barra pequena
console.log('poup jan dark', await tapHit('#poupanca .c-hit[data-g="poup-0"]'));
await shot('poupanca-jan-dark');

// Coverflex: entrou/saiu (novembro, índice 10) e cruzamento (julho, índice 6), claro e escuro
await setTheme('light');
await goSection('coverflex');
console.log('cf nov light', await tapHit('#coverflex .c-hit[data-g="cfm-10"]'));
await shot('coverflex-nov-light');
console.log('cf cruz jul light', await tapHit('#coverflex .c-hit[data-g="cfx-6"]'));
await setTheme('dark');
console.log('cf nov dark', await tapHit('#coverflex .c-hit[data-g="cfm-10"]'));
await shot('coverflex-nov-dark');
await goSection('continente');
console.log('cont nov dark (3 etiquetas)', await tapHit('#continente .c-hit[data-g="cnt-10"]'));
await goSection('meses');
console.log('meses nov dark (3 etiquetas)', await tapHit('#meses .c-hit[data-g="meses-10"]'));
await setTheme('light');
await goSection('viaverde');
console.log('vv out light', await tapHit('#viaverde .c-hit[data-g="vvm-9"]'));
await shot('viaverde-out-light');
await setTheme('dark');
console.log('vv out dark', await tapHit('#viaverde .c-hit[data-g="vvm-9"]'));
await shot('viaverde-out-dark');
console.log('hits vv', await ev(`document.querySelectorAll('#viaverde .c-hit').length`));
await goSection('subscricoes');
console.log('subs mar dark', await tapHit('#subscricoes .c-hit[data-g="sbm-2"]'));
await shot('subscricoes-dark');
for (const k of [0, 1, 2]) { await ev(`document.querySelectorAll('#subscricoes h3')[${k}].scrollIntoView({behavior:'instant',block:'start'})`); await sleep(250); await shot('subscricoes-h3-' + k); }
await goSection('nos');
console.log('nos out dark', await tapHit('#nos .c-hit[data-g="nosm-9"]'));
await shot('nos-dark');
console.log('hits subs/nos', await ev(`document.querySelectorAll('#subscricoes .c-hit').length + '/' + document.querySelectorAll('#nos .c-hit').length`));
console.log('hits cf', await ev(`document.querySelectorAll('#coverflex .c-hit').length`));

ws.close(); ch.kill();
