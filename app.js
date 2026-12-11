'use strict';
const $ = (id) => document.getElementById(id);
const APP_VER = 'v9.4.1';
const NB = '\u00A0';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const eur = (n) => { const p = Math.abs(n).toFixed(2).split('.'); return (n < 0 ? '−' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, NB) + ',' + p[1] + NB + '€'; };
const eur0 = (n) => (n < 0 ? '−' : '') + Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + '€';
const sgn = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + eur(Math.abs(n));
const pct = (n) => n.toFixed(1).replace('.', ',') + '%';
const sum = (a) => a.reduce((x, y) => x + y, 0);
const r2 = (n) => Math.round(n * 100) / 100;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function decryptWithKey(key, j) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(j.iv) }, key, b64(j.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function deriveAndDecrypt(pw, j) {
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(j.salt), iterations: j.iter, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const D = await decryptWithKey(key, j);
  return { D, key };
}

const IDB_NAME = 'gastos-session', IDB_STORE = 'key', SESSION_MS = 30 * 24 * 60 * 60 * 1000;
function openSessionDb() {
  return new Promise((resolve, reject) => {
    const q = indexedDB.open(IDB_NAME, 1);
    q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains(IDB_STORE)) q.result.createObjectStore(IDB_STORE); };
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}
async function saveSessionKey(key) {
  const db = await openSessionDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put({ key, expires: Date.now() + SESSION_MS }, 'current');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function loadSessionKey() {
  try {
    const db = await openSessionDb();
    const rec = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const g = tx.objectStore(IDB_STORE).get('current');
      g.onsuccess = () => resolve(g.result);
      g.onerror = () => reject(g.error);
    });
    if (!rec || !rec.key || rec.expires <= Date.now()) { await deleteSessionKey(); return null; }
    return rec.key;
  } catch (e) { return null; }
}
async function deleteSessionKey() {
  try {
    const db = await openSessionDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete('current');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {}
}

async function loadEnc() {
  const res = await fetch('data.enc.json');
  if (!res.ok) throw new Error('net');
  return res.json();
}

async function openReport(D) {
  const inp = $('pw');
  if (inp) { inp.blur(); inp.value = ''; }
  try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await new Promise((r) => setTimeout(r, 80));
  window.scrollTo(0, 0);
  render(D);
  const lock = $('lock');
  lock.hidden = true;
  lock.setAttribute('aria-hidden', 'true');
  const app = $('app');
  app.hidden = false;
  document.body.classList.add('is-open');
  document.documentElement.classList.remove('booting');
  window.scrollTo(0, 0);
  layoutPage();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutPage);
  const deck = $('deck');
  const first = deck && deck.querySelector(':scope > section');
  if (deck) deck.scrollLeft = 0;
  if (first) {
    first.scrollTop = 0;
    first.setAttribute('tabindex', '-1');
    try { first.focus({ preventScroll: true }); } catch (e) {}
  }
  syncThemeButtons();
}

async function lockAgain() {
  hideChartTip();
  await deleteSessionKey();
  const app = $('app');
  app.hidden = true;
  app.innerHTML = '';
  document.body.classList.remove('is-open');
  const lock = $('lock');
  lock.hidden = false;
  lock.removeAttribute('aria-hidden');
  const er = $('err'); if (er) { er.hidden = true; er.textContent = ''; }
  const inp = $('pw'); if (inp) inp.value = '';
  const b = $('go'); if (b) { b.disabled = false; b.textContent = 'Abrir'; }
  window.scrollTo(0, 0);
  syncThemeButtons();
  if (inp) try { inp.focus(); } catch (e) {}
}

function showLock() {
  document.documentElement.classList.remove('booting');
  const lock = $('lock');
  lock.hidden = false;
  lock.removeAttribute('aria-hidden');
  const app = $('app');
  app.hidden = true;
  document.body.classList.remove('is-open');
  syncThemeButtons();
}

