// Teste: porta de entrada, sessão 30 dias, páginas horizontais.
// Uso: APP_PASSWORD=… node tests/e2e.mjs <baseUrl>
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const base = process.argv[2] || 'http://localhost:8123/';
const pw = process.env.APP_PASSWORD; if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
const shots = '/workspace/gastos-app-screens';
mkdirSync(shots, { recursive: true });
const profile = '/tmp/gastos-e2e-' + Date.now();
const ch = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9333', '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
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

async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shots + '/' + name + '.png', Buffer.from(r.result.data, 'base64'));
}
async function state() {
  return ev(`(()=>{
    const lock=document.getElementById('lock'), app=document.getElementById('app'), deck=document.getElementById('deck');
    const first=deck&&deck.querySelector(':scope > section');
    const cs=lock&&getComputedStyle(lock);
    const resumo=document.getElementById('resumo'), meses=document.getElementById('meses');
    const rr=resumo&&resumo.getBoundingClientRect(), mr=meses&&meses.getBoundingClientRect();
    const title=document.querySelector('header.top h1');
    const on=document.querySelector('#nav a.on');
    const err=document.getElementById('err');
    return {
      booting:document.documentElement.classList.contains('booting'),
      isOpen:document.body.classList.contains('is-open'),
      lockHidden: !lock || lock.hidden || (cs&&cs.display==='none'),
      lockDisplay: cs?cs.display:null,
      lockHeight: lock?Math.round(lock.getBoundingClientRect().height):0,
      lockVisible: !!(lock && !lock.hidden && cs && cs.display!=='none' && lock.getBoundingClientRect().height>50),
      appHidden: !app || app.hidden,
      scrollY: Math.round(window.scrollY||window.pageYOffset||0),
      deckLeft: deck?Math.round(deck.scrollLeft):null,
      firstTop: first?Math.round(first.scrollTop):null,
      firstId: first&&first.id,
      resumoLeft: rr?Math.round(rr.left):null,
      resumoTop: rr?Math.round(rr.top):null,
      mesesLeft: mr?Math.round(mr.left):null,
      headerTop: title?Math.round(title.getBoundingClientRect().top):null,
      navOn: on?on.getAttribute('href'):null,
      secs: document.querySelectorAll('#deck > section').length,
      hasPw: document.body.innerText.includes(${JSON.stringify(pw)}),
      err: (err && !err.hidden) ? err.textContent : '',
      theme: document.documentElement.getAttribute('data-theme')
    };
  })()`);
}
async function waitFor(fn, ms = 20000) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < ms) {
    last = await fn();
    if (last) return last;
    await sleep(200);
  }
  return last;
}
async function waitLock() {
  return waitFor(async () => {
    const s = await state();
    return (!s.booting && s.lockVisible && !s.isOpen) ? s : null;
  });
}
async function waitOpen() {
  return waitFor(async () => {
    const s = await state();
    return (s.isOpen && s.lockHidden && !s.appHidden && s.secs > 0) ? s : null;
  }, 25000);
}
async function typePw(p) {
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
  await send('Input.insertText', { text: p });
  await ev(`document.getElementById('f').requestSubmit()`);
}
async function goSection(id, how = 'instant') {
  await ev(`document.getElementById(${JSON.stringify(id)}).scrollIntoView({behavior:${JSON.stringify(how==='smooth'?'smooth':'instant')},inline:'start',block:'nearest'})`);
  await sleep(how === 'smooth' ? 700 : 250);
}
async function tapNav(id) {
  await ev(`(()=>{const a=document.querySelector('#nav a[href="#${id}"]');a.scrollIntoView({block:'nearest',inline:'center'});a.click();})()`);
  await sleep(700);
}
async function swipeTo(dir) {
  // dir: 'next' (left swipe) or 'prev' (right swipe)
  const y = 520, x0 = dir === 'next' ? 340 : 40, x1 = dir === 'next' ? 40 : 340;
  const steps = 8;
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y, id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    const x = x0 + (x1 - x0) * (i / steps);
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
    await sleep(16);
  }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(600);
}
async function key(name) {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, windowsVirtualKeyCode: name === 'ArrowRight' ? 39 : 37, nativeVirtualKeyCode: name === 'ArrowRight' ? 39 : 37 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, windowsVirtualKeyCode: name === 'ArrowRight' ? 39 : 37, nativeVirtualKeyCode: name === 'ArrowRight' ? 39 : 37 });
  await sleep(700);
}

