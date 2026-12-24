// Teste E2E v10.2.1: login, sessão 30 dias, 5 separadores, toggle de comparação, detalhe de categoria, Contas e Sair.
// Uso: APP_PASSWORD=… node tests/e2e.mjs <baseUrl>
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const base = process.argv[2] || 'http://localhost:8123/';
const pw = process.env.APP_PASSWORD; if (!pw) { console.error('falta APP_PASSWORD'); process.exit(2); }
const shots = '/workspace/gastos-app-screens/v10.2';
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

function fail(msg, s) { console.error('FALHOU:', msg, s ? JSON.stringify(s) : ''); ch.kill(); process.exit(1); }

async function state() {
  return ev(`(()=>{
    const lock=document.getElementById('lock'), app=document.getElementById('app');
    const cs=lock&&getComputedStyle(lock);
    const active=document.querySelector('.tab-panel:not([hidden])');
    const onBtn=document.querySelector('#bottom-nav button.on');
    const title=document.querySelector('header.top h1');
    const err=document.getElementById('err');
    return {
      booting:document.documentElement.classList.contains('booting'),
      isOpen:document.body.classList.contains('is-open'),
      lockHidden: !lock || lock.hidden || (cs&&cs.display==='none'),
      lockVisible: !!(lock && !lock.hidden && cs && cs.display!=='none' && lock.getBoundingClientRect().height>50),
      appHidden: !app || app.hidden,
      activeTab: active ? active.dataset.tab : null,
      navOn: onBtn ? onBtn.dataset.tab : null,
      tabsCount: document.querySelectorAll('.tab-panel').length,
      hasDeck: !!document.getElementById('deck'),
      headerTop: title ? Math.round(title.getBoundingClientRect().top) : null,
      ver: (document.getElementById('app-ver')||{}).textContent || '',
      hasPw: document.body.innerText.includes(${JSON.stringify(pw)}),
      err: (err && !err.hidden) ? err.textContent : ''
    };
  })()`);
}

async function waitFor(fn, ms = 20000) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < ms) { last = await fn(); if (last) return last; await sleep(200); }
  return last;
}
const waitLock = () => waitFor(async () => { const s = await state(); return (!s.booting && s.lockVisible && !s.isOpen) ? s : null; });
const waitOpen = () => waitFor(async () => { const s = await state(); return (s.isOpen && s.lockHidden && !s.appHidden && s.tabsCount === 5) ? s : null; }, 25000);

async function typePw(p) {
  await ev(`(()=>{const i=document.getElementById('pw');i.focus();i.select();i.value='';})()`);
  await send('Input.insertText', { text: p });
  await ev(`document.getElementById('f').requestSubmit()`);
}

await send('Page.navigate', { url: base });
if (!await waitLock()) fail('não apareceu o ecrã de login', await state());
console.log('login visível no arranque');

// Palavra-passe errada
await typePw(pw + 'x');
const bad = await waitFor(async () => { const s = await state(); return s.err ? s : null; }, 15000);
if (!bad || !/errada/i.test(bad.err) || bad.isOpen) fail('palavra-passe errada não foi rejeitada', bad || await state());
console.log('palavra-passe errada ->', bad.err);

// Palavra-passe certa
await send('Page.reload');
if (!await waitLock()) fail('login não voltou após reload', await state());
await typePw(pw);
const good = await waitOpen();
if (!good) fail('palavra-passe certa não abriu o relatório', await state());
if (good.ver !== 'v10.2.1') fail('versão não é v10.2.1', good);
if (good.hasDeck) fail('ainda existe #deck horizontal', good);
if (good.activeTab !== 'mensal' || good.navOn !== 'mensal') fail('não abriu no separador Mensal', good);
if (good.hasPw) fail('a palavra-passe aparece no DOM', good);
if (good.headerTop == null || good.headerTop < 28) fail('título sem safe-area no topo', good);
console.log('v10.2.1 aberto em Mensal:', JSON.stringify({ ver: good.ver, tabsCount: good.tabsCount, headerTop: good.headerTop }));

