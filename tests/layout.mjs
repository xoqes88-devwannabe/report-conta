// Layout: 5 separadores, sem overflow horizontal. Precisa da app já servida e de sessão; coberto de forma leve aqui.
import { spawn } from 'node:child_process';
const base = process.argv[2];
const pw = process.env.APP_PASSWORD;
if (!base || !pw) { console.error('uso: APP_PASSWORD=… node tests/layout.mjs <baseUrl>'); process.exit(2); }
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9351', '--user-data-dir=/tmp/layout-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const targets = await (await fetch('http://127.0.0.1:9351/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result.result.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: base }); await sleep(1200);
await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.value='';})()`);
await send('Input.insertText', { text: pw });
await ev(`document.getElementById('f').requestSubmit()`);
for (let k = 0; k < 40; k++) { await sleep(250); if (await ev(`document.body.classList.contains('is-open')`)) break; }
for (const t of ['mensal', 'anual', 'fixos', 'contas', 'poupar']) {
  await ev(`setTab(${JSON.stringify(t)})`); await sleep(200);
  const over = await ev(`document.documentElement.scrollWidth > innerWidth + 1`);
  if (over) { console.error('FALHOU overflow', t); process.exit(1); }
}
console.log('layout ok');
ws.close(); ch.kill();