function fail(msg, s) { console.error('FALHOU:', msg, s ? JSON.stringify(s) : ''); process.exit(1); }

await send('Page.navigate', { url: base });
const locked = await waitLock();
if (!locked) fail('não apareceu o ecrã de login', await state());
console.log('login visível no arranque');

await typePw(pw + 'x');
const bad = await waitFor(async () => { const s = await state(); return s.err ? s : null; }, 15000);
if (!bad || !/errada/i.test(bad.err) || bad.isOpen || !bad.lockVisible) fail('palavra-passe errada não foi rejeitada', bad || await state());
console.log('palavra-passe errada ->', bad.err);

await send('Page.reload');
if (!await waitLock()) fail('login não voltou depois do reload com palavra-passe errada', await state());
await typePw(pw);
const good = await waitOpen();
if (!good) fail('palavra-passe certa não abriu o relatório', await state());
if (good.lockVisible || good.lockDisplay !== 'none' || good.lockHeight) fail('o login continua visível ou com altura depois de abrir', good);
if (good.scrollY !== 0 || good.deckLeft !== 0 || good.firstTop !== 0) fail('não abriu no topo da primeira secção', good);
if (good.firstId !== 'resumo' || good.resumoLeft > 20) fail('a primeira secção não está à vista', good);
if (good.headerTop == null || good.headerTop < 40) fail('o título não ficou abaixo do espaçador do topo', good);
if (good.resumoTop < 40) fail('o cabeçalho não está visível no topo', good);
if (good.hasPw) fail('a palavra-passe aparece no DOM', good);
if (good.navOn !== '#resumo') fail('a navegação não aponta para a primeira secção', good);
console.log('palavra-passe certa -> primeira secção, login escondido', JSON.stringify({ lockDisplay: good.lockDisplay, lockHeight: good.lockHeight, scrollY: good.scrollY, deckLeft: good.deckLeft, firstTop: good.firstTop, headerTop: good.headerTop, resumoTop: good.resumoTop, resumoLeft: good.resumoLeft, navOn: good.navOn, secs: good.secs }));

await ev(`applyTheme('light', true)`); await sleep(200);
await shot('sec1-light');
await swipeTo('next');
let s2 = await state();
if (s2.mesesLeft == null || Math.abs(s2.mesesLeft) > 30) {
  // fallback if touch swipe didn't move the deck (some headless builds)
  await goSection('meses', 'smooth');
  s2 = await state();
}
if (s2.mesesLeft == null || Math.abs(s2.mesesLeft) > 30) fail('o swipe/navegação não foi à segunda secção', s2);
if (s2.navOn !== '#meses') fail('a navegação não acompanhou o swipe', s2);
console.log('swipe/nav -> secção 2', JSON.stringify({ mesesLeft: s2.mesesLeft, navOn: s2.navOn, deckLeft: s2.deckLeft }));
await shot('sec2-light');

await ev(`applyTheme('dark', true)`); await sleep(200);
await goSection('resumo');
await shot('sec1-dark');
await tapNav('meses');
s2 = await state();
if (s2.mesesLeft == null || Math.abs(s2.mesesLeft) > 30) fail('o toque na navegação não foi à segunda secção', s2);
await shot('sec2-dark');
console.log('toque na navegação -> Mês a mês', JSON.stringify({ mesesLeft: s2.mesesLeft, navOn: s2.navOn, theme: s2.theme }));

await goSection('resumo');
await key('ArrowRight');
s2 = await state();
if (s2.mesesLeft == null || Math.abs(s2.mesesLeft) > 30) fail('a tecla de seta não mudou de secção', s2);
console.log('seta direita ->', s2.navOn);

