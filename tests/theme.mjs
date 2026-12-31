// Tema: o botão atual está no login e no cabeçalho ([data-theme-toggle]).
import { spawn } from 'node:child_process';
const base = process.argv[2] || 'http://127.0.0.1:8133/report-conta/';
const profile = '/tmp/theme-' + Date.now();
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9350', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
const targets = await (await fetch('http://127.0.0.1:9350/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
await send('Page.navigate', { url: base });
await new Promise((r) => setTimeout(r, 800));
const before = await ev(`document.documentElement.getAttribute('data-theme')`);
await ev(`document.querySelector('[data-theme-toggle]').click()`);
const after = await ev(`document.documentElement.getAttribute('data-theme')`);
ws.close(); ch.kill();
if (!before || !after || before === after) { console.error('FALHOU: toggle de tema', { before, after }); process.exit(1); }
console.log('ok: tema', before, '->', after);