// Testar toggle de comparação em Mensal (Mês anterior -> 2 meses antes -> Média anual)
await ev(`document.querySelector('#cmp-toggle button[data-cmp="prev2"]').click()`); await sleep(150);
const cmp2 = await ev(`document.getElementById('tab-mensal').innerText`);
if (!/setembro/i.test(cmp2)) fail('toggle 2 meses antes não comparou Nov com Setembro');
await ev(`document.querySelector('#cmp-toggle button[data-cmp="avg"]').click()`); await sleep(150);
const cmpAvg = await ev(`document.getElementById('tab-mensal').innerText`);
if (!/média anual/i.test(cmpAvg)) fail('toggle Média anual não atualizou comparação');
await ev(`document.querySelector('#cmp-toggle button[data-cmp="prev1"]').click()`); await sleep(150);

// Testar expansão de categoria em Mensal
await ev(`document.querySelector('#tab-mensal .cat-item .cat-btn').click()`); await sleep(150);
const catExpanded = await ev(`!!document.querySelector('#tab-mensal .cat-item.open .cat-detail')`);
if (!catExpanded) fail('tocar numa categoria não abriu o detalhe mensal');

// Testar caso limite: Janeiro com Mês anterior
await ev(`(()=>{const s=document.getElementById('month-sel');s.value='0';s.dispatchEvent(new Event('change',{bubbles:true}));})()`); await sleep(150);
const janTxt = await ev(`document.getElementById('tab-mensal').innerText`);
if (!/não há dados de mês anterior/i.test(janTxt)) fail('Janeiro sem mês anterior não mostrou aviso limpo');
// Voltar a Novembro
await ev(`(()=>{const s=document.getElementById('month-sel');s.value='10';s.dispatchEvent(new Event('change',{bubbles:true}));})()`); await sleep(150);
const gc = await ev(`document.getElementById('gasto-conta')?document.getElementById('gasto-conta').innerText:''`);
const mt = await ev(`document.getElementById('tab-mensal').innerText`);
if (!/Gasto por conta/.test(mt) || /Origem do dinheiro/.test(mt) || !/ActivoBank/.test(gc) || !/Via Verde .*NOS/.test(gc) || /Subs ActivoBank/.test(gc)) fail('Gasto por conta sem ActivoBank agrupado', gc);
console.log('Mensal: toggle de comparação, expansão de categoria e caso limite Jan ok');

// Navegar pelos 5 separadores
for (const tab of ['anual', 'fixos', 'contas', 'poupar', 'mensal']) {
  await ev(`document.querySelector('#bottom-nav button[data-tab="' + ${JSON.stringify(tab)} + '"]').click()`);
  await sleep(150);
  const st = await state();
  if (st.activeTab !== tab || st.navOn !== tab) fail('troca para separador falhou: ' + tab, st);
}
console.log('navegação pelos 5 separadores ok');

// Testar clique numa barra do gráfico Anual (YTD) -> abre esse mês em Mensal
await ev(`document.querySelector('#bottom-nav button[data-tab="anual"]').click()`); await sleep(150);
await ev(`document.querySelector('#tab-anual .c-hit[data-open-month="3"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))`); await sleep(200);
const afterBar = await ev(`({tab:document.querySelector('.tab-panel:not([hidden])').dataset.tab, month:document.getElementById('month-sel').value})`);
if (afterBar.tab !== 'mensal' || afterBar.month !== '3') fail('clicar numa barra YTD não abriu abril em Mensal', afterBar);
console.log('clique em barra YTD -> Mensal ok');

// Verificar Fixos e Subscrições
await ev(`document.querySelector('#bottom-nav button[data-tab="fixos"]').click()`); await sleep(150);
const fixTxt = await ev(`document.getElementById('tab-fixos').innerText`);
if (!/Subscrições ativas/.test(fixTxt) || !/NOS/.test(fixTxt) || !/Canceladas recentemente/.test(fixTxt)) fail('Fixos e Subscrições incompleto');

