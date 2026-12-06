// Teste: decifra com a palavra-passe certa, falha com errada, screenshot. Uso: APP_PASSWORD=... node tests/e2e.mjs <baseUrl>
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const base = process.argv[2] || 'http://localhost:8123/';
const pw = process.env.APP_PASSWORD; if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9333', '--user-data-dir=/tmp/gastos-chrome', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: base }); await sleep(2000);
async function attempt(p) {
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
  await send('Input.insertText', { text: p });
  await ev(`document.getElementById('f').requestSubmit()`);
  for (let k = 0; k < 40; k++) { await sleep(500); const s = await ev(`(!document.getElementById('app').hidden)?'open':(document.getElementById('err').hidden?'wait':document.getElementById('err').textContent)`); if (s !== 'wait') return s; }
  return 'timeout';
}
const bad = await attempt(pw + 'x');
console.log('palavra-passe errada ->', bad);
await send('Page.reload'); await sleep(2000);
const good = await attempt(pw);
console.log('palavra-passe certa ->', good);
const info = await ev(`JSON.stringify({svgs:document.querySelectorAll('svg').length,rects:document.querySelectorAll('svg rect').length,tables:document.querySelectorAll('table').length,secs:document.querySelectorAll('section').length,hasPw:document.body.innerText.includes(${JSON.stringify(pw)}),sw:!!navigator.serviceWorker.controller||'reg',h:document.body.scrollHeight})`);
console.log('dom', info);
// screenshots de secções
const shots = { resumo: 'resumo', meses: 'meses', poupanca: 'poupanca', quando: 'quando', continente: 'continente', coverflex: 'coverflex', poupar: 'poupar' };
for (const [s] of Object.entries(shots)) {
  await ev(`document.getElementById('${s}').scrollIntoView()`); await sleep(400);
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`/tmp/gastos-${s}.png`, Buffer.from(r.result.data, 'base64'));
  if (s === 'poupar') { await ev(`window.scrollBy(0, 700)`); await sleep(300); const r2 = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync('/tmp/gastos-poupar2.png', Buffer.from(r2.result.data, 'base64')); await ev(`window.scrollBy(0, 700)`); await sleep(300); const r3 = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync('/tmp/gastos-poupar3.png', Buffer.from(r3.result.data, 'base64')); }
  if (s === 'coverflex') { for (const k of [2, 3, 4]) { await ev(`window.scrollBy(0, 820)`); await sleep(300); const rr = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`/tmp/gastos-coverflex${k}.png`, Buffer.from(rr.result.data, 'base64')); } }
  if (s === 'continente') { await ev(`window.scrollBy(0, 820)`); await sleep(300); const r2 = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync('/tmp/gastos-continente2.png', Buffer.from(r2.result.data, 'base64')); await ev(`window.scrollBy(0, 820)`); await sleep(300); const r3 = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync('/tmp/gastos-continente3.png', Buffer.from(r3.result.data, 'base64')); }
}
await send('Network.enable'); await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await send('Page.reload'); await sleep(2500);
console.log('offline, palavra-passe certa ->', await attempt(pw), '| título:', await ev('document.title'));
ws.close(); ch.kill();