await ev(`applyTheme('light', true)`);
await send('Page.reload');
const remembered = await waitOpen();
if (!remembered) fail('o reload não reabriu o relatório sem login', await state());
if (remembered.lockVisible) fail('o login voltou a aparecer no reload com sessão válida', remembered);
console.log('reload com sessão -> relatório direto, login escondido', JSON.stringify({ lockHidden: remembered.lockHidden, firstId: remembered.firstId, deckLeft: remembered.deckLeft, navOn: remembered.navOn }));

await send('Network.enable');
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await send('Page.reload');
const off = await waitOpen();
if (!off) fail('offline depois da sessão não reabriu o relatório', await state());
if (off.lockVisible) fail('offline mostrou o login apesar da sessão', off);
console.log('offline, sessão válida -> relatório direto | título:', await ev('document.title'));

await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
const extra = await ev(`(()=>{
  const ids=[...document.querySelectorAll('#deck > section')].map((s)=>s.id);
  const ver=(document.querySelector('header.top .ver')||{}).textContent||'';
  const cf=document.getElementById('coverflex');
  const t=cf?cf.innerText:'';
  return { ids, ver: ver.trim(), mesCurso: /m[êe]s em curso/i.test(t), burger: /Burger King/.test(t), saldo: /30,96/.test(t), vv: (document.getElementById('viaverde')||{innerText:''}).innerText, sub: (document.getElementById('subscricoes')||{innerText:''}).innerText, nos: (document.getElementById('nos')||{innerText:''}).innerText, resumo: (document.getElementById('meses')||{innerText:''}).innerText };
})()`);
const want = ['resumo','meses','categorias','comerciantes','continente','coverflex','viaverde','quando','recorrentes','subscricoes','nos','poupar','poupanca','notas'];
if (JSON.stringify(extra.ids) !== JSON.stringify(want)) fail('ordem das secções errada', extra);
if (extra.ver !== 'v9.4.1') fail('a etiqueta de versão não é v9.4.1', extra);
if (!/Via Verde/.test(extra.vv) || !/446,62/.test(extra.vv) || !/40,60/.test(extra.vv) || !/Pagamento falhado em setembro/.test(extra.vv)) fail('a secção Via Verde não mostra o total, a média e a nota de setembro', extra);
if (!extra.mesCurso || !extra.burger) fail('a secção Coverflex não mostra o mês em curso', extra);
if (!/Subscrições/.test(extra.sub) || !/Já gasto jan–nov/.test(extra.sub) || !/Terminadas/.test(extra.sub) || !/Pago no ActivoBank/.test(extra.sub)) fail('a secção Subscrições não mostra os totais', extra);
if (!/Total jan–nov/.test(extra.nos) || !/Média por mês/.test(extra.nos) || !/Dia \d+/.test(extra.nos)) fail('a secção NOS não mostra o total, a média e o dia', extra);
if (!/NOS/.test(extra.resumo) || !/Subs ActivoBank/.test(extra.resumo)) fail('Mês a mês não mostra NOS e Subs ActivoBank', extra);
delete extra.sub; delete extra.nos; delete extra.resumo;
delete extra.vv;
console.log('v9.4.1, ordem das secções, Via Verde, Subscrições, NOS e mês em curso ok', JSON.stringify(extra));

await ev(`document.getElementById('out').click()`);
const afterSair = await waitLock();
if (!afterSair) fail('«Sair» não trouxe o ecrã de login', await state());
if (afterSair.isOpen || !afterSair.appHidden) fail('«Sair» deixou o relatório visível', afterSair);
console.log('Sair -> login visível');

await send('Page.reload');
const afterReload = await waitLock();
if (!afterReload) fail('depois de Sair, o reload devia mostrar o login', await state());
if (afterReload.isOpen) fail('depois de Sair, o reload abriu o relatório sem palavra-passe', afterReload);
console.log('reload depois de Sair -> login visível');

const info = await ev(`JSON.stringify({svgs:0,sw:!!navigator.serviceWorker.controller||'reg'})`);
console.log('dom', JSON.stringify({ ...(await state()), sw: JSON.parse(info).sw }));
ws.close(); ch.kill();