// Verificar Contas e Serviços (Revolut, Coverflex, Continente, Via Verde)
await ev(`document.querySelector('#bottom-nav button[data-tab="contas"]').click()`); await sleep(150);
await ev(`document.querySelector('#acct-toggle button[data-acct="coverflex"]').click()`); await sleep(150);
const cfTxt = await ev(`document.getElementById('tab-contas').innerText`);
if (!/Saldo atual/.test(cfTxt) || !/Cruzamento Continente/.test(cfTxt)) fail('Contas -> Coverflex incompleto');
await ev(`document.querySelector('#acct-toggle button[data-acct="continente"]').click()`); await sleep(150);
const ctTxt = await ev(`document.getElementById('tab-contas').innerText`);
if (!/Total Continente/.test(ctTxt)) fail('Contas -> Continente incompleto');
await ev(`document.querySelector('#acct-toggle button[data-acct="viaverde"]').click()`); await sleep(150);
const vvTxt = await ev(`document.getElementById('tab-contas').innerText`);
if (!/446,62/.test(vvTxt) || !/40,60/.test(vvTxt) || !/Pagamento falhado em setembro/.test(vvTxt)) fail('Contas -> Via Verde incompleto');
console.log('Fixos e Contas (Revolut/Coverflex/Continente/Via Verde) ok');

// Verificar Onde Poupar + acordeão recolhível
await ev(`document.querySelector('#bottom-nav button[data-tab="poupar"]').click()`); await sleep(150);
const accClosed = await ev(`!document.querySelector('#tab-poupar details.acc').open`);
if (!accClosed) fail('acordeão de notas devia começar fechado');
await ev(`document.querySelector('#tab-poupar details.acc summary').click()`); await sleep(100);
const accOpen = await ev(`document.querySelector('#tab-poupar details.acc').open`);
if (!accOpen) fail('acordeão de notas não abriu ao clicar');
const pl = await ev(`(document.getElementById('plano-poupanca')||{}).innerText||''`);
const pv = await ev(`document.getElementById('tab-poupar').innerText`);
if (!/25\s000/.test(pl) || !/1\s336,16/.test(pl) || !/13 meses/.test(pl) || !/17\s370,04/.test(pl) || !/20\s629,96/.test(pv) || !/Reforçado vs Levantado/.test(pv)) fail('plano de poupança 25 000 € incompleto', pl);
console.log('plano poupança ok:', (await ev(`document.getElementById('plano-veredito').innerText`)));
console.log('Onde Poupar e acordeão ok');

// Reload mantém sessão (30 dias)
await send('Page.reload');
const afterReloadOpen = await waitOpen();
if (!afterReloadOpen) fail('reload não manteve sessão aberta', await state());
console.log('reload mantém sessão ok');

// Sair -> volta ao login e mantém bloqueado após reload
await ev(`document.getElementById('out').click()`);
if (!await waitLock()) fail('Sair não trouxe o login', await state());
await send('Page.reload');
if (!await waitLock()) fail('reload após Sair abriu sem palavra-passe', await state());
console.log('Sair + reload bloqueado ok');


