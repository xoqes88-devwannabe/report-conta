// Regressões da auditoria, com dados sintéticos servidos em /report-conta/.
// Uso: node tests/regressions.mjs <baseUrl> <password>
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const base = process.argv[2];
const pw = process.argv[3];
if (!base || !pw) { console.error('uso: node tests/regressions.mjs <baseUrl> <password>'); process.exit(2); }

const profile = '/tmp/gastos-reg-' + Date.now();
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9344', '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2200));
const targets = await (await fetch('http://127.0.0.1:9344/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const d = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (d.result && d.result.exceptionDetails) throw new Error(JSON.stringify(d.result.exceptionDetails));
  return d.result.result ? d.result.result.value : undefined;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
function ok(cond, msg, extra) { if (!cond) { fails.push(msg + (extra ? ' ' + JSON.stringify(extra) : '')); console.error('FALHOU:', msg, extra || ''); } else console.log('ok:', msg); }

async function waitFor(fn, ms = 20000) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = String(e); } await sleep(150); }
  return last;
}
async function state() {
  return ev(`(()=>{
    const lock=document.getElementById('lock'), app=document.getElementById('app');
    const cs=lock&&getComputedStyle(lock);
    const err=document.getElementById('err');
    const sel=document.getElementById('month-sel');
    return {
      href: location.href,
      booting:document.documentElement.classList.contains('booting'),
      isOpen: !!(document.body && document.body.classList.contains('is-open')),
      lockVisible:!!(lock && !lock.hidden && cs && cs.display!=='none' && lock.getBoundingClientRect().height>50),
      err:(err && !err.hidden) ? err.textContent : '',
      month: sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '',
      options:[...document.querySelectorAll('#month-sel option')].map(o=>o.textContent),
      sparkCols: document.querySelectorAll('.spark-col').length,
      body: document.body ? document.body.innerText : '',
      csp: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'),
      tip: (document.getElementById('chart-tip')||{}).innerHTML || '',
      charts: (typeof chartReg !== 'undefined') ? chartReg.size : -1,
      cur: (typeof CUR_D !== 'undefined') ? !!CUR_D : null
    };
  })()`);
}
const waitLock = () => waitFor(async () => { const s = await state(); return (!s.booting && s.lockVisible && !s.isOpen) ? s : null; });
const waitOpen = () => waitFor(async () => { const s = await state(); return (s.isOpen && !s.lockVisible) ? s : null; }, 25000);
async function typePw(p) {
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
  await send('Input.insertText', { text: p });
  await ev(`document.getElementById('f').requestSubmit()`);
}

await send('Page.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: base });
await sleep(800);
ok(!!await waitLock(), 'ecrã de login no subcaminho /report-conta/', await state().catch((e) => String(e)));
ok((await state()).csp, 'CSP presente no HTML');

await typePw(pw + 'x');
const bad = await waitFor(async () => { const s = await state(); return s.err ? s : null; }, 15000);
ok(bad && /errada/i.test(bad.err), 'password errada rejeitada');

await send('Page.reload');
await waitLock();
await typePw(pw);
const opened = await waitOpen();
ok(!!opened, 'login com dados sintéticos');
ok(opened && /Novembro 2026|Dezembro 2026|Janeiro 2027/.test(opened.month + opened.options.join(' ')), 'mês por defeito tem nome e ano', opened && opened.month);

// 11 meses sintéticos (jan–nov 2026) no fixture principal
ok(opened && opened.options.every((t) => /20\d{2}/.test(t) && !/undefined/.test(t)), 'selector de mês sem undefined', opened && opened.options);
ok(opened && !/NaN/.test(opened.body), 'sem NaN no relatório');

await ev(`document.querySelector('#bottom-nav button[data-tab="contas"]').click()`);
await sleep(200);
const contas = await ev(`document.getElementById('tab-contas').innerText`);
ok(/Total = Revolut \+ Coverflex \+ Outro \+ Via Verde \+ NOS \+ Subs ActivoBank/.test(contas), 'cabeçalho da tabela de contas');
const tableTotals = await ev(`(()=>{
  const rows=[...document.querySelectorAll('#tab-contas table tbody tr')];
  return rows.map(r=>r.children[1] && r.children[1].textContent);
})()`);
const spendEx = await ev(`CUR_D.spendEx.map(v=>eur(v))`);
ok(JSON.stringify(tableTotals) === JSON.stringify(spendEx), 'total da tabela = spendEx (sem crédito auto)', { tableTotals, spendEx });

await ev(`document.querySelector('#bottom-nav button[data-tab="fixos"]').click()`);
await sleep(200);
const baseFix = await ev(`(()=>{
  const t=document.getElementById('tab-fixos').innerText;
  const n=CUR_D.months.length;
  const withSub = fixedBaseMensal(CUR_D);
  const naive = Math.round((CUR_D.totalFixed/n + CUR_D.subs.porMesEstimado + CUR_D.nos.mediaMensal)*100)/100;
  return { shown: eur(withSub), naive: eur(naive), includes: t.includes(eur(withSub)), doubled: t.includes(eur(naive)) && eur(naive)!==eur(withSub) };
})()`);
ok(baseFix.includes && !baseFix.doubled, 'custo fixo base não volta a somar subscrições já incluídas', baseFix);

await ev(`document.querySelector('#bottom-nav button[data-tab="mensal"]').click()`);
await sleep(150);
await ev(`document.querySelector('#tab-mensal .cat-item .cat-btn').click()`);
await sleep(150);
const spark = await ev(`(()=>{const s=document.querySelector('.spark'); if(!s) return null; const cols=getComputedStyle(s).gridTemplateColumns.split(' ').filter(Boolean).length; return {cols, bars:s.querySelectorAll('.spark-col').length};})()`);
ok(spark && spark.cols === spark.bars && spark.bars >= 11, 'sparkline com uma coluna por mês', spark);

// tooltip + logout limpa memória
await ev(`document.querySelector('#bottom-nav button[data-tab="anual"]').click()`);
await sleep(200);
await ev(`document.querySelector('#tab-anual .c-hit').dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
await sleep(150);
await ev(`document.getElementById('out').click()`);
ok(!!await waitLock(), 'Sair volta ao login');
const afterOut = await state();
ok(!afterOut.cur && afterOut.charts === 0, 'Sair limpa CUR_D e chartReg', afterOut);
ok(!afterOut.tip, 'Sair limpa o conteúdo do tooltip', afterOut.tip);

// sessão 30 dias
await send('Page.reload');
await waitLock();
await typePw(pw);
ok(!!await waitOpen(), 'reabre para testar sessão');
await send('Page.reload');
ok(!!await waitOpen(), 'reload mantém sessão');

// offline
await waitOpen();
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await send('Page.reload');
const off = await waitFor(async () => { const s = await state(); return (!s.booting && (s.lockVisible || s.isOpen)) ? s : null; }, 15000);
ok(!!off, 'offline continua a servir a app', off);
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

ws.close(); ch.kill();
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log('regressões de browser ok');