// ---------- gráficos SVG ----------
let CHW = 340;   // largura (px CSS) do gráfico em construção; layoutPage() volta a desenhá-los com a largura real
const chartH = (W) => Math.round(Math.max(200, Math.min(300, W * 0.4)));
function chartWrap(fn, args) { const i = chartReg.push([fn, args]) - 1; return `<div class="cw" data-ci="${i}">${fn(...args)}</div>`; }
const chartReg = [];
function stackedColumns(...a) { return chartWrap(_stackedColumns, a); }
function columns(...a) { return chartWrap(_columns, a); }
function pairColumns(...a) { return chartWrap(_pairColumns, a); }
function _stackedColumns(labels, series, colors, opt = {}) {
  const W = CHW, H = chartH(W), pl = 8, pr = 8, pt = 22, pb = 24;
  const tot = labels.map((_, i) => sum(series.map((s) => s[i])));
  const max = Math.max(...tot) * 1.05, bw = (W - pl - pr) / labels.length;
  const names = opt.names || [], fmt = opt.format || eur, gid = opt.id || 'c';
  let o = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(opt.aria || 'Gráfico')}">`;
  labels.forEach((l, i) => {
    let y = H - pb; const x = pl + i * bw + bw * .15, w = bw * .7, g = gid + '-' + i;
    series.forEach((s, k) => { const h = (s[i] / max) * (H - pt - pb); if (h > 0) { y -= h; o += `<rect class="c-seg" data-g="${g}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${colors[k]}"/>`; } });
    o += `<text x="${(x + w / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" font-size="9" text-anchor="middle" fill="var(--ink)">${max >= 2000 ? (Math.round(tot[i] / 100) / 10) + 'k' : Math.round(tot[i]).toLocaleString('pt-PT')}</text>`;
    o += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="var(--mut)">${esc(l)}</text>`;
    const rows = [];
    if (opt.signed) {
      const v = opt.signed[i], name = v > 0 ? (names[0] || 'Reforçou') : v < 0 ? (names[1] || 'Retirou') : 'Líquido';
      rows.push(name + '::' + sgn(v));
    } else {
      series.forEach((s, k) => { if (s[i] > 0) rows.push((names[k] || 'Valor') + '::' + fmt(s[i])); });
      if (series.filter((s) => s[i] > 0).length > 1) rows.push('Total::' + fmt(tot[i]));
    }
    o += `<rect class="c-hit" data-g="${g}" data-title="${esc(l)}" data-rows="${esc(rows.join('||'))}" tabindex="0" role="button" aria-label="${esc(l + ': ' + rows.join(', ').replace(/::/g, ' '))}" x="${(pl + i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>`;
  });
  return o + '</svg>';
}
function _columns(labels, vals, hi, opt = {}) {
  const W = CHW, H = chartH(W) - 20, pt = 22, pb = 24, bw = W / labels.length, max = Math.max(...vals) * 1.05, gid = (opt.id || 'd');
  let o = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(opt.aria || 'Gráfico')}">`;
  labels.forEach((l, i) => {
    const h = vals[i] / max * (H - pt - pb), x = i * bw + bw * .15, w = bw * .7, y = H - pb - h, g = gid + '-' + i;
    o += `<rect class="c-seg" data-g="${g}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${i === hi ? 'var(--g)' : 'var(--bar-alt)'}"/>`;
    o += `<text x="${(x + w / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" font-size="9" text-anchor="middle" fill="var(--ink)">${Math.round(vals[i]).toLocaleString('pt-PT')}</text>`;
    o += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="var(--mut)">${esc(l.slice(0, 3))}</text>`;
    o += `<rect class="c-hit" data-g="${g}" data-title="${esc(l)}" data-rows="${esc(opt.name || 'Cartão')}::${esc(eur(vals[i]))}" tabindex="0" role="button" aria-label="${esc(l + ': ' + eur(vals[i]))}" x="${(i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>`;
  });
  return o + '</svg>';
}
function _pairColumns(labels, series, colors, opt = {}) {
  const W = CHW, H = chartH(W), pl = 8, pr = 8, pt = 22, pb = 24, k = series.length, names = opt.names || [], gid = opt.id || 'p';
  const max = Math.max(...series.flat()) * 1.08, bw = (W - pl - pr) / labels.length, sw = bw * .8 / k;
  let o = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(opt.aria || 'Gráfico')}">`;
  labels.forEach((l, i) => {
    const g = gid + '-' + i, x0 = pl + i * bw + bw * .1, rows = [];
    series.forEach((s_, j) => {
      const h = s_[i] / max * (H - pt - pb), x = x0 + j * sw, y = H - pb - h;
      if (h > 0) o += `<rect class="c-seg" data-g="${g}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(sw - 1).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${colors[j]}"/>`;
      rows.push((names[j] || 'Valor') + '::' + eur(s_[i]));
    });
    if (opt.net) rows.push('Diferença::' + sgn(opt.net[i]));
    o += `<text x="${(x0 + bw * .4).toFixed(1)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="var(--mut)">${esc(l)}</text>`;
    o += `<rect class="c-hit" data-g="${g}" data-title="${esc(l)}" data-rows="${esc(rows.join('||'))}" tabindex="0" role="button" aria-label="${esc(l + ': ' + rows.join(', ').replace(/::/g, ' '))}" x="${(pl + i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>`;
  });
  return o + '</svg>';
}
function hbars(rows, total) {
  const max = Math.max(...rows.map((r) => r[1]));
  return rows.map((r) => `<div class="bar"><span>${esc(r[0])}</span><em>${eur(r[1])} · ${pct(r[1] / total * 100)}</em><div class="t"><div style="width:${(r[1] / max * 100).toFixed(1)}%"></div></div></div>`).join('');
}
function heat(rowL, colL, vals, max) {
  let o = `<div class="tw"><div class="heat" style="grid-template-columns:110px repeat(${colL.length},1fr)"><div class="h"></div>` + colL.map((c) => `<div class="h">${esc(c)}</div>`).join('');
  rowL.forEach((r, i) => {
    o += `<div class="r">${esc(r)}</div>`;
    vals[i].forEach((v) => { const a = Math.min(1, v / max); o += `<div style="background:rgba(var(--heat-rgb),${(0.08 + a * .82).toFixed(2)});color:${a > .55 ? 'var(--heat-hi)' : 'var(--ink)'}">${v || ''}</div>`; });
  });
  return o + '</div></div>';
}
function table(cols, rows, align) {
  return `<div class="tw"><table><thead><tr>${cols.map((c, i) => `<th class="${align[i] === 'n' ? 'n' : ''}">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (c && c.html !== undefined ? `<td class="${align[i] === 'n' ? 'n' : ''}">${c.html}</td>` : `<td class="${(align[i] === 'n' ? 'n ' : '') + (align[i] === 'w' ? 'w' : '')}">${esc(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function render(D) {
  chartReg.length = 0; CHW = Math.max(280, Math.min(innerWidth, 1360) - 2 * 14 - 26);
  const M = D.months, n = M.length;
  const spend = M.map((_, i) => D.spendEx[i] + D.credit[i]);
  const hasOther = !!(D.totalOther > 0 || D.totalCoverflex > 0), hasCf = !!(D.totalCoverflex > 0), hasVv = !!(D.totalViaVerde > 0), hasNos = !!(D.totalNos > 0), hasSb = !!(D.totalSubsAb > 0);
  const totAll = sum(spend), credTot = sum(D.credit), credM = M[D.credit.findIndex((v) => v > 0)] || '', savNet = D.savDep.map((d, i) => r2(d - D.savWd[i])), totSav = r2(sum(savNet)), pos = savNet.filter((v) => v > 0).length;
  const posNames = M.filter((_, i) => savNet[i] > 0).join(', ');
  const S = [
    ['resumo', 'Resumo'], ['meses', 'Mês a mês'], ['categorias', 'Categorias'], ['comerciantes', 'Comerciantes'], ...(D.continente ? [['continente', 'Continente']] : []), ...(D.coverflex ? [['coverflex', 'Coverflex']] : []), ...(D.viaverde ? [['viaverde', 'Via Verde']] : []),
    ['quando', 'Quando'], ['recorrentes', 'Recorrentes'], ...(D.subs ? [['subscricoes', 'Subscrições']] : []), ...(D.nos ? [['nos', 'NOS']] : []), ...(D.save ? [['poupar', 'Onde poupar']] : []), ['poupanca', 'Poupança'], ['notas', 'Notas']];
  let h = `<header class="top"><div class="safe-spacer" aria-hidden="true"></div><div class="row"><div><h1>Report Conta Revolut</h1><small>${esc(D.period)} · atualizado ${esc(D.updated)}</small></div><div class="actions"><button type="button" class="theme-btn" data-theme-toggle aria-label="Mudar tema"></button><button type="button" id="out">Sair</button><span class="ver" title="versão da app">${APP_VER}</span></div></div><nav id="nav">${S.map((s, i) => `<a href="#${s[0]}"${i ? '' : ' class="on"'}>${s[1]}</a>`).join('')}</nav><div class="dots" id="dots" role="tablist" aria-label="Páginas do relatório">${S.map((s, i) => `<button type="button" class="dot${i ? '' : ' on'}" data-sec="${s[0]}" role="tab" aria-selected="${i ? 'false' : 'true'}" aria-label="${esc(s[1])}"></button>`).join('')}</div></header><div id="deck">`;
  h += `<section id="resumo"><h2>O essencial</h2><div class="metrics">
   <div class="m"><b>${eur(totAll)}</b><span>Gasto total</span><i>inclui o crédito auto de junho</i></div>
   <div class="m"><b>${eur(D.totalEx)}</b><span>Sem a liquidação do crédito</span><i>${hasOther ? 'Revolut ' + eur(D.totalRev) + (hasCf ? ' + Coverflex ' + eur(D.totalCoverflex) : '') + ' + Outro ' + eur(D.totalOther) + (hasVv ? ' + Via Verde ' + eur(D.totalViaVerde) : '') + (hasNos ? ' + NOS ' + eur(D.totalNos) : '') + (hasSb ? ' + Subs ActivoBank ' + eur(D.totalSubsAb) : '') : (eur(credTot) + (credM ? ' em ' + credM.toLowerCase() : ''))}</i></div>
   <div class="m"><b>${eur(D.totalEx / n)}</b><span>Média por mês</span><i>sem o crédito, ${n} meses</i></div>
   <div class="m"><b>${sgn(totSav)}</b><span>Poupança: líquido</span><i>reforçada em ${pos} de ${n} meses</i></div></div>
   <div class="card"><ul class="ins">${D.insights.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div></section>`;
  const monthChart = hasOther
    ? stackedColumns(M, [D.spendRev, ...(hasCf ? [D.spendCoverflex] : []), D.spendOther, ...(hasVv ? [D.spendViaVerde] : []), ...(hasNos ? [D.spendNos] : []), ...(hasSb ? [D.spendSubsAb] : []), D.credit], ['var(--g)', ...(hasCf ? ['var(--cf)'] : []), 'var(--bar-alt)', ...(hasVv ? ['var(--vv)'] : []), ...(hasNos ? ['var(--nos)'] : []), ...(hasSb ? ['var(--sb)'] : []), 'var(--credit)'], { names: ['Revolut', ...(hasCf ? ['Coverflex'] : []), 'Outro', ...(hasVv ? ['Via Verde'] : []), ...(hasNos ? ['NOS'] : []), ...(hasSb ? ['Subs ActivoBank'] : []), 'Crédito auto'], aria: 'Gasto por mês', id: 'meses' })
      + `<div class="legend"><span><i style="background:var(--g)"></i>Revolut</span>${hasCf ? '<span><i style="background:var(--cf)"></i>Coverflex</span>' : ''}<span><i style="background:var(--bar-alt)"></i>Outro</span>${hasVv ? '<span><i style="background:var(--vv)"></i>Via Verde</span>' : ''}${hasNos ? '<span><i style="background:var(--nos)"></i>NOS</span>' : ''}${hasSb ? '<span><i style="background:var(--sb)"></i>Subs ActivoBank</span>' : ''}<span><i style="background:var(--credit)"></i>Crédito auto</span></div>`
    : stackedColumns(M, [D.spendEx, D.credit], ['var(--g)', 'var(--credit)'], { names: ['Gasto do mês', 'Crédito auto'], aria: 'Gasto por mês', id: 'meses' })
      + `<div class="legend"><span><i style="background:var(--g)"></i>Gasto do mês</span><span><i style="background:var(--credit)"></i>Crédito auto</span></div>`;
  const monthTable = hasOther
    ? table(['Mês', 'Total', 'Revolut', ...(hasCf ? ['Coverflex'] : []), 'Outro', ...(hasVv ? ['Via Verde'] : []), ...(hasNos ? ['NOS'] : []), ...(hasSb ? ['Subs ActivoBank'] : []), 'Pag.', 'Recebido', 'Carreg.'], M.map((m, i) => [m, eur(spend[i]), eur(D.spendRev[i]), ...(hasCf ? [eur(D.spendCoverflex[i])] : []), eur(D.spendOther[i]), ...(hasVv ? [eur(D.spendViaVerde[i])] : []), ...(hasNos ? [eur(D.spendNos[i])] : []), ...(hasSb ? [eur(D.spendSubsAb[i])] : []), String(D.nPay[i]), eur(D.fromPeople[i]), eur(D.selfTopup[i])]), ['', 'n', 'n', ...(hasCf ? ['n'] : []), 'n', ...(hasVv ? ['n'] : []), ...(hasNos ? ['n'] : []), ...(hasSb ? ['n'] : []), 'n', 'n', 'n'])
    : table(['Mês', 'Gasto', 'Pag.', 'Recebido', 'Carreg.'], M.map((m, i) => [m, eur(spend[i]), String(D.nPay[i]), eur(D.fromPeople[i]), eur(D.selfTopup[i])]), ['', 'n', 'n', 'n', 'n']);
  h += `<section id="meses"><h2>Mês a mês</h2><div class="card">${monthChart}</div>
   <div class="card">${monthTable}</div>
   <p class="note">${esc(D.creditNote)} “Recebido” = transferências de outras pessoas; “Carreg.” = carregamentos próprios.${hasCf ? ' «Coverflex» = cartão refeição Coverflex; «Outro» = outro cartão (pessoal ou outro cartão de refeição).' + (hasVv ? ' «Via Verde» = portagens, parques e carregamento elétrico debitados no ActivoBank (mês do débito). Total = Revolut + Coverflex + Outro + Via Verde' + (hasNos ? ' + NOS' : '') + (hasSb ? ' + Subs ActivoBank' : '') + '.' + (hasNos ? ' «NOS» = fatura de internet e telemóvel, debitada no ActivoBank.' : '') + (hasSb ? ' «Subs ActivoBank» = subscrições pagas no ActivoBank, mês do débito.' : '') : ' Total = Revolut + Coverflex + Outro.') : hasOther ? ' «Outro» = cartão refeição ou cartão pessoal.' : ''}</p></section>`;
  h += `<section id="categorias"><h2>Para onde vai o dinheiro</h2><div class="card">${hbars(D.cats, D.totalEx)}</div>
   <div class="card">${table(['Categoria', 'Total', 'Pag.', '%'], D.cats.map((c) => [c[0], eur(c[1]), String(c[2]), pct(c[1] / D.totalEx * 100)]), ['w', 'n', 'n', 'n'])}</div>
   <p class="note">Percentagens sobre ${eur(D.totalEx)}, sem a liquidação do crédito. Euros por mês:</p><div class="card">${heat(D.heatRows, M, D.heatVals, Math.max(...D.heatVals.flat()))}</div></section>`;
  h += `<section id="comerciantes"><h2>Comerciantes e maiores pagamentos</h2><div class="card">${table(['Comerciante', 'Total', 'Nº', 'Média'], D.merchants.map((m) => [m[0], eur(m[1]), String(m[2]), eur(m[1] / m[2])]), ['w', 'n', 'n', 'n'])}</div>
   <div class="card">${table(['Data', 'Pagamento', 'Valor'], D.biggest.map((b) => [b[0], b[1] + ' · ' + b[2], eur(b[3])]), ['', 'w', 'n'])}</div></section>`;
  if (D.continente) {
    const C = D.continente, rt = r2(sum(C.revSpend)), rn = sum(C.revN), inN = sum(C.invN), inA = r2(sum(C.invAmt)), noN = sum(C.noInvN), noA = r2(sum(C.noInvAmt));
    const unN = sum(C.unN), unA = r2(sum(C.unAmt)), cT = r2(sum(C.catsTot.map((c) => c[1])));
    const cf = C.cfAmt || M.map(() => 0), cfN = C.cfN || M.map(() => 0), cfA = r2(sum(cf)), cfC = sum(cfN), hasC = cfC > 0;
    const totM = C.revSpend.map((v, i) => r2(v + cf[i] + (C.unAmt[i] || 0)));
    const hiC = totM.indexOf(Math.max(...totM));
    const grand = r2(rt + cfA + unA);
    h += `<section id="continente"><h2>Continente</h2><div class="metrics">
   <div class="m"><b>${eur(grand)}</b><span>Total (${hasC ? 'Revolut + Coverflex + Outro' : 'Revolut + Outro'})</span><i>Revolut ${eur(rt)}${hasC ? ' + Coverflex ' + eur(cfA) : ''} + Outro ${eur(unA)}</i></div>
   <div class="m"><b>${eur(rt)}</b><span>Revolut</span><i>${rn} compras, média ${eur(rt / rn)}</i></div>
   ${hasC ? `<div class="m"><b>${eur(cfA)}</b><span>Coverflex</span><i>${cfC} pagamentos (cartão refeição)</i></div>` : ''}
   <div class="m"><b>${eur(unA)}</b><span>Outro</span><i>${unN} compras (outro cartão)</i></div>
   <div class="m"><b>${eur(totM[hiC])}</b><span>Mês mais caro</span><i>${esc(M[hiC])}, ${C.revN[hiC] + cfN[hiC] + C.unN[hiC]} compras</i></div></div>
   <div class="card">${stackedColumns(M, [C.revSpend, ...(hasC ? [cf] : []), C.unAmt], ['var(--g)', ...(hasC ? ['var(--cf)'] : []), 'var(--bar-alt)'], { names: ['Revolut', ...(hasC ? ['Coverflex'] : []), 'Outro'], aria: 'Gasto no Continente por mês', id: 'cnt' })}<div class="legend"><span><i style="background:var(--g)"></i>Revolut</span>${hasC ? '<span><i style="background:var(--cf)"></i>Coverflex</span>' : ''}<span><i style="background:var(--bar-alt)"></i>Outro</span></div></div>
   <div class="card">${table(['Mês', 'Revolut', ...(hasC ? ['Coverflex'] : []), 'Outro', 'Total', 'Nº'], M.map((m, i) => [m, eur(C.revSpend[i]), ...(hasC ? [eur(cf[i])] : []), eur(C.unAmt[i]), eur(totM[i]), String(C.revN[i] + cfN[i] + C.unN[i])]), ['', 'n', ...(hasC ? ['n'] : []), 'n', 'n', 'n'])}</div>
   <p class="note">O que se compra, pelas ${inN + C.otherN + cfC + unN} faturas com detalhe (${eur(cT)}; inclui lojas do Cartão Continente como Zippy, Note!, Zu e Wells). ${noN} pagamentos Revolut (${eur(noA)}) não têm fatura no email, por isso ficam de fora destas categorias.</p>
   <div class="card">${hbars(C.catsTot, cT)}</div>
   <p class="note">Quando a fatura e o pagamento Revolut são o mesmo (mesmo valor, mesma data), conta um só registo: o do extrato. A fatura só acrescenta as categorias.</p>
   ${hasC ? `<h3>Coverflex</h3><div class="card"><div class="metrics"><div class="m"><b>${cfC}</b><span>Pagamentos</span><i>com fatura Continente</i></div><div class="m"><b>${eur(cfA)}</b><span>Valor</span><i>conta uma só vez</i></div></div>
   <p class="note">São faturas Continente pagas com o cartão refeição Coverflex (mesmo valor, mesmo dia, terminal Visa). Contam como «Coverflex», não como «Outro», e não se somam outra vez. Os detalhes do cartão estão na secção Coverflex.</p></div>` : ''}
   <h3>Outro</h3>
   <div class="card"><div class="metrics"><div class="m"><b>${unN}</b><span>Compras</span><i>outro cartão (pessoal ou outra refeição)</i></div><div class="m"><b>${eur(unA)}</b><span>Valor</span><i>entra nos gastos globais</i></div></div>
   <p class="note">«Outro» é uma compra Continente paga com outro cartão (pessoal ou outro cartão de refeição), que não aparece na Revolut${hasC ? ' nem no Coverflex' : ''}. A conta Revolut é conjunta, por isso estas compras entram nos totais de gasto, categorias, comerciantes e no calendário. A poupança e o saldo Revolut não mudam${C.zeroN ? '. Há ainda ' + C.zeroN + ' faturas de 0,00 € (pagas com pontos), que não contam' : ''}.</p></div></section>`;
  }
  if (D.coverflex) {
    const F = D.coverflex, net = M.map((_, i) => r2(F.inM[i] - F.outM[i]));
    const fN = F.outCount, topM = F.merchants.slice(0, 8), cMax = F.cats.length ? F.cats[0][1] : 1;
    h += `<section id="coverflex"><h2>Coverflex (cartão refeição)</h2><div class="metrics">
   <div class="m"><b>${eur(F.inTotal)}</b><span>Entrou</span><i>${F.inCount} carregamentos (subsídio de refeição)</i></div>
   <div class="m"><b>${eur(F.outTotal)}</b><span>Saiu</span><i>${F.outCount} pagamentos, média ${eur(F.outTotal / F.outCount)}</i></div>
   <div class="m"><b>${eur(F.balance)}</b><span>Saldo atual</span><i>o que o Coverflex mostra</i></div>
   <div class="m"><b>${eur(F.matTotal)}</b><span>Já nas faturas Continente</span><i>${F.matCount} pagamentos, contam uma só vez</i></div></div>
   <p class="note">Os carregamentos são dinheiro do subsídio de refeição a entrar: não são gasto. Só as despesas entram nos totais, com a etiqueta «Coverflex».</p>
   <div class="card">${pairColumns(M, [F.inM, F.outM], ['var(--g)', 'var(--cf)'], { names: ['Entrou', 'Saiu'], net, aria: 'Coverflex: entrou e saiu por mês', id: 'cfm' })}<div class="legend"><span><i style="background:var(--g)"></i>Entrou (carregamentos)</span><span><i style="background:var(--cf)"></i>Saiu (despesas)</span></div></div>
   <div class="card">${table(['Mês', 'Entrou', 'Saiu', 'Diferença', 'Saldo no fim', 'Pag.'], M.map((m, i) => [m, eur(F.inM[i]), eur(F.outM[i]), sgn(net[i]), eur(F.balEnd[i]), String(F.outN[i])]), ['', 'n', 'n', 'n', 'n', 'n'])}</div>
   <p class="note">Total jan–nov: entrou ${eur(F.inTotal)}, saiu ${eur(F.outTotal)}, diferença ${sgn(r2(F.inTotal - F.outTotal))}. O saldo de cada mês é uma estimativa (o Coverflex não dá o saldo por movimento): parte do saldo atual de ${eur(F.balance)} e desfaz os movimentos.</p>
   ${(() => {
     const dec = F.dec; if (!dec || !(dec.inAmt || dec.outAmt || (dec.items && dec.items.length))) return '';
     const title = dec.title || 'Mês em curso';
     const rows = (dec.items || []).map((r) => {
       const iso = r[0], name = r[1], amt = r[2], kind = r[3] || (amt && dec.inAmt ? '' : 'out');
       const [y, m, d] = iso.split('-');
       return [d + '/' + m, name + (kind === 'in' ? ' (carregamento)' : ''), kind === 'in' ? sgn(amt) : eur(amt)];
     });
     return `<h3>${esc(title)}</h3>
   <p class="note">Ainda não há extrato Revolut deste mês, por isso estes movimentos Coverflex não entram nos totais jan–nov. O saldo atual já os inclui.</p>
   <div class="card"><div class="metrics">
   <div class="m"><b>${eur(dec.inAmt || 0)}</b><span>Entrou até hoje</span><i>${dec.inN || 0} carregamentos</i></div>
   <div class="m"><b>${eur(dec.outAmt || 0)}</b><span>Saiu até hoje</span><i>${dec.outN || rows.length} pagamentos</i></div>
   <div class="m"><b>${eur(F.balance)}</b><span>Saldo atual</span><i>o que o Coverflex mostra</i></div></div>
   ${table(['Data', 'Movimento', 'Valor'], rows, ['', 'w', 'n'])}</div>`;
   })()}
   <h3>Onde foi o dinheiro</h3>
   <div class="card">${hbars(F.cats, F.outTotal)}</div>
   <div class="card">${table(['Categoria', 'Total', 'Pag.', '%'], F.cats.map((c) => [c[0], eur(c[1]), String(c[2]), pct(c[1] / F.outTotal * 100)]), ['w', 'n', 'n', 'n'])}</div>
   <div class="card">${table(['Comerciante', 'Total', 'Pag.', 'Média'], topM.map((m) => [m[0], eur(m[1]), String(m[2]), eur(m[1] / m[2])]), ['w', 'n', 'n', 'n'])}</div>
   <h3>Cruzamento com as faturas Continente</h3>
   <div class="card">${stackedColumns(M, [F.matM, F.unM], ['var(--bar-alt)', 'var(--cf)'], { names: ['Com fatura Continente (conta uma vez)', 'Sem fatura (soma aos gastos)'], aria: 'Despesa Coverflex com e sem fatura Continente', id: 'cfx' })}<div class="legend"><span><i style="background:var(--bar-alt)"></i>Com fatura Continente</span><span><i style="background:var(--cf)"></i>Sem fatura</span></div></div>
   <div class="card"><div class="metrics"><div class="m"><b>${eur(F.matTotal)}</b><span>Com fatura</span><i>${F.matCount} pagamentos já contados nas faturas</i></div><div class="m"><b>${eur(F.unTotal)}</b><span>Sem fatura</span><i>${F.unCount} pagamentos somados aos gastos</i></div></div></div>
   <p class="note">Cada despesa Coverflex foi cruzada com as faturas Continente que não tinham pagamento Revolut: mesmo valor, no dia da fatura ou até 2 dias depois, e terminal Visa quando a fatura o mostra (${F.visaConfirmed} de ${F.matCount} confirmados). Quando coincidem, a fatura passa de «Outro» para «Coverflex» e não se soma outra vez.${F.partialStays.length ? ' Uma fatura foi paga em dois cartões: a parcela Coverflex mudou de etiqueta e os ' + eur(F.outroStays) + ' restantes ficam como «Outro».' : ''}</p>
   <p class="note">${F.noInvoiceContinente.length} pagamentos «Continente» no Coverflex (${eur(r2(F.noInvoiceContinente.reduce((a, b) => a + b[1], 0)))}) não têm fatura no email e entram como gasto Coverflex em supermercado. ${F.flags.length ? 'Alertas: ' + F.flags.length + ' despesa(s) poderiam casar com uma fatura já emparelhada com a Revolut; não se mudou nada.' : 'Nenhuma despesa Coverflex podia casar com uma fatura já emparelhada com a Revolut, por isso nada ficou por decidir.'}</p></section>`;
  }
  if (D.viaverde) {
    const V = D.viaverde, tp = V.porTipo, nm = V.m.length, pk = tp['Parques de estacionamento'] + tp['Estacionamento de rua'];
    const pkM = M.map((_, i) => r2(V['t_Parques de estacionamento'][i] + V['t_Estacionamento de rua'][i]));
    const top = V.lancos.slice(0, 6), dear = V.lancosCaros.slice(0, 6), mc = V.portagemMaisCara, pd = V.pendente, sp = V.setembro;
    const opMax = V.operadores.length ? V.operadores[0].total : 1, hiM = V.m.indexOf(Math.max(...V.m));
    h += `<section id="viaverde"><h2>Via Verde</h2><div class="metrics">
   <div class="m"><b>${eur(V.total)}</b><span>Total jan–nov</span><i>${V.nLinhas} passagens, parques e carregamentos</i></div>
   <div class="m"><b>${eur(V.mediaMensal)}</b><span>Média por mês</span><i>${nm} meses, mês do débito</i></div>
   <div class="m"><b>${eur(tp['Portagens'])}</b><span>Portagens</span><i>${pct(tp['Portagens'] / V.total * 100)} do total</i></div>
   <div class="m"><b>${eur(tp['Carregamento elétrico'])}</b><span>Carregamento elétrico</span><i>${pct(tp['Carregamento elétrico'] / V.total * 100)} do total (${V.debitosDiretos} débitos diretos)</i></div></div>
   <p class="note">O dinheiro sai do ActivoBank, não da Revolut. As portagens e os parques pagam-se por cartão, semana a semana; o carregamento elétrico e o estacionamento de rua, por débito direto. O mês é o do débito no extrato ActivoBank (não o do uso) e os totais de cada mês coincidem com esse extrato. Conta como «Via Verde» nos totais e na categoria «Transportes e carro».</p>
   <div class="card">${stackedColumns(M, [V['t_Portagens'], pkM, V['t_Carregamento elétrico']], ['var(--vv)', 'var(--bar-alt)', 'var(--g)'], { names: ['Portagens', 'Parques e estacionamento', 'Carregamento elétrico'], aria: 'Via Verde por mês e por tipo', id: 'vvm' })}<div class="legend"><span><i style="background:var(--vv)"></i>Portagens</span><span><i style="background:var(--bar-alt)"></i>Parques e estacionamento</span><span><i style="background:var(--g)"></i>Carregamento elétrico</span></div></div>
   <div class="card">${table(['Mês', 'Total', 'Portagens', 'Parques', 'Carreg.', 'Linhas'], M.map((m, i) => [m, eur(V.m[i]), eur(V['t_Portagens'][i]), eur(pkM[i]), eur(V['t_Carregamento elétrico'][i]), String(V.n[i])]), ['', 'n', 'n', 'n', 'n', 'n'])}</div>
   <p class="note">Janeiro (${eur(V.m[0])}) é todo de passagens e carregamento de dezembro de 2025, só debitados em janeiro. ${M[hiM]} foi o mês mais alto (${eur(V.m[hiM])}).</p>
   <h3>Para onde vai o dinheiro</h3>
   <div class="card">${hbars([['Portagens', tp['Portagens']], ['Carregamento elétrico', tp['Carregamento elétrico']], ['Parques e estacionamento', r2(pk)]], V.total)}</div>
   <h3>Portagens mais frequentes</h3>
   <div class="card">${table(['Lanço', 'Vezes', 'Total', 'Cada'], top.map((l) => [l.lanco, String(l.n), eur(l.total), eur(l.total / l.n)]), ['w', 'n', 'n', 'n'])}</div>
   <h3>Portagens mais caras</h3>
   <div class="card">${table(['Lanço', 'Total', 'Vezes', 'Cada'], dear.map((l) => [l.lanco, eur(l.total), String(l.n), eur(l.total / l.n)]), ['w', 'n', 'n', 'n'])}</div>
   <p class="note">A passagem mais cara de uma só vez foi ${esc(mc.lanco)}, ${eur(mc.valor)}, a ${mc.data.slice(8)}/${mc.data.slice(5, 7)}. Um lanço é a ida e a volta juntas (por exemplo, «Cruz ↔ Maia» soma as duas direções).</p>
   <h3>Parques</h3>
   <div class="card">${table(['Parque', 'Vezes', 'Total', 'Cada'], V.parques.map((p) => [p.parque, String(p.n), eur(p.total), eur(p.total / p.n)]), ['w', 'n', 'n', 'n'])}</div>
   <h3>Por operador</h3>
   <div class="card">${V.operadores.map((o) => `<div class="bar"><span>${esc(o.operador)}</span><em>${eur(o.total)} · ${o.n} linhas</em><div class="t"><div style="width:${(o.total / opMax * 100).toFixed(1)}%"></div></div></div>`).join('')}</div>
   <h3>Pagamento falhado em setembro</h3>
   <p class="note">A 7 de setembro o cartão que paga as portagens foi inibido e a cobrança falhou. A Via Verde acumulou ${sp.linhasRegularizadas} passagens (${eur(sp.valorLinhas)}) e regularizou-as a 12 de setembro. No extrato ActivoBank há um único débito, a 14 de setembro, de ${eur(sp.debitoBanco)} (as ${sp.linhasRegularizadas} passagens mais ${eur(r2(sp.debitoBanco - sp.valorLinhas))} de um parque). Conta uma só vez; setembro fica em ${eur(sp.total)}.</p>
   ${pd.n ? `<h3>Dezembro: por debitar</h3>
   <p class="note">Ainda não há extrato ActivoBank de dezembro, por isso isto não entra nos totais jan–nov.</p>
   <div class="card">${table(['Data', 'Parque', 'Valor'], pd.linhas.map((r) => [r.data.slice(8) + '/' + r.data.slice(5, 7), r.local, eur(r.valor)]), ['', 'w', 'n'])}</div>` : ''}
   <p class="note">${V.coincidencias.length ? 'Não há comerciantes Via Verde na Revolut nem no Coverflex, por isso nada foi reetiquetado. Há ' + V.coincidencias.length + ' parques com o mesmo valor que um pagamento Revolut (' + V.coincidencias.map((c) => eur(c.valor)).join(' e ') + '), mas o dinheiro saiu de contas diferentes e conta-se nas duas.' : 'Não há movimentos Via Verde na Revolut nem no Coverflex: nada foi reetiquetado.'}</p></section>`;
  }
  h += `<section id="quando"><h2>Quando gasto</h2><div class="card">${columns(D.weekdays, D.wdSpend, 5, { aria: 'Gasto com cartão por dia da semana', id: 'wd' })}</div>
   <div class="card">${table(['Dia', 'Cartão', 'Compras', 'Média'], D.weekdays.map((d, i) => [d, eur(D.wdSpend[i]), String(D.wdN[i]), eur(D.wdSpend[i] / D.wdN[i])]), ['', 'n', 'n', 'n'])}</div>
   <p class="note">Pagamentos com cartão por dia da semana, por mês${hasCf ? ' (Revolut, Coverflex e Outro)' : hasOther ? ' (Revolut e Outro)' : ''}:</p><div class="card">${heat(D.weekdays.map((d) => d.slice(0, 3)), M, D.wdHeat, Math.max(...D.wdHeat.flat()))}</div>
   <div class="card">${table(['Dia do mês', 'Total', 'Por dia', 'Só cartão'], D.bucketLabels.map((b, i) => [b, eur(D.bucketAll[i]), eur(D.bucketAll[i] / D.bucketDays[i]), eur(D.bucketCard[i])]), ['', 'n', 'n', 'n'])}</div>
   <p class="note">A primeira semana pesa mais (renda, mensalidades e contas). Os extratos não trazem hora, por isso não há análise por hora do dia.${hasVv ? ' A Via Verde só conta no «Total» por dia do mês (pelo dia do débito no ActivoBank); não entra nos dias da semana nem em «Só cartão».' : ''}</p></section>`;
  h += `<section id="recorrentes"><h2>Pagamentos recorrentes</h2><div class="card">${table(['Pagamento', 'Valor típico', 'Meses', 'Total'], D.recurring, ['w', 'n', 'n', 'n'])}</div></section>`;
  if (D.subs) {
    const B = D.subs, L = B.lista, nm = M.length;
    const mo3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], per = (s) => (s.freq === 'anual' ? '/ano' : '/mês'), val = (s) => eur(s.precoAtual) + per(s), diaTxt = (s) => 'dia ' + s.dia;
    const ativas = L.filter((s) => s.estado !== 'terminada'), fim = L.filter((s) => s.estado === 'terminada'), pend = B.pendentes;
    const ordem = (a, b) => (a.pag === b.pag ? 0 : a.pag === 'Revolut' ? -1 : 1);
    const sub2 = (t) => '<br><span style="color:var(--mut);font-size:11px">' + esc(t) + '</span>';
    const who = (s, pag, via) => ({ html: esc(s.curto) + (s.estado === 'confirmar' || s.pendente ? ' *' : '') + sub2(pag + (via && s.viaApple ? ' · via Apple' : '')) });
    const money = (s) => ({ html: eur(s.precoAtual) + sub2(s.freq === 'anual' ? 'por ano' : 'por mês') });
    const rowA = (s) => [who(s, s.pag + ' · ' + diaTxt(s)), money(s), eur(s.total)];
    const pendRows = pend.map((p) => [who(Object.assign({ pendente: true }, p), p.pag + ' · dia ' + p.dia + ' · em dezembro'), { html: eur(p.valor) + sub2('por mês') }, eur(0)]);
    const anuaisAtivas = ativas.filter((s) => s.freq === 'anual');
    h += `<section id="subscricoes"><h2>Subscrições</h2><div class="metrics">
   <div class="m"><b>${eur(B.porMesEstimado)}</b><span>Por mês</span><i>${B.nAtivas} ativas (mensais ${eur(B.mensalAtivo)} + anuais repartidas ${eur(B.anualMensalizado)})</i></div>
   <div class="m"><b>${eur(B.total)}</b><span>Já gasto jan–nov</span><i>${B.nPagamentos} pagamentos em ${nm} meses</i></div>
   <div class="m"><b>${eur(B.totalRevolut)}</b><span>Pago na Revolut</span><i>já estava no total do relatório</i></div>
   <div class="m"><b>${eur(B.totalActivo)}</b><span>Pago no ActivoBank</span><i>novo no total, etiqueta «Subs ActivoBank»</i></div></div>
   <p class="note">Juntei o extrato Revolut, o extrato ActivoBank e os recibos de email (Apple e Google Play). Cada pagamento conta uma só vez: o dinheiro vem do extrato e o recibo só diz que serviço é e quando renova. A NOS (internet e telemóvel) tem secção própria, logo a seguir. Ao mês: ${eur(B.porMesRevolut)} saem da Revolut e ${eur(B.porMesActivo)} do ActivoBank.</p>
   <div class="card">${stackedColumns(M, [B.mRevolut, B.mActivo], ['var(--g)', 'var(--sb)'], { names: ['Revolut', 'ActivoBank'], aria: 'Subscrições por mês', id: 'sbm' })}<div class="legend"><span><i style="background:var(--g)"></i>Revolut</span><span><i style="background:var(--sb)"></i>ActivoBank</span></div></div>
   <h3>Ativas</h3>
   <div class="card sm">${table(['Subscrição', 'Valor', 'Gasto'], [...ativas.slice().sort(ordem).map(rowA), ...pendRows], ['w', 'n', 'n'])}</div>
   <p class="note">Em cada linha: quem paga e o dia do mês em que o serviço cobra ou renova (nas anuais, dia/mês); no ActivoBank o débito aparece 2 a 5 dias depois (Apple e Google). «Gasto» = jan–nov, com o mês do débito no extrato. ${esc(B.notaAtivas || '')}</p>
   <h3>Terminadas</h3>
   <div class="card sm">${table(['Subscrição', 'Valor', 'Gasto'], fim.slice().sort(ordem).map((s) => [who(s, s.pag + ' · ' + mo3[Number(s.primeiroMes.slice(5)) - 1] + '–' + mo3[Number(s.ultimoMes.slice(5)) - 1], true), money(s), eur(s.total)]), ['w', 'n', 'n'])}</div>
   <p class="note">${fim.map((s) => s.nome + ': ' + s.nota).join(' ')}</p>
   <h3>Quando sai, mês a mês</h3>
   <div class="card">${heat(L.map((s) => s.heat), M, L.map((s) => s.m), Math.max(...L.flatMap((s) => s.m)))}</div>
   <p class="note">Anuais a renovar: ${anuaisAtivas.map((s) => s.nome + ' ' + eur(s.precoAtual) + ' (' + s.renova + ')').join(', ')}. Um recibo de email pode aparecer num dia e o débito noutro; no ActivoBank o débito vem 2 a 5 dias depois.</p>
   <p class="note">${esc(B.aviso || '')}</p></section>`;
  }
  if (D.nos) {
    const N = D.nos, nm = M.length, hiN = N.m.indexOf(Math.max(...N.m)), loN = N.m.indexOf(Math.min(...N.m)), pd = N.porDebitar[0], mo = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    h += `<section id="nos"><h2>NOS: internet e telemóvel</h2><div class="metrics">
   <div class="m"><b>${eur(N.total)}</b><span>Total jan–nov</span><i>${nm} débitos, mês do débito</i></div>
   <div class="m"><b>${eur(N.mediaMensal)}</b><span>Média por mês</span><i>mediana ${eur(N.mediana)}</i></div>
   <div class="m"><b>Dia ${N.diaDebito}</b><span>Quando sai</span><i>débito direto no ActivoBank</i></div>
   <div class="m"><b>${eur(N.m[nm - 1])}</b><span>Último débito</span><i>${esc(M[nm - 1])}, fatura de ${esc(N.fatura[nm - 1])}</i></div></div>
   <p class="note">A fatura chega por email por volta do dia ${N.diaEmailMin} a ${N.diaEmailMax} e é debitada a ${N.diaDebito} do mês seguinte, por isso o débito de janeiro é a fatura de dezembro. O dinheiro sai do ActivoBank e a NOS não aparece na Revolut nem no Coverflex, por isso entra no total com a etiqueta «NOS» (categoria «Subscrições e telecom»). Cada fatura bate ao cêntimo com o débito do extrato. Se o dia 12 cai ao fim de semana, o banco debita no dia útil seguinte.</p>
   <div class="card">${columns(M, N.m, hiN, { aria: 'NOS por mês', id: 'nosm', name: 'NOS' })}</div>
   <div class="card">${table(['Mês do débito', 'Fatura de', 'Dia', 'Valor'], M.map((m, i) => [m, N.fatura[i], String(N.dia[i]), eur(N.m[i])]), ['', '', 'n', 'n'])}</div>
   <p class="note">O mais alto foi ${mo[hiN]} (${eur(N.m[hiN])}) e o mais baixo ${mo[loN]} (${eur(N.m[loN])}); de janeiro a novembro a fatura subiu ${eur(N.variacao)}. A fatura de ${esc(pd.mesFatura)} (${eur(pd.valor)}) só é debitada a ${Number(pd.debito.slice(8))} de ${mo[Number(pd.debito.slice(5, 7)) - 1]}, por isso está fora de jan–nov. ${esc(N.nota || '')}</p></section>`;
  }
  if (D.save) {
    const V = D.save, easyN = V.items.filter((i) => i.kind === 'fácil').length, habN = V.items.filter((i) => i.kind === 'hábitos').length;
    h += `<section id="poupar"><h2>Onde poupar</h2><div class="metrics">
   <div class="m"><b>${eur(V.total)}</b><span>Potencial anual estimado</span><i>não é uma garantia, é uma soma de hipóteses</i></div>
   <div class="m"><b>${eur(V.easy)}</b><span>Fácil</span><i>${easyN} cortes de subscrição ou aluguer</i></div>
   <div class="m"><b>${eur(V.habit)}</b><span>Hábitos</span><i>${habN} mudanças de ritmo (teto mensal)</i></div>
   <div class="m"><b>${eur(V.total / 12)}</b><span>Por mês, se tudo avançasse</span><i>família de 4, jan–nov 2026</i></div></div>
   <p class="note">Família de 4 (2 adultos e 2 crianças, 4 e 8 anos). Não proponho cortes na comida essencial, limpeza, escola, saúde, roupa e atividades das crianças, nem nos animais ou na casa. Ordenado pelo impacto anual estimado.</p>
   <div class="card">${hbars(V.items.map((i) => [i.name, i.yearSave]), V.total)}</div>
   <div class="card">${table(['#', 'Oportunidade', 'Jan–nov', 'Média/mês', 'Poupança/ano est.', 'Tipo'], V.items.map((i) => [String(i.rank), i.name, eur(i.janNov), eur(i.avg), eur(i.yearSave), i.kind]), ['n', 'w', 'n', 'n', 'n', ''])}</div>
   ${V.items.map((i) => `<div class="card"><p class="note"><b>${i.rank}. ${esc(i.name)}</b> · ${esc(i.kind)}<br>${esc(i.tip)} ${esc(i.assum)}</p></div>`).join('')}
   <p class="note">${V.notes.map((t) => esc(t)).join(' ')}</p></section>`;
  }
  h += `<section id="poupanca"><h2>Poupança</h2><div class="card">${stackedColumns(M, [savNet.map((v) => Math.max(v, 0)), savNet.map((v) => Math.max(-v, 0))], ['var(--g)', 'var(--warn)'], { names: ['Reforçou', 'Retirou mais do que depositou'], signed: savNet, aria: 'Poupança líquida por mês', id: 'poup' })}<div class="legend"><span><i style="background:var(--g)"></i>Reforçou</span><span><i style="background:var(--warn)"></i>Retirou mais do que depositou</span></div></div>
   <div class="card">${table(['Mês', 'Reforçou?', 'Líquido', 'Depósitos', 'Levant.', 'Saldo'], M.map((m, i) => [m, { html: savNet[i] > 0 ? '<span class="yes">Sim</span>' : '<span class="no">Não</span>' }, sgn(savNet[i]), eur(D.savDep[i]), eur(D.savWd[i]), eur(D.savBal[i])]), ['', '', 'n', 'n', 'n', 'n'])}</div>
   <p class="note"><b>Resultado:</b> líquido de ${sgn(totSav)} em ${n} meses, com reforço em ${pos} (${esc(posNames)}).</p><p class="note">${esc(D.savNote)}</p></section>`;
  h += `<section id="notas"><h2>Notas sobre os dados</h2><div class="card"><ul class="ins">${D.notes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div><footer>Dados cifrados no dispositivo. Esta app não envia nada para fora. A sessão neste aparelho dura 30 dias; «Sair» apaga-a. ${APP_VER}</footer></section></div>`;
  hideChartTip();
  const app = $('app'); app.innerHTML = h;
  syncThemeButtons();
  wirePages(S);
}

// Largura fluida: com ecrã largo (>= 960 px) os cartões vão a duas colunas; tabelas largas e cartões sozinhos ocupam a linha toda.
// Os gráficos SVG são desenhados com a largura real do seu cartão (chartReg guarda os argumentos).
function layoutPage() {
  const app = $('app'); if (!app || app.hidden || !$('deck')) return;
  hideChartTip();
  const wide = innerWidth >= 960;
  document.documentElement.classList.toggle('wide', wide);
  const secs = [...document.querySelectorAll('#deck > section')];
  const redraw = () => document.querySelectorAll('#deck .cw').forEach((el) => {
    const w = Math.round(el.clientWidth), ent = chartReg[+el.dataset.ci]; if (!w || !ent) return;
    CHW = Math.max(260, w); el.innerHTML = ent[0](...ent[1]);
  });
  secs.forEach((sec) => [...sec.children].forEach((c) => c.classList.remove('full')));
  redraw();
  if (wide) {
    secs.forEach((sec) => {
      const kids = [...sec.children];
      kids.forEach((c) => { if (c.classList.contains('card')) { const tw = c.querySelector('.tw'); if (tw && tw.scrollWidth > tw.clientWidth + 1) c.classList.add('full'); } });
      let run = []; const flush = () => { if (run.length % 2) run[run.length - 1].classList.add('full'); run = []; };
      kids.forEach((c) => { if (c.classList.contains('card') && !c.classList.contains('full')) run.push(c); else flush(); });
      flush();
    });
    redraw();
  }
}

function wirePages(S) {
  const deck = $('deck');
  const nav = $('nav');
  const secs = [...deck.querySelectorAll(':scope > section')];
  const links = [...document.querySelectorAll('#nav a')];
  const dots = [...document.querySelectorAll('#dots .dot')];
  let current = -1, raf = 0, tapLock = null, tapTimer = 0;
  const revealNav = (link) => {
    if (!nav || !link) return;
    const nr = nav.getBoundingClientRect(), lr = link.getBoundingClientRect();
    const center = lr.left - nr.left + nav.scrollLeft + lr.width / 2;
    const max = Math.max(0, nav.scrollWidth - nav.clientWidth);
    const target = Math.max(0, Math.min(max, center - nav.clientWidth / 2));
    if (Math.abs(nav.scrollLeft - target) < 1) return;
    nav.scrollTo({ left: target, behavior: 'auto' });
  };
  const setCurrent = (id) => {
    links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + id));
    dots.forEach((d) => {
      const on = d.getAttribute('data-sec') === id;
      d.classList.toggle('on', on);
      d.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    revealNav(links.find((a) => a.getAttribute('href') === '#' + id));
  };
  const indexFromScroll = () => {
    const w = deck.clientWidth || 1;
    return Math.max(0, Math.min(secs.length - 1, Math.round(deck.scrollLeft / w)));
  };
  const syncFromDeck = () => {
    raf = 0;
    const i = indexFromScroll();
    const id = secs[i] && secs[i].id;
    if (!id) return;
    if (tapLock && id !== tapLock) return;
    if (tapLock && id === tapLock) tapLock = null;
    if (i === current) return;
    current = i;
    setCurrent(id);
  };
  const goTo = (id, smooth) => {
    const i = secs.findIndex((s) => s.id === id);
    if (i < 0) return;
    tapLock = id;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => { tapLock = null; }, 700);
    current = i;
    setCurrent(id);
    deck.scrollTo({ left: i * deck.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  };
  links.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); goTo(a.getAttribute('href').slice(1), true); }));
  dots.forEach((d) => d.addEventListener('click', () => goTo(d.getAttribute('data-sec'), true)));
  $('out').onclick = () => { lockAgain(); };
  deck.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(syncFromDeck); }, { passive: true });
  deck.addEventListener('scrollend', () => { tapLock = null; syncFromDeck(); });
  let rz = 0;
  const onResize = () => {
    clearTimeout(rz);
    rz = setTimeout(() => {   // ecrã rodado ou redimensionado: refaz o layout e volta à secção atual
      layoutPage();
      if (current >= 0) deck.scrollTo({ left: current * deck.clientWidth, behavior: 'instant' });
      revealNav(links[current]);
    }, 120);
    if (!raf) raf = requestAnimationFrame(syncFromDeck);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  syncFromDeck();
}

$('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('go'), er = $('err'); b.disabled = true; b.textContent = 'A abrir…'; er.hidden = true;
  try {
    const j = await loadEnc();
    let out;
    try { out = await deriveAndDecrypt($('pw').value, j); } catch (x) { er.textContent = 'Palavra-passe errada.'; er.hidden = false; return; }
    try { await saveSessionKey(out.key); } catch (x) {}
    await openReport(out.D);
  } catch (x) { er.textContent = 'Não consegui carregar os dados. Tenta de novo.'; er.hidden = false; }
  finally { b.disabled = false; b.textContent = 'Abrir'; }
});


function hideChartTip(){
  const tip = $('chart-tip');
  if (tip) tip.hidden = true;
  document.querySelectorAll('.c-on').forEach((el) => el.classList.remove('c-on'));
}
function showChartTip(hit){
  let tip = $('chart-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'chart-tip';
    tip.className = 'chart-tip';
    tip.setAttribute('role', 'status');
    document.body.appendChild(tip);
  }
  const title = hit.getAttribute('data-title') || '';
  const rows = (hit.getAttribute('data-rows') || '').split('||').filter(Boolean).map((r) => {
    const i = r.indexOf('::');
    const v = i < 0 ? '' : r.slice(i + 2);
    return `<div class="t-row"><span>${esc(i < 0 ? r : r.slice(0, i))}</span><strong class="${/^[−-]/.test(v) ? 'neg' : ''}">${esc(v)}</strong></div>`;
  });
  document.querySelectorAll('.c-on').forEach((el) => el.classList.remove('c-on'));
  const g = hit.getAttribute('data-g');
  if (g) document.querySelectorAll('[data-g="' + g + '"]').forEach((el) => el.classList.add('c-on'));
  tip.innerHTML = `<b>${esc(title)}</b>${rows.join('')}`;
  tip.hidden = false;
  const segs = [...document.querySelectorAll('.c-seg.c-on')];
  const r = segs.length ? segs.map((el) => el.getBoundingClientRect()).reduce((a, b) => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) })) : hit.getBoundingClientRect();
  const mid = ((r.left || 0) + (r.right || 0)) / 2, tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = mid - tw / 2, y = (r.top || 0) - th - 10;
  if (y < 12) y = Math.min((r.bottom || 0) + 10, innerHeight - th - 12);
  x = Math.max(8, Math.min(innerWidth - tw - 8, x));
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
}
document.addEventListener('click', (e) => {
  const hit = e.target.closest && e.target.closest('.c-hit');
  if (hit) { e.preventDefault(); showChartTip(hit); }
  else if (!(e.target.closest && e.target.closest('#chart-tip'))) hideChartTip();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideChartTip();
  else if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('c-hit')) { e.preventDefault(); showChartTip(e.target); }
  else if (document.body.classList.contains('is-open') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    const deck = $('deck'); if (!deck) return;
    const secs = [...deck.querySelectorAll(':scope > section')];
    const dr = deck.getBoundingClientRect();
    const i = secs.findIndex((sec) => Math.abs(sec.getBoundingClientRect().left - dr.left) < dr.width / 2);
    const j = i + (e.key === 'ArrowRight' ? 1 : -1);
    if (j < 0 || j >= secs.length) return;
    e.preventDefault();
    secs[j].scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  }
});
document.addEventListener('scroll', hideChartTip, { passive: true, capture: true });

const THEME_KEY = 'theme';
const THEME_META = { light: '#0f7b4f', dark: '#10241b' };
const ICON_SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></g></svg>';
const ICON_MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 14.3A8.4 8.4 0 1 1 9.7 3 7 7 0 0 0 21 14.3z"/></svg>';
function currentTheme(){ return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
function applyTheme(t, persist){
  document.documentElement.setAttribute('data-theme', t);
  document.documentElement.style.colorScheme = t;
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', THEME_META[t]);
  if (persist) { try { localStorage.setItem(THEME_KEY, t); } catch (e) {} }
  syncThemeButtons();
}
function syncThemeButtons(){
  const dark = currentTheme() === 'dark';
  document.querySelectorAll('[data-theme-toggle]').forEach((b) => {
    b.setAttribute('aria-label', dark ? 'Mudar para tema claro' : 'Mudar para tema escuro');
    b.setAttribute('title', dark ? 'Tema claro' : 'Tema escuro');
    b.innerHTML = dark ? ICON_SUN : ICON_MOON;
  });
}
function toggleTheme(){ applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-theme-toggle]'); if (b) toggleTheme(); });
try {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (!localStorage.getItem(THEME_KEY)) applyTheme(e.matches ? 'dark' : 'light', false);
  });
} catch (e) {}
syncThemeButtons();
(function(){ const v = $('lock-ver'); if (v) v.textContent = APP_VER; })();

if ('serviceWorker' in navigator) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      const poke = () => { if (document.visibilityState !== 'hidden') reg.update().catch(() => {}); };
      addEventListener('visibilitychange', poke);
      addEventListener('focus', poke);
      poke();
    }).catch(() => {});
  });
}

(async () => {
  try {
    const key = await loadSessionKey();
    if (key) {
      const D = await decryptWithKey(key, await loadEnc());
      await openReport(D);
      return;
    }
  } catch (e) { await deleteSessionKey(); }
  showLock();
})();