// ---------- Face ID (WebAuthn, autenticador virtual CDP) ----------
await send('WebAuthn.enable', { enableUI: false });
const va = await send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
if (!va.result || !va.result.authenticatorId) fail('não criou autenticador virtual', va);
await send('Page.reload');
if (!await waitLock()) fail('login não apareceu antes do teste Face ID', await state());
await ev('detectBio()'); await sleep(500);
const optVis = await ev(`(()=>{const o=document.getElementById('bio-opt');return {vis:!o.hidden, lbl:document.getElementById('bio-opt-lbl').textContent}})()`);
if (!optVis.vis || !/Ativar .* para as próximas entradas/.test(optVis.lbl)) fail('opção de ativar Face ID não aparece no ecrã de login por password', optVis);
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
{ const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(shots + '/mobile-lock-password-opcao-faceid.png', Buffer.from(r.result.data, 'base64')); }
await ev(`document.getElementById('bio-opt-cb').checked = true`);
await typePw(pw);
if (!await waitOpen()) fail('login com password falhou antes de ativar Face ID', await state());
await ev('detectBio()'); await sleep(500);
const banner = await ev(`(()=>{const b=document.getElementById('bio-banner');return {banner: b && !b.hidden, btn: !document.getElementById('bio-btn').hidden}})()`);
if (!banner.btn) fail('botão Face ID não aparece no cabeçalho com autenticador de plataforma', banner);
console.log('Face ID disponível:', JSON.stringify(banner));
await ev(`window.confirm=()=>true; window.prompt=()=>'2';`);
const enabled = await waitFor(async () => ev(`(async()=>{const c=await idbGet(BIO_STORE,'cfg');return c?{mode:c.mode,hasWrapped:!!c.wrappedKey,hasKey:!!c.key}:null})()`), 20000);
if (!enabled) fail('ativar Face ID não guardou configuração');
const leak = await ev(`(async()=>{const c=await idbGet(BIO_STORE,'cfg');const s=await idbGet(IDB_STORE,'current');return {ls:JSON.stringify(Object.entries(localStorage)),ss:JSON.stringify(Object.entries(sessionStorage)),cfgKeys:Object.keys(c),session:!!s,pwInCfg:JSON.stringify(c, (k,v)=> v instanceof CryptoKey ? '[key]' : v).includes(${JSON.stringify(pw)})}})()`);
if (leak.pwInCfg || leak.ls.includes(JSON.stringify(pw)) || leak.ss.includes(JSON.stringify(pw))) fail('password guardada em armazenamento', { cfgKeys: leak.cfgKeys });
if (leak.session) fail('sessão de 30 dias devia ser apagada ao ativar Face ID');
console.log('opção no login:', JSON.stringify(optVis));
console.log('Face ID ativado pela opção do login:', JSON.stringify({ mode: enabled.mode, cfgKeys: leak.cfgKeys }));

await send('Page.reload');
if (!await waitOpen()) fail('reload dentro da janela de 1 h devia entrar direto sem pedir Face ID', await state());
console.log('reload dentro de 1 h -> entra direto ok');
// expirar a janela de 1 h
await ev(`(async()=>{const r=await idbGet(IDB_STORE,'bio1h');r.expiresAt=Date.now()-1000;await idbPut(IDB_STORE,'bio1h',r);})()`);
await send('Page.reload');
if (!await waitLock()) fail('com a janela de 1 h expirada, o reload devia mostrar o ecrã de Face ID', await state());
await sleep(800);
const lockBio = await ev(`({open:document.body.classList.contains('is-open'), bio:!document.getElementById('bio-panel').hidden, formHidden:document.getElementById('f').hidden, lbl:document.getElementById('bio-go-lbl').textContent, err:!document.getElementById('err').hidden})`);
if (lockBio.open || !lockBio.bio || !lockBio.formHidden || lockBio.err) fail('reload com Face ID fez auto-login ou não mostrou o botão Face ID', lockBio);
console.log('reload -> ecrã Face ID sem auto-login:', JSON.stringify(lockBio));
for (const [w, h, n] of [[390, 844, 'mobile-lock-faceid'], [1280, 800, 'desktop-lock-faceid']]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w < 500 ? 2 : 1, mobile: w < 500 });
  await sleep(400);
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shots + '/' + n + '.png', Buffer.from(r.result.data, 'base64'));
}
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
// "Usar password" e voltar
await ev(`document.getElementById('use-pw').click()`);
const pwShown = await ev(`!document.getElementById('f').hidden && !document.getElementById('back-bio').hidden`);
if (!pwShown) fail('«Usar password» não mostrou o formulário');
await ev(`document.getElementById('back-bio').click()`);

await ev(`document.getElementById('bio-go').click()`);
if (!await waitOpen()) fail('Desbloquear com Face ID não abriu o relatório', Object.assign(await state(), { err: await ev(`document.getElementById('err').textContent`) }));
console.log('Desbloquear com Face ID -> relatório aberto');
// segundo plano dentro da hora: mantém aberta
await sleep(1500);
await ev(`(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__vs||'visible'});window.__vs='hidden';document.dispatchEvent(new Event('visibilitychange'));hiddenAt=Date.now()-6000;window.__vs='visible';document.dispatchEvent(new Event('visibilitychange'));})()`);
await sleep(400);
if (!(await state()).isOpen) fail('dentro da janela de 1 h, voltar do segundo plano não devia bloquear', await state());
console.log('segundo plano dentro de 1 h -> mantém aberta ok');
// «Bloquear agora» dentro da hora bloqueia já
await ev(`document.getElementById('bio-btn').click()`); await sleep(300);
await ev(`document.getElementById('bio-sheet-a').click()`); await sleep(500);
const manual = await ev(`(async()=>({open:document.body.classList.contains('is-open'), bio:!document.getElementById('bio-panel').hidden, grace:!!(await idbGet(IDB_STORE,'bio1h'))}))()`);
if (manual.open || !manual.bio || manual.grace) fail('«Bloquear agora» não bloqueou de imediato ou não apagou a sessão de 1 h', manual);
await send('Page.reload');
if (!await waitLock()) fail('depois de «Bloquear agora», o reload não devia entrar sozinho', await state());
await sleep(500);
if (!(await ev(`!document.getElementById('bio-panel').hidden`))) fail('depois de «Bloquear agora» devia pedir Face ID');
await ev(`document.getElementById('bio-go').click()`);
if (!await waitOpen()) fail('desbloqueio Face ID após bloqueio manual falhou', await state());
console.log('«Bloquear agora» dentro de 1 h -> bloqueia já e pede Face ID ok');
await sleep(1500);

// segundo plano > 5 s volta a bloquear; o próprio prompt não bloqueia
await ev(`bioUnlockedUntil = Date.now() - 1000`);
await sleep(1500);
await ev(`(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__vs||'visible'});window.__vs='hidden';document.dispatchEvent(new Event('visibilitychange'));hiddenAt=Date.now()-6000;window.__vs='visible';document.dispatchEvent(new Event('visibilitychange'));})()`);
await sleep(400);
const bg = await ev(`({open:document.body.classList.contains('is-open'), bio:!document.getElementById('bio-panel').hidden, appEmpty:document.getElementById('app').innerHTML===''})`);
if (bg.open || !bg.bio || !bg.appEmpty) fail('voltar do segundo plano após >5 s não bloqueou', bg);
await ev(`document.getElementById('bio-go').click()`);
if (!await waitOpen()) fail('novo desbloqueio Face ID falhou', await state());
await ev(`(()=>{window.__vs='hidden';document.dispatchEvent(new Event('visibilitychange'));hiddenAt=Date.now()-6000;biometricInProgress=true;window.__vs='visible';document.dispatchEvent(new Event('visibilitychange'));biometricInProgress=false;})()`);
await sleep(300);
if (!(await state()).isOpen) fail('o prompt biométrico voltou a bloquear a app');
console.log('bloqueio ao voltar do segundo plano (>5 s) e proteção do prompt ok');

// desativar
await ev(`document.getElementById('bio-btn').click()`); await sleep(300);
await ev(`document.getElementById('bio-sheet-b').click()`); await sleep(200);
await ev(`document.getElementById('bio-sheet-b').click()`); await sleep(500);
const dis = await ev(`(async()=>!(await idbGet(BIO_STORE,'cfg')))()`);
if (!dis) fail('desativar Face ID não removeu a configuração');
await send('Page.reload');
if (!await waitOpen()) fail('depois de desativar Face ID, devia voltar à sessão normal de 30 dias', await state());
console.log('Face ID desativado -> sessão normal ok');
await ev(`document.getElementById('out').click()`);
if (!await waitLock()) fail('Sair final falhou');

ws.close(); ch.kill(); process.exit(0);
