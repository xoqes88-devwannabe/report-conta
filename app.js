'use strict';
const $ = (id) => document.getElementById(id);
const APP_VER = 'v10.3.1';
const NB = '\u00A0';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const finite = (n) => (Number.isFinite(n) ? n : 0);
const eur = (n) => { n = finite(n); const p = Math.abs(n).toFixed(2).split('.'); return (n < 0 ? '−' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, NB) + ',' + p[1] + NB + '€'; };
const eur0 = (n) => { n = finite(n); return (n < 0 ? '−' : '') + Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + '€'; };
const sgn = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + eur(Math.abs(n));
const sgn0 = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + eur0(Math.abs(n));
const pct = (n) => finite(n).toFixed(1).replace('.', ',') + '%';
const sum = (a) => a.reduce((x, y) => x + y, 0);
const r2 = (n) => Math.round(finite(n) * 100) / 100;
const avg = (tot, n) => (n > 0 ? tot / n : 0);
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const MONTHS_FULL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTH_ALIAS = {
  jan: 0, janeiro: 0, fev: 1, fevereiro: 1, mar: 2, marco: 2, março: 2, abr: 3, abril: 3,
  mai: 4, maio: 4, jun: 5, junho: 5, jul: 6, julho: 6, ago: 7, agosto: 7, set: 8, setembro: 8,
  out: 9, outubro: 9, nov: 10, novembro: 10, dez: 11, dezembro: 11
};

function foldMonth(s) {
  return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function parseMonthLabel(lbl) {
  const raw = String(lbl || '').trim();
  const iso = raw.match(/^(20\d{2})-(\d{2})$/);
  if (iso) return { year: +iso[1], month: +iso[2] - 1 };
  const named = raw.match(/^([A-Za-zçÇãõáéíóúâêô.]+)\s*(20\d{2})?$/);
  if (named) {
    const key = foldMonth(named[1]).replace(/\.$/, '');
    if (MONTH_ALIAS[key] != null) return { year: named[2] ? +named[2] : null, month: MONTH_ALIAS[key] };
  }
  return null;
}
function addMonths(ym, k) {
  let m = ym.month + k, y = ym.year;
  while (m > 11) { m -= 12; y += 1; }
  while (m < 0) { m += 12; y -= 1; }
  return { year: y, month: m };
}
function inferMonthSeries(D) {
  if (D._ym && D._ym.length === D.months.length) return D._ym;
  const n = D.months.length;
  if (Array.isArray(D.monthKeys) && D.monthKeys.length === n) {
    D._ym = D.monthKeys.map((k) => {
      const p = parseMonthLabel(k) || { year: 2026, month: 0 };
      return { year: p.year || 2026, month: p.month };
    });
    return D._ym;
  }
  const period = String(D.period || '');
  const years = [...period.matchAll(/(20\d{2})/g)].map((x) => +x[1]);
  const first = parseMonthLabel(D.months[0]) || {};
  let year = first.year || years[0] || 2026;
  let month = first.month;
  if (month == null) {
    const pm = foldMonth(period).match(/(jan(?:eiro)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)/);
    month = pm && MONTH_ALIAS[pm[1]] != null ? MONTH_ALIAS[pm[1]] : 0;
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const labeled = parseMonthLabel(D.months[i]);
    if (labeled && labeled.year) out.push({ year: labeled.year, month: labeled.month });
    else if (labeled && labeled.month != null && i === 0) out.push({ year, month: labeled.month });
    else out.push({ year, month });
    const cur = out[i];
    const next = addMonths(cur, 1);
    year = next.year;
    month = next.month;
  }
  D._ym = out;
  return out;
}
function monthYM(D, i) { return inferMonthSeries(D)[i] || { year: 2026, month: 0 }; }
function monthFullLabel(D, i) {
  const ym = monthYM(D, i);
  return MONTHS_FULL[ym.month] + ' ' + ym.year;
}
function monthShortLabel(D, i) {
  const ym = monthYM(D, i);
  const base = D.months[i] || MONTHS_SHORT[ym.month];
  const years = new Set(inferMonthSeries(D).map((x) => x.year));
  return years.size > 1 ? (String(base).slice(0, 3) + ' ' + String(ym.year).slice(2)) : base;
}
function periodLabel(D) {
  if (D.period) return D.period;
  const n = D.months.length;
  return n ? (monthShortLabel(D, 0) + '–' + monthShortLabel(D, n - 1)) : '';
}
function parseBiggestDate(s) {
  const t = String(s || '').trim();
  let m = t.match(/^(20\d{2})-(\d{2})-(\d{2})/);
  if (m) return { year: +m[1], month: +m[2] - 1, day: +m[3] };
  m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?$/);
  if (!m) return null;
  let year = m[3] ? +m[3] : null;
  if (year != null && year < 100) year += 2000;
  return { day: +m[1], month: +m[2] - 1, year };
}

// ---------- Cifra e Sessão IndexedDB (30 dias) ----------
async function decryptWithKey(key, j) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(j.iv) }, key, b64(j.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function deriveAndDecrypt(pw, j) {
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(j.salt), iterations: j.iter, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
  const D = await decryptWithKey(key, j);
  return { D, key };
}

const IDB_NAME = 'gastos-session', IDB_STORE = 'key', BIO_STORE = 'bio', SESSION_MS = 30 * 24 * 60 * 60 * 1000;
function openSessionDb() {
  return new Promise((resolve, reject) => {
    const q = indexedDB.open(IDB_NAME, 2);
    q.onupgradeneeded = () => { const d = q.result; if (!d.objectStoreNames.contains(IDB_STORE)) d.createObjectStore(IDB_STORE); if (!d.objectStoreNames.contains(BIO_STORE)) d.createObjectStore(BIO_STORE); };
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
const BIO_GRACE_MS = 60 * 60 * 1000;
let bioUnlockedUntil = 0;
async function saveBioGrace(key, saltHex) {
  bioUnlockedUntil = Date.now() + BIO_GRACE_MS;
  try {
    const k = key.extractable ? await nonExtractable(key) : key;
    await idbPut(IDB_STORE, 'bio1h', { key: k, expiresAt: bioUnlockedUntil, saltHex });
  } catch (e) {}
  scheduleBioLock();
}
async function loadBioGrace(j) {
  try {
    const rec = await idbGet(IDB_STORE, 'bio1h');
    if (!rec || !rec.key || !(rec.expiresAt > Date.now()) || rec.saltHex !== hex(b64(j.salt))) { await idbDel(IDB_STORE, 'bio1h'); return null; }
    bioUnlockedUntil = rec.expiresAt;
    return rec.key;
  } catch (e) { return null; }
}
async function clearBioGrace() { bioUnlockedUntil = 0; clearTimeout(bioLockTimer); try { await idbDel(IDB_STORE, 'bio1h'); } catch (e) {} }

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

let ENC_JSON = null;
async function loadEnc() {
  const res = await fetch('data.enc.json', { cache: 'no-cache' });
  if (!res.ok) {
    const err = new Error('net');
    err.code = 'net';
    throw err;
  }
  ENC_JSON = await res.json();
  return ENC_JSON;
}
function isNetErr(e) { return !!(e && (e.code === 'net' || e.message === 'net')); }

// ---------- Ícones SVG Minimalistas ----------
const ICONS = {
  mensal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>',
  anual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18M6 16v-5M11 16V8M16 16v-3M21 16V5"/></svg>',
  fixos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
  contas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/></svg>',
  poupar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4M4.93 4.93l2.83 2.83M2 12h4M18 12h4M16.24 7.76l2.83-2.83"/><path d="M9 18h6M10 22h4M12 8a4 4 0 0 0-3 6.65V16a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-1.35A4 4 0 0 0 12 8z"/></svg>',
  chev: '<svg class="cat-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>'
};

const TABS = [
  ['mensal', 'Mensal', 'Mensal'],
  ['anual', 'Anual', 'Anual (YTD)'],
  ['fixos', 'Fixos', 'Fixos e Subscrições'],
  ['contas', 'Contas', 'Contas e Serviços'],
  ['poupar', 'Poupar', 'Onde Poupar']
];

// ---------- Gráficos SVG Responsivos ----------
let CHW = 340;
const chartH = (W) => Math.round(Math.max(200, Math.min(285, W * 0.38)));
const chartReg = new Map();
let chartSeq = 0;
function chartWrap(fn, args) {
  const id = 'c' + (++chartSeq);
  chartReg.set(id, [fn, args]);
  return `<div class="cw" data-ci="${id}">${fn(...args)}</div>`;
}
function stackedColumns(...a) { return chartWrap(_stackedColumns, a); }
function columns(...a) { return chartWrap(_columns, a); }
function pairColumns(...a) { return chartWrap(_pairColumns, a); }

function _stackedColumns(labels, series, colors, opt = {}) {
  const W = CHW, H = chartH(W), pl = 8, pr = 8, pt = 26, pb = 24;
  const tot = labels.map((_, i) => sum(series.map((s) => s[i])));
  const max = Math.max(...tot, opt.avgLine || 0, 1) * 1.08, bw = (W - pl - pr) / labels.length;
  const names = opt.names || [], fmt = opt.format || eur, gid = opt.id || 'c';
  let o = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(opt.aria || 'Gráfico')}">`;
  if (opt.avgLine && opt.avgLine > 0) {
    const ay = H - pb - (opt.avgLine / max) * (H - pt - pb);
    o += `<line x1="${pl}" y1="${ay.toFixed(1)}" x2="${W - pr}" y2="${ay.toFixed(1)}" stroke="var(--mut)" stroke-width="1.3" stroke-dasharray="4 4" opacity="0.7"/>`;
  }
  labels.forEach((l, i) => {
    let y = H - pb; const x = pl + i * bw + bw * .16, w = bw * .68, g = gid + '-' + i;
    series.forEach((s, k) => {
      const h = (s[i] / max) * (H - pt - pb);
      if (h > 0) {
        y -= h;
        o += `<rect class="c-seg" data-g="${g}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${colors[k]}"/>`;
      }
    });
    const lbl = max >= 2000 ? (Math.round(tot[i] / 100) / 10).toFixed(1).replace('.', ',') + 'k' : Math.round(tot[i]).toLocaleString('pt-PT');
    o += `<text x="${(x + w / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" font-size="9.5" font-weight="600" text-anchor="middle" fill="var(--ink)">${lbl}</text>`;
    o += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 7}" font-size="10.5" text-anchor="middle" fill="var(--mut)">${esc(l)}</text>`;
    const rows = [];
    if (opt.signed) {
      const v = opt.signed[i], name = v > 0 ? (names[0] || 'Reforçou') : v < 0 ? (names[1] || 'Retirou') : 'Líquido';
      rows.push(name + '::' + sgn(v));
    } else {
      series.forEach((s, k) => { if (s[i] > 0) rows.push((names[k] || 'Valor') + '::' + fmt(s[i])); });
      if (series.filter((s) => s[i] > 0).length > 1) rows.push('Total::' + fmt(tot[i]));
    }
    const openAttr = opt.openMonth ? ` data-open-month="${i}"` : '';
    o += `<rect class="c-hit" data-g="${g}"${openAttr} data-title="${esc(l)}" data-rows="${esc(rows.join('||'))}" tabindex="0" role="button" aria-label="${esc(l + ': ' + rows.join(', ').replace(/::/g, ' '))}" x="${(pl + i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>`;
  });
  return o + '</svg>';
}

function _columns(labels, vals, hi, opt = {}) {
  const W = CHW, H = chartH(W) - 18, pt = 24, pb = 24, bw = W / labels.length, max = Math.max(...vals, 1) * 1.08, gid = (opt.id || 'd');
  let o = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(opt.aria || 'Gráfico')}">`;
  labels.forEach((l, i) => {
    const h = vals[i] / max * (H - pt - pb), x = i * bw + bw * .16, w = bw * .68, y = H - pb - h, g = gid + '-' + i;
    const isHi = Array.isArray(hi) ? hi.includes(i) : i === hi;
    o += `<rect class="c-seg" data-g="${g}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${isHi ? 'var(--g)' : 'var(--bar-alt)'}"/>`;
    o += `<text x="${(x + w / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" font-size="9.5" font-weight="600" text-anchor="middle" fill="var(--ink)">${Math.round(vals[i]).toLocaleString('pt-PT')}</text>`;
    o += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 7}" font-size="10.5" text-anchor="middle" fill="var(--mut)">${esc(l.slice(0, 3))}</text>`;
    o += `<rect class="c-hit" data-g="${g}" data-title="${esc(l)}" data-rows="${esc(opt.name || 'Valor')}::${esc(eur(vals[i]))}" tabindex="0" role="button" aria-label="${esc(l + ': ' + eur(vals[i]))}" x="${(i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>`;
  });
  return o + '</svg>';
}

function _pairColumns(labels, series, colors, opt = {}) {
  const W = CHW, H = chartH(W), pl = 8, pr = 8, pt = 22, pb = 24, k = series.length, names = opt.names || [], gid = opt.id || 'p';
  const max = Math.max(...series.flat(), 1) * 1.08, bw = (W - pl - pr) / labels.length, sw = bw * .78 / k;
  let o = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(opt.aria || 'Gráfico')}">`;
  labels.forEach((l, i) => {
    const g = gid + '-' + i, x0 = pl + i * bw + bw * .11, rows = [];
    series.forEach((s_, j) => {
      const h = s_[i] / max * (H - pt - pb), x = x0 + j * sw, y = H - pb - h;
      if (h > 0) o += `<rect class="c-seg" data-g="${g}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(sw - 1.5).toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${colors[j]}"/>`;
      rows.push((names[j] || 'Valor') + '::' + eur(s_[i]));
    });
    if (opt.net) rows.push('Diferença::' + sgn(opt.net[i]));
    o += `<text x="${(x0 + bw * .39).toFixed(1)}" y="${H - 7}" font-size="10.5" text-anchor="middle" fill="var(--mut)">${esc(l)}</text>`;
    o += `<rect class="c-hit" data-g="${g}" data-title="${esc(l)}" data-rows="${esc(rows.join('||'))}" tabindex="0" role="button" aria-label="${esc(l + ': ' + rows.join(', ').replace(/::/g, ' '))}" x="${(pl + i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>`;
  });
  return o + '</svg>';
}

function hbars(rows, total) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return rows.map((r) => `<div class="bar"><div class="bar-top"><span>${esc(r[0])}</span><em>${eur(r[1])} · ${pct(r[1] / (total || 1) * 100)}</em></div><div class="t"><div style="width:${(r[1] / max * 100).toFixed(1)}%"></div></div></div>`).join('');
}

function heat(rowL, colL, vals, max) {
  const m = max || 1;
  let o = `<div class="tw"><div class="heat" style="grid-template-columns:112px repeat(${colL.length},1fr)"><div class="h"></div>` + colL.map((c) => `<div class="h">${esc(c)}</div>`).join('');
  rowL.forEach((r, i) => {
    o += `<div class="r">${esc(r)}</div>`;
    vals[i].forEach((v) => { const a = Math.min(1, v / m); o += `<div style="background:rgba(var(--heat-rgb),${(0.08 + a * .82).toFixed(2)});color:${a > .55 ? 'var(--heat-hi)' : 'var(--ink)'}">${v ? Math.round(v) : ''}</div>`; });
  });
  return o + '</div></div>';
}

function table(cols, rows, align) {
  return `<div class="tw"><table><thead><tr>${cols.map((c, i) => `<th class="${align[i] === 'n' ? 'n' : ''}">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (c && c.html !== undefined ? `<td class="${align[i] === 'n' ? 'n' : ''}">${c.html}</td>` : `<td class="${(align[i] === 'n' ? 'n ' : '') + (align[i] === 'w' ? 'w' : '')}">${esc(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function deltaBadge(cur, cmp, opt = {}) {
  const diff = r2(cur - cmp);
  const abs = Math.abs(diff);
  const invert = !!opt.invert; // para poupança: subir é bom
  let cls = 'neu';
  if (abs >= 0.5) cls = (diff > 0) ? (invert ? 'good' : 'bad') : (invert ? 'bad' : 'good');
  const pTxt = cmp > 0.5 ? ' · ' + (diff > 0 ? '+' : diff < 0 ? '−' : '') + pct(Math.abs(diff) / cmp * 100) : '';
  const arrow = diff > 0.5 ? '▲ ' : diff < -0.5 ? '▼ ' : '';
  const valTxt = opt.round ? sgn0(diff) : sgn(diff);
  return `<span class="delta ${cls}">${arrow}${valTxt}${pTxt}</span>`;
}

// ---------- Estado Global da App ----------
let CUR_D = null;
const ST = { tab: 'mensal', monthIdx: 0, cmpMode: 'prev1', acct: 'revolut', openCats: new Set() };

// Constrói séries mensais de categorias (9 heatRows + Outros e pontuais)
function getMonthlyCatSeries(D) {
  const n = D.months.length;
  const rows = D.heatRows.map((name, i) => ({ name, vals: D.heatVals[i].map(r2) }));
  const otherVals = Array.from({ length: n }, (_, m) => {
    const hs = sum(rows.map((r) => r.vals[m]));
    return Math.max(0, r2(D.spendEx[m] - hs));
  });
  rows.push({ name: 'Outros e pontuais', vals: otherVals });
  return rows;
}

function getFixedMonth(D, m) {
  const idxCasa = D.heatRows.indexOf('Casa e contas');
  const idxEdu = D.heatRows.indexOf('Educação e infância');
  const idxSub = D.heatRows.indexOf('Subscrições');
  return r2((idxCasa >= 0 ? D.heatVals[idxCasa][m] : 0) + (idxEdu >= 0 ? D.heatVals[idxEdu][m] : 0) + (idxSub >= 0 ? D.heatVals[idxSub][m] : 0));
}

function getMonthBiggest(D, m) {
  const ym = monthYM(D, m);
  const series = inferMonthSeries(D);
  const sameMonth = series.filter((x) => x.month === ym.month);
  return (D.biggest || []).filter((b) => {
    if (/crédito/i.test(b[2])) return false;
    const d = parseBiggestDate(b[0]);
    if (!d || d.month !== ym.month) return false;
    if (d.year != null) return d.year === ym.year;
    if (sameMonth.length <= 1) return true;
    return sameMonth[0].year === ym.year;
  });
}

function sumFixedCats(D, withSub) {
  const idxCasa = D.heatRows.indexOf('Casa e contas');
  const idxEdu = D.heatRows.indexOf('Educação e infância');
  const idxSub = D.heatRows.indexOf('Subscrições');
  let t = 0;
  for (let m = 0; m < D.months.length; m++) {
    t += (idxCasa >= 0 ? D.heatVals[idxCasa][m] : 0) + (idxEdu >= 0 ? D.heatVals[idxEdu][m] : 0);
    if (withSub) t += (idxSub >= 0 ? D.heatVals[idxSub][m] : 0);
  }
  return r2(t);
}
function seriesClose(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0, s = 0;
  for (let i = 0; i < a.length; i++) { d += Math.abs((a[i] || 0) - (b[i] || 0)); s += Math.abs(a[i] || 0) + Math.abs(b[i] || 0); }
  return d <= Math.max(1, s * 0.08);
}
function nosInsideFixedCats(D) {
  const N = D.nos, B = D.subs;
  if (!N || !N.m) return false;
  const idxSub = D.heatRows.indexOf('Subscrições');
  const sub = idxSub >= 0 ? D.heatVals[idxSub] : null;
  const subOnly = D.months.map((_, i) => r2(((B && B.mRevolut && B.mRevolut[i]) || 0) + ((B && B.mActivo && B.mActivo[i]) || 0)));
  const subPlus = D.months.map((_, i) => r2(subOnly[i] + (N.m[i] || 0)));
  return !!(sub && seriesClose(sub, subPlus) && !seriesClose(sub, subOnly));
}
function fixedBaseMensal(D) {
  const n = D.months.length || 1;
  const B = D.subs, N = D.nos;
  const withSub = sumFixedCats(D, true);
  const withoutSub = sumFixedCats(D, false);
  const tf = D.totalFixed || 0;
  const includesSubs = Math.abs(tf - withSub) <= Math.abs(tf - withoutSub);
  let base = includesSubs ? avg(tf || withSub, n) : avg(tf || withoutSub, n);
  if (!includesSubs && B) base += B.porMesEstimado || 0;
  if (N && !nosInsideFixedCats(D)) base += N.mediaMensal || 0;
  return r2(base);
}

function catDetailHtml(D, catName, m, cmpIdx, vals) {
  const M = D.months;
  const lines = [];
  const C = D.continente, V = D.viaverde, N = D.nos, B = D.subs;
  if (catName === 'Supermercado' && C) {
    const cRev = C.revSpend[m] || 0, cCf = (C.cfAmt && C.cfAmt[m]) || 0, cOut = C.unAmt[m] || 0;
    const cTot = r2(cRev + cCf + cOut);
    const rest = Math.max(0, r2(vals[m] - cTot));
    if (cTot > 0) lines.push(['Continente (total)', eur(cTot) + ` (${(C.revN[m] || 0) + ((C.cfN && C.cfN[m]) || 0) + (C.unN[m] || 0)} compras)`]);
    if (cRev > 0) lines.push(['  · Continente via Revolut', eur(cRev)]);
    if (cCf > 0) lines.push(['  · Continente via Coverflex', eur(cCf)]);
    if (cOut > 0) lines.push(['  · Continente via Outro cartão', eur(cOut)]);
    if (rest > 0.5) lines.push(['Outros supermercados (Mercadona, etc.)', eur(rest)]);
  } else if (catName === 'Subscrições') {
    if (N && N.m[m] > 0) lines.push(['NOS (internet e telemóvel · ActivoBank)', eur(N.m[m])]);
    if (B) {
      if (B.mRevolut[m] > 0) lines.push(['Subscrições Revolut', eur(B.mRevolut[m])]);
      if (B.mActivo[m] > 0) lines.push(['Subscrições ActivoBank', eur(B.mActivo[m])]);
      const charged = B.lista.filter((s) => s.m && s.m[m] > 0).sort((a, b) => b.m[m] - a.m[m]);
      charged.slice(0, 6).forEach((s) => lines.push([`  · ${s.curto} (${s.pag})`, eur(s.m[m])]));
    }
  } else if (catName === 'Transportes e carro' && V) {
    const vv = V.m[m] || 0;
    const rest = Math.max(0, r2(vals[m] - vv));
    if (V['t_Portagens'][m] > 0) lines.push(['Via Verde · Portagens', eur(V['t_Portagens'][m])]);
    const pk = r2((V['t_Parques de estacionamento'][m] || 0) + (V['t_Estacionamento de rua'][m] || 0));
    if (pk > 0) lines.push(['Via Verde · Parques e estacionamento', eur(pk)]);
    if (V['t_Carregamento elétrico'][m] > 0) lines.push(['Via Verde · Carregamento elétrico', eur(V['t_Carregamento elétrico'][m])]);
    if (rest > 0.5) lines.push(['Outros transportes / combustível (Revolut)', eur(rest)]);
  } else if (catName === 'Casa e contas') {
    lines.push(['Renda da casa (fixo mensal)', eur(300)]);
    lines.push(['Painéis solares (fixo mensal)', eur(50)]);
    const varCasa = Math.max(0, r2(vals[m] - 350));
    if (varCasa > 0.5) lines.push(['Água, luz, gás e outras contas', eur(varCasa)]);
  } else if (catName === 'Educação e infância') {
    lines.push(['Mensalidades escolares e atividades', eur(vals[m])]);
  } else if (catName === 'Restaurantes e cafés') {
    lines.push(['Média anual desta categoria', eur(sum(vals) / vals.length) + '/mês']);
    if (D.coverflex && D.coverflex.outM[m] > 0) lines.push(['Nota: inclui pagamentos Coverflex fora do Continente', eur(D.coverflex.outM[m]) + ' total CF']);
  } else if (catName === 'Outros e pontuais') {
    lines.push(['Inclui seguros, impostos, lazer, transferências e outros', eur(vals[m])]);
  }

  // Acrescenta movimentos relevantes da lista biggest nesse mês
  const bigM = getMonthBiggest(D, m).filter((b) => {
    const c = b[2].toLowerCase();
    if (catName === 'Outros e pontuais') return /seguro|transf|imposto|lazer|outro/.test(c);
    return c.includes(catName.toLowerCase().slice(0, 5));
  });
  bigM.forEach((b) => lines.push([`Destaque (${b[0]}): ${b[1]}`, eur(b[3])]));

  // Referência de principais comerciantes anuais da categoria
  const refMap = {
    'Compras': ['Amazon', 'IKEA', 'Decathlon'],
    'Supermercado': ['Continente', 'Mercadona'],
    'Viagens': ['Ryanair', 'Booking.com'],
    'Educação e infância': ['Casa do Povo de Tadim', 'Artesmusivi'],
    'Restaurantes e cafés': ['O Costa Rest']
  };
  const refs = (refMap[catName] || []).map((k) => D.merchants.find((x) => x[0].includes(k))).filter(Boolean);

  const maxV = Math.max(...vals, 1);
    const spark = `<div class="spark" aria-label="Evolução anual de ${esc(catName)}">${vals.map((v, i) => {
    const h = Math.max(4, Math.round((v / maxV) * 32));
    const cls = i === m ? ' cur' : (i === cmpIdx ? ' cmp' : '');
    return `<div class="spark-col${cls}" title="${esc(monthFullLabel(D, i))}: ${eur(v)}"><div class="spark-bar" style="height:${h}px"></div><span>${esc(String(monthShortLabel(D, i)).slice(0, 1))}</span></div>`;
  }).join('')}</div>`;

  return `<div class="cat-detail">
    <div><h4>Detalhe em ${esc(monthFullLabel(D, m))}</h4>
      <div class="kv-list">${lines.length ? lines.map((l) => `<div class="kv-row"><span>${esc(l[0])}</span><strong>${esc(l[1])}</strong></div>`).join('') : `<div class="kv-row"><span>Total na categoria</span><strong>${eur(vals[m])}</strong></div>`}</div>
    </div>
    ${refs.length ? `<div><h4>Principais comerciantes no ano</h4><div class="kv-list">${refs.map((r) => `<div class="kv-row"><span>${esc(r[0])} (${r[2]} pag.)</span><strong>${eur(r[1])}</strong></div>`).join('')}</div></div>` : ''}
    <div><h4>Ritmo ao longo do ano (verde = mês atual${cmpIdx >= 0 ? ', amarelo = comparado' : ''})</h4>${spark}</div>
  </div>`;
}

// ---------- Renderização: Separador 1 — MENSAL ----------
function buildMensalHtml(D) {
  const M = D.months, n = M.length, m = ST.monthIdx, mode = ST.cmpMode;
  const cmpIdx = mode === 'prev1' ? m - 1 : mode === 'prev2' ? m - 2 : -1;
  const isAvg = mode === 'avg';
  const hasCmp = isAvg || cmpIdx >= 0;
  const cmpLabel = isAvg ? 'média anual' : (cmpIdx >= 0 ? monthFullLabel(D, cmpIdx).toLowerCase() : (mode === 'prev1' ? 'sem mês anterior' : 'sem 2 meses antes'));

  const curTot = D.spendEx[m];
  const cmpTot = isAvg ? r2(D.totalEx / n) : (cmpIdx >= 0 ? D.spendEx[cmpIdx] : 0);

  const curFix = getFixedMonth(D, m);
  const curVar = Math.max(0, r2(curTot - curFix));
  const fixPct = curTot > 0 ? curFix / curTot * 100 : 0;
  const cmpFix = isAvg ? r2(sum(M.map((_, i) => getFixedMonth(D, i))) / n) : (cmpIdx >= 0 ? getFixedMonth(D, cmpIdx) : 0);

  const curCf = D.spendCoverflex[m] || 0;
  const curOwn = Math.max(0, r2(curTot - curCf));
  const cfPct = curTot > 0 ? curCf / curTot * 100 : 0;

  const savNet = r2(D.savDep[m] - D.savWd[m]);

  // Categorias ordenadas pela maior variação absoluta (ou pelo valor se não houver comparação)
  const catSeries = getMonthlyCatSeries(D);
  const catRows = catSeries.map((c) => {
    const cur = c.vals[m];
    const cmp = isAvg ? r2(sum(c.vals) / n) : (cmpIdx >= 0 ? c.vals[cmpIdx] : 0);
    const diff = hasCmp ? r2(cur - cmp) : cur;
    return { name: c.name, cur, cmp, diff, vals: c.vals };
  }).filter((c) => c.cur > 0 || (hasCmp && c.cmp > 0));
  catRows.sort((a, b) => hasCmp ? Math.abs(b.diff) - Math.abs(a.diff) : b.cur - a.cur);
  const maxAbs = Math.max(...catRows.map((c) => hasCmp ? Math.abs(c.diff) : c.cur), 1);

  // Drivers "O que explica o desvio"
  const drivers = [];
  const C = D.continente, V = D.viaverde, N = D.nos, B = D.subs;
  const addDrv = (title, sub, curV, cmpV) => {
    const d = hasCmp ? r2(curV - cmpV) : curV;
    if (Math.abs(d) >= 1) drivers.push({ title, sub, curV, cmpV, diff: d });
  };
  if (C) {
    const cArr = M.map((_, i) => r2((C.revSpend[i] || 0) + ((C.cfAmt && C.cfAmt[i]) || 0) + (C.unAmt[i] || 0)));
    const cmpV = isAvg ? r2(sum(cArr) / n) : (cmpIdx >= 0 ? cArr[cmpIdx] : 0);
    addDrv('Continente', 'Supermercado (Revolut + Coverflex + Outro)', cArr[m], cmpV);
  }
  if (V) {
    const cmpV = isAvg ? r2(sum(V.m) / n) : (cmpIdx >= 0 ? V.m[cmpIdx] : 0);
    addDrv('Via Verde', 'Portagens, parques e carregamento elétrico', V.m[m], cmpV);
  }
  if (N) {
    const cmpV = isAvg ? r2(sum(N.m) / n) : (cmpIdx >= 0 ? N.m[cmpIdx] : 0);
    addDrv('NOS (telecomunicações)', 'Fatura debitada no ActivoBank', N.m[m], cmpV);
  }
  if (B) {
    const sArr = M.map((_, i) => r2(B.mRevolut[i] + B.mActivo[i]));
    const cmpV = isAvg ? r2(sum(sArr) / n) : (cmpIdx >= 0 ? sArr[cmpIdx] : 0);
    addDrv('Subscrições (Revolut + ActivoBank)', 'Débitos mensais e renovações anuais', sArr[m], cmpV);
  }
  // Adiciona categorias não cobertas acima (Compras, Restaurantes, Casa, Educação, Viagens, Saúde, Outros)
  catRows.forEach((c) => {
    if (c.name === 'Subscrições') return;
    if (c.name === 'Supermercado' && C) {
      const cArr = M.map((_, i) => r2((C.revSpend[i] || 0) + ((C.cfAmt && C.cfAmt[i]) || 0) + (C.unAmt[i] || 0)));
      const restCur = Math.max(0, r2(c.cur - cArr[m]));
      const restCmp = isAvg ? r2(sum(M.map((_, i) => Math.max(0, r2(c.vals[i] - cArr[i])))) / n) : (cmpIdx >= 0 ? Math.max(0, r2(c.vals[cmpIdx] - cArr[cmpIdx])) : 0);
      addDrv('Outros supermercados', 'Mercadona e restantes supermercados', restCur, restCmp);
      return;
    }
    if (c.name === 'Transportes e carro' && V) {
      const restCur = Math.max(0, r2(c.cur - V.m[m]));
      const restCmp = isAvg ? r2(sum(M.map((_, i) => Math.max(0, r2(c.vals[i] - V.m[i])))) / n) : (cmpIdx >= 0 ? Math.max(0, r2(c.vals[cmpIdx] - V.m[cmpIdx])) : 0);
      addDrv('Outros transportes', 'Combustível e transportes fora da Via Verde', restCur, restCmp);
      return;
    }
    const bigNote = getMonthBiggest(D, m).find((b) => (c.name === 'Outros e pontuais' ? /seguro|transf|imposto|lazer/i.test(b[2]) : b[2].toLowerCase().includes(c.name.toLowerCase().slice(0, 5))));
    addDrv(c.name, bigNote ? `Inclui ${bigNote[1]} (${eur(bigNote[3])})` : `Categoria em ${monthFullLabel(D, m)}`, c.cur, c.cmp);
  });
  drivers.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  const topDrivers = drivers.slice(0, 5);

  // Fontes do mês
  const abParts = [['Via Verde', D.spendViaVerde[m] || 0], ['NOS', D.spendNos[m] || 0], ['Subscrições', D.spendSubsAb[m] || 0]].filter((x) => x[1] > 0);
  const srcRows = [
    ['Revolut', D.spendRev[m] || 0, 'rev', ''],
    ['ActivoBank', r2(sum(abParts.map((x) => x[1]))), 'ab', abParts.map((x) => x[0] + ' ' + eur(x[1])).join(' · ')],
    ['Coverflex', D.spendCoverflex[m] || 0, 'cf', ''],
    ['Outros cartões', D.spendOther[m] || 0, '', 'faturas Continente fora da Revolut e do Coverflex']
  ].filter((x) => x[1] > 0);

  return `
  <div class="ctrl-bar full">
    <div class="month-nav" aria-label="Selecionar mês">
      <button type="button" id="m-prev" ${m === 0 ? 'disabled' : ''} aria-label="Mês anterior">‹</button>
      <select id="month-sel" aria-label="Mês">${M.map((lbl, i) => `<option value="${i}"${i === m ? ' selected' : ''}>${esc(monthFullLabel(D, i))}</option>`).join('')}</select>
      <button type="button" id="m-next" ${m === n - 1 ? 'disabled' : ''} aria-label="Mês seguinte">›</button>
    </div>
    <div class="seg-ctrl" id="cmp-toggle" role="tablist" aria-label="Comparar com">
      <button type="button" data-cmp="prev1" class="${mode === 'prev1' ? 'on' : ''}" role="tab" aria-selected="${mode === 'prev1'}">Mês anterior</button>
      <button type="button" data-cmp="prev2" class="${mode === 'prev2' ? 'on' : ''}" role="tab" aria-selected="${mode === 'prev2'}">2 meses antes</button>
      <button type="button" data-cmp="avg" class="${mode === 'avg' ? 'on' : ''}" role="tab" aria-selected="${mode === 'avg'}">Média anual</button>
    </div>
  </div>

  ${!hasCmp ? `<div class="callout full">Em <b>${esc(monthFullLabel(D, m))}</b> não há dados de <b>${esc(mode === 'prev1' ? 'mês anterior' : '2 meses antes')}</b>. Podes comparar com a <b>Média anual</b> acima.</div>` : ''}

  <div class="metrics full">
    <div class="m">
      <div class="m-top"><span>Total gasto · ${esc(M[m])}</span>${hasCmp ? deltaBadge(curTot, cmpTot) : '<span class="delta neu">Sem base</span>'}</div>
      <b>${eur(curTot)}</b>
      <i>${hasCmp ? `vs ${eur(cmpTot)} (${esc(cmpLabel)})` : `${D.nPay[m]} pagamentos no mês`}${D.credit[m] > 0 ? ` · +${eur(D.credit[m])} crédito auto fora` : ''}</i>
    </div>
    <div class="m">
      <div class="m-top"><span>Fixos vs Variáveis</span>${hasCmp ? deltaBadge(curFix, cmpFix, { round: true }) : ''}</div>
      <b>${pct(fixPct)} fixos</b>
      <div class="split-bar" aria-hidden="true"><i style="width:${fixPct.toFixed(1)}%;background:var(--g)"></i><i style="width:${(100 - fixPct).toFixed(1)}%;background:var(--bar-alt)"></i></div>
      <div class="split-leg"><span>Fixos <strong>${eur0(curFix)}</strong></span><span>Variáveis <strong>${eur0(curVar)}</strong></span></div>
    </div>
    <div class="m">
      <div class="m-top"><span>Dinheiro próprio vs Coverflex</span><span class="delta neu">${D.nPay[m]} pag.</span></div>
      <b>${eur(curOwn)}</b>
      <div class="split-bar" aria-hidden="true"><i style="width:${(100 - cfPct).toFixed(1)}%;background:var(--g)"></i><i style="width:${cfPct.toFixed(1)}%;background:var(--cf)"></i></div>
      <div class="split-leg"><span>Próprio <strong>${pct(100 - cfPct)}</strong></span><span>Coverflex <strong>${eur(curCf)}</strong></span></div>
    </div>
    <div class="m">
      <div class="m-top"><span>Poupança em ${esc(M[m])}</span><span class="delta ${savNet >= 0 ? 'good' : 'bad'}">${savNet >= 0 ? 'Reforçou' : 'Retirou'}</span></div>
      <b>${sgn(savNet)}</b>
      <i>Saldo no fim do mês: ${eur(D.savBal[m])}</i>
    </div>
  </div>

  <div class="card">
    <div class="card-head">
      <h3>Onde gastaste mais ou menos</h3>
      <small>${hasCmp ? `Ordenado pelo maior desvio vs ${esc(cmpLabel)} · toca para detalhar` : 'Ordenado pelo valor · toca para detalhar'}</small>
    </div>
    <div class="cat-list">
      ${catRows.map((c) => {
        const isOpen = ST.openCats.has(c.name);
        const w = Math.max(4, Math.min(100, Math.round((hasCmp ? Math.abs(c.diff) : c.cur) / maxAbs * 100)));
        const barCls = !hasCmp ? 'eq' : (c.diff > 0.5 ? 'up' : c.diff < -0.5 ? 'dn' : 'eq');
        return `<div class="cat-item${isOpen ? ' open' : ''}" data-cat="${esc(c.name)}">
          <button type="button" class="cat-btn" aria-expanded="${isOpen}">
            <div class="cat-row1">
              <span class="cat-name">${ICONS.chev}<span>${esc(c.name)}</span></span>
              <span class="cat-amt">${eur(c.cur)}</span>
            </div>
            <div class="cat-row2">
              <span class="cat-cmp">${hasCmp ? `${esc(cmpLabel)}: ${eur(c.cmp)}` : `${pct(c.cur / (curTot || 1) * 100)} do mês`}</span>
              ${hasCmp ? deltaBadge(c.cur, c.cmp, { round: true }) : ''}
            </div>
            <div class="cat-bar-track"><div class="cat-bar-fill ${barCls}" style="width:${w}%"></div></div>
          </button>
          ${isOpen ? catDetailHtml(D, c.name, m, cmpIdx, c.vals) : ''}
        </div>`;
      }).join('')}
    </div>
  </div>

  <div class="card">
    <div class="card-head">
      <h3>${hasCmp ? 'O que explica o desvio' : 'Maiores gastos do mês'}</h3>
      <small>${hasCmp ? `Top 5 contributos face a ${esc(cmpLabel)}` : `Top 5 em ${esc(monthFullLabel(D, m))}`}</small>
    </div>
    <div class="drv-list">
      ${topDrivers.map((d) => `<div class="drv-item">
        <div class="drv-info">
          <div class="drv-title">${esc(d.title)}</div>
          <div class="drv-sub">${esc(d.sub)} · ${eur(d.curV)}${hasCmp ? ` (vs ${eur(d.cmpV)})` : ''}</div>
        </div>
        <div class="drv-val">${hasCmp ? deltaBadge(d.curV, d.cmpV, { round: true }) : `<strong>${eur(d.curV)}</strong>`}</div>
      </div>`).join('')}
    </div>
    <h3 style="margin:16px 0 8px">Gasto por conta em ${esc(monthFullLabel(D, m))}</h3>
    <div class="kv-list" id="gasto-conta">
      ${srcRows.map((s) => `<div class="kv-row"><span><span class="tag ${s[2]}">${esc(s[0])}</span>${s[3] ? `<br><small class="sub-lbl">${esc(s[3])}</small>` : ''}</span><strong>${eur(s[1])} · ${pct(s[1] / (curTot || 1) * 100)}</strong></div>`).join('')}
    </div>
  </div>
  `;
}

// ---------- Renderização: Separador 2 — ANUAL (YTD) ----------
function buildAnualHtml(D) {
  const M = D.months.map((_, i) => monthShortLabel(D, i)), n = D.months.length;
  const spend = D.months.map((_, i) => D.spendEx[i] + D.credit[i]);
  const totAll = sum(spend), avgM = avg(D.totalEx, n);
  const hiI = D.spendEx.indexOf(Math.max(...D.spendEx));
  const loI = D.spendEx.indexOf(Math.min(...D.spendEx));
  const fixPctY = D.totalFixed / D.totalEx * 100;
  const savNet = D.savDep.map((d, i) => r2(d - D.savWd[i])), totSav = r2(sum(savNet)), pos = savNet.filter((v) => v > 0).length;
  const hasCf = !!(D.totalCoverflex > 0), hasVv = !!(D.totalViaVerde > 0), hasNos = !!(D.totalNos > 0), hasSb = !!(D.totalSubsAb > 0);

  const ytdChart = stackedColumns(
    M,
    [D.spendRev, ...(hasCf ? [D.spendCoverflex] : []), D.spendOther, ...(hasVv ? [D.spendViaVerde] : []), ...(hasNos ? [D.spendNos] : []), ...(hasSb ? [D.spendSubsAb] : [])],
    ['var(--g)', ...(hasCf ? ['var(--cf)'] : []), 'var(--bar-alt)', ...(hasVv ? ['var(--vv)'] : []), ...(hasNos ? ['var(--nos)'] : []), ...(hasSb ? ['var(--sb)'] : [])],
    { names: ['Revolut', ...(hasCf ? ['Coverflex'] : []), 'Outro', ...(hasVv ? ['Via Verde'] : []), ...(hasNos ? ['NOS'] : []), ...(hasSb ? ['Subs ActivoBank'] : [])], avgLine: avgM, openMonth: true, aria: 'Evolução mensal de gastos com média anual', id: 'ytd' }
  );

  return `
  <div class="sec-head full"><h2>Resumo Anual (YTD)</h2><span class="sub-lbl">${esc(periodLabel(D))} · sem crédito auto</span></div>
  <div class="metrics full">
    <div class="m"><span>Total acumulado</span><b>${eur(D.totalEx)}</b><i>com crédito auto: ${eur(totAll)}</i></div>
    <div class="m"><span>Média mensal</span><b>${eur(avgM)}</b><i>${n} meses (${esc(periodLabel(D))})</i></div>
    <div class="m"><span>Melhor / Pior mês</span><b>${eur0(D.spendEx[loI])} / ${eur0(D.spendEx[hiI])}</b><i>mín. ${esc(M[loI])} · máx. ${esc(M[hiI])}</i></div>
    <div class="m"><span>Fixos vs Variáveis</span><b>${pct(fixPctY)} fixos</b><i>${eur(D.totalFixed)} fixos · ${eur(D.totalEx - D.totalFixed)} variáveis</i></div>
  </div>

  <div class="card full">
    <div class="card-head"><h3>Evolução mês a mês</h3><small>Toca numa barra para abrir esse mês no separador Mensal</small></div>
    ${ytdChart}
    <div class="legend">
      <span><i style="background:transparent;border-top:2px dashed var(--mut);height:0;border-radius:0;width:14px"></i>Média (${eur0(avgM)})</span>
      <span><i style="background:var(--g)"></i>Revolut</span>
      ${hasCf ? '<span><i style="background:var(--cf)"></i>Coverflex</span>' : ''}
      <span><i style="background:var(--bar-alt)"></i>Outro</span>
      ${hasVv ? '<span><i style="background:var(--vv)"></i>Via Verde</span>' : ''}
      ${hasNos ? '<span><i style="background:var(--nos)"></i>NOS</span>' : ''}
      ${hasSb ? '<span><i style="background:var(--sb)"></i>Subs ActivoBank</span>' : ''}
    </div>
  </div>

  <div class="card">
    <div class="card-head"><h3>Peso por categoria</h3><small>Sobre ${eur(D.totalEx)}</small></div>
    ${hbars(D.cats, D.totalEx)}
  </div>

  <div class="card">
    <div class="card-head"><h3>Top comerciantes do ano</h3><small>Maiores destinos de gasto</small></div>
    ${table(['Comerciante', 'Total', 'Pag.', 'Média'], D.merchants.slice(0, 14).map((x) => [x[0], eur(x[1]), String(x[2]), eur(avg(x[1], x[2]))]), ['w', 'n', 'n', 'n'])}
  </div>

  <div class="card">
    <div class="card-head"><h3>Poupança (Boosted / Cash Funds)</h3><small>Líquido ${sgn(totSav)} · reforçou ${pos}/${n} meses</small></div>
    ${stackedColumns(M, [savNet.map((v) => Math.max(v, 0)), savNet.map((v) => Math.max(-v, 0))], ['var(--g)', 'var(--warn)'], { names: ['Reforçou', 'Retirou'], signed: savNet, aria: 'Poupança líquida por mês', id: 'poup' })}
    <div class="legend"><span><i style="background:var(--g)"></i>Reforçou</span><span><i style="background:var(--warn)"></i>Retirou mais do que depositou</span></div>
    <p class="note" style="margin-top:10px">${(() => { const p = savingsPlan(D); return `<b>Meta 25 000 € até dez 2027:</b> ${pct(p.pctDone)} concluído, faltam ${eur(p.falta)} (${eur(p.need)}/mês). Ver o plano em <a href="#" data-goto="poupar">Poupar</a>.`; })()}</p>
    <p class="note" style="margin-top:6px">${esc(D.savNote)}</p>
  </div>

  <div class="card">
    <div class="card-head"><h3>Saldo e movimentos de poupança</h3><small>Saldo atual: ${eur(D.savBal[n - 1])}</small></div>
    ${table(['Mês', 'Reforçou?', 'Líquido', 'Saldo'], M.map((m, i) => [m, { html: savNet[i] > 0 ? '<span class="yes">Sim</span>' : '<span class="no">Não</span>' }, sgn(savNet[i]), eur(D.savBal[i])]), ['', '', 'n', 'n'])}
  </div>
  `;
}

// ---------- Renderização: Separador 3 — FIXOS E SUBSCRIÇÕES ----------
function buildFixosHtml(D) {
  const M = D.months.map((_, i) => monthShortLabel(D, i)), n = D.months.length, B = D.subs, N = D.nos;
  const mo3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const baseMensal = fixedBaseMensal(D);
  const rangeLbl = periodLabel(D);

  let subsHtml = '';
  if (B) {
    const L = B.lista;
    const ativas = L.filter((s) => s.estado !== 'terminada');
    const fim = L.filter((s) => s.estado === 'terminada');
    const pend = B.pendentes || [];
    const ordem = (a, b) => (a.pag === b.pag ? 0 : a.pag === 'Revolut' ? -1 : 1);
    const sub2 = (t) => '<br><span style="color:var(--mut);font-size:11px">' + esc(t) + '</span>';
    const tagPag = (p) => `<span class="tag ${p === 'Revolut' ? 'rev' : 'ab'}">${esc(p)}</span>`;
    const who = (s, extra) => ({ html: esc(s.curto) + (s.estado === 'confirmar' || s.pendente ? ' *' : '') + ' ' + tagPag(s.pag) + sub2(extra) });
    const money = (s) => ({ html: eur(s.precoAtual) + sub2(s.freq === 'anual' ? 'por ano' : 'por mês') });
    const rowA = (s) => [who(s, 'dia ' + s.dia + (s.viaApple ? ' · via Apple' : '')), money(s), eur(s.total)];
    const pendRows = pend.map((p) => [who(Object.assign({ pendente: true }, p), 'dia ' + p.dia + ' · entra em dezembro'), { html: eur(p.valor) + sub2('por mês') }, eur(0)]);

    subsHtml = `
    <div class="card">
      <div class="card-head"><h3>Subscrições ativas (${B.nAtivas})</h3><small>${eur(B.porMesEstimado)}/mês · Revolut ${eur(B.porMesRevolut)} + ActivoBank ${eur(B.porMesActivo)}</small></div>
      ${table(['Subscrição', 'Valor', 'Gasto YTD'], [...ativas.slice().sort(ordem).map(rowA), ...pendRows], ['w', 'n', 'n'])}
      <p class="note" style="margin-top:10px">${esc(B.notaAtivas || '')}</p>
    </div>

    <div class="card">
      <div class="card-head"><h3>Subscrições por mês</h3><small>Total ${esc(rangeLbl)}: ${eur(B.total)} (${B.nPagamentos} pag.)</small></div>
      ${stackedColumns(M, [B.mRevolut, B.mActivo], ['var(--g)', 'var(--sb)'], { names: ['Revolut', 'ActivoBank'], aria: 'Subscrições por mês', id: 'sbm' })}
      <div class="legend"><span><i style="background:var(--g)"></i>Revolut (${eur(B.totalRevolut)})</span><span><i style="background:var(--sb)"></i>ActivoBank (${eur(B.totalActivo)})</span></div>
    </div>`;
  }

  let nosHtml = '';
  if (N) {
    const hiN = N.m.indexOf(Math.max(...N.m)), loN = N.m.indexOf(Math.min(...N.m)), pd = N.porDebitar && N.porDebitar[0];
    nosHtml = `
    <div class="card">
      <div class="card-head"><h3>NOS: internet e telemóvel</h3><small>Dia ${N.diaDebito} · ActivoBank · variação ${sgn(N.variacao)}</small></div>
      ${columns(M, N.m, hiN, { aria: 'NOS por mês', id: 'nosm', name: 'NOS' })}
      <p class="note" style="margin-top:10px">Total ${esc(rangeLbl)}: <b>${eur(N.total)}</b> · Média por mês: <b>${eur(N.mediaMensal)}</b> (mediana ${eur(N.mediana)}). Máx. ${esc(M[hiN])} (${eur(N.m[hiN])}), mín. ${esc(M[loN])} (${eur(N.m[loN])}).${pd ? ` Fatura de ${esc(pd.mesFatura)} (${eur(pd.valor)}) debita a ${esc(pd.debito ? pd.debito.slice(8,10)+"/"+pd.debito.slice(5,7)+"/"+pd.debito.slice(0,4) : "")}.` : ''}</p>
    </div>`;
  }

  const endBlock = B ? (() => {
    const fim = B.lista.filter((s) => s.estado === 'terminada');
    return `<div class="card full">
      <div class="card-head"><h3>Canceladas recentemente e pendentes</h3><small>${fim.length} terminadas</small></div>
      ${table(['Serviço', 'Período', 'Valor', 'Gasto YTD'], fim.map((s) => [s.curto + ' (' + s.pag + ')', mo3[Number(s.primeiroMes.slice(5)) - 1] + '–' + mo3[Number(s.ultimoMes.slice(5)) - 1], eur(s.precoAtual) + (s.freq === 'anual' ? '/ano' : '/mês'), eur(s.total)]), ['w', '', 'n', 'n'])}
      <p class="note" style="margin-top:10px">${esc(B.aviso || '')}</p>
    </div>`;
  })() : '';

  return `
  <div class="sec-head full"><h2>Fixos e Subscrições</h2><span class="sub-lbl">Compromissos mensais, NOS e subscrições ativas</span></div>
  <div class="metrics full">
    <div class="m"><span>Custo fixo base / mês</span><b>${eur(baseMensal)}</b><i>anualizado: ${eur(baseMensal * 12)}/ano</i></div>
    ${B ? `<div class="m"><span>Subscrições ativas</span><b>${eur(B.porMesEstimado)}/mês</b><i>${B.nAtivas} ativas (mensais ${eur(B.mensalAtivo)} + anuais ${eur(B.anualMensalizado)})</i></div>` : ''}
    ${N ? `<div class="m"><span>NOS · média por mês</span><b>${eur(N.mediaMensal)}</b><i>Total ${esc(rangeLbl)} ${eur(N.total)} · Dia ${N.diaDebito}</i></div>` : ''}
    ${B ? `<div class="m"><span>Já gasto em subscrições</span><b>${eur(B.total)}</b><i>Revolut ${eur(B.totalRevolut)} + ActivoBank ${eur(B.totalActivo)}</i></div>` : ''}
  </div>

  ${subsHtml}
  ${nosHtml}

  <div class="card">
    <div class="card-head"><h3>Pagamentos fixos e recorrentes</h3><small>Casa, educação e contratos</small></div>
    ${table(['Pagamento', 'Valor típico', 'Meses', 'Total'], D.recurring, ['w', 'n', 'n', 'n'])}
  </div>

  ${endBlock}
  `;
}

// ---------- Renderização: Separador 4 — CONTAS E SERVIÇOS ----------
function buildContasHtml(D) {
  const M = D.months.map((_, i) => monthShortLabel(D, i)), n = D.months.length, acct = ST.acct;
  const hasCf = !!(D.totalCoverflex > 0), hasVv = !!(D.totalViaVerde > 0), hasNos = !!(D.totalNos > 0), hasSb = !!(D.totalSubsAb > 0);

  let body = '';
  if (acct === 'revolut') {
    const revN = sum(D.nPayRev || D.nPay), recTot = r2(sum(D.fromPeople)), topTot = r2(sum(D.selfTopup));
    body = `
    <div class="metrics full">
      <div class="m"><span>Total Revolut (sem crédito)</span><b>${eur(D.totalRev)}</b><i>${revN} pagamentos em ${n} meses</i></div>
      <div class="m"><span>Média mensal Revolut</span><b>${eur(D.totalRev / n)}</b><i>${pct(D.totalRev / D.totalEx * 100)} do gasto global</i></div>
      <div class="m"><span>Recebido de pessoas</span><b>${eur(recTot)}</b><i>transferências recebidas</i></div>
      <div class="m"><span>Carregamentos próprios</span><b>${eur(topTot)}</b><i>não contam como gasto</i></div>
    </div>
    <div class="card full">
      <div class="card-head"><h3>Detalhe mensal por conta</h3><small>Total = Revolut + Coverflex + Outro + Via Verde + NOS + Subs ActivoBank</small></div>
      ${table(
        ['Mês', 'Total', 'Revolut', ...(hasCf ? ['Coverflex'] : []), 'Outro', ...(hasVv ? ['Via Verde'] : []), ...(hasNos ? ['NOS'] : []), ...(hasSb ? ['Subs ActivoBank'] : []), 'Pag.'],
        M.map((m, i) => [m, eur(D.spendEx[i]), eur(D.spendRev[i]), ...(hasCf ? [eur(D.spendCoverflex[i])] : []), eur(D.spendOther[i]), ...(hasVv ? [eur(D.spendViaVerde[i])] : []), ...(hasNos ? [eur(D.spendNos[i])] : []), ...(hasSb ? [eur(D.spendSubsAb[i])] : []), String(D.nPay[i])]),
        ['', 'n', 'n', ...(hasCf ? ['n'] : []), 'n', ...(hasVv ? ['n'] : []), ...(hasNos ? ['n'] : []), ...(hasSb ? ['n'] : []), 'n']
      )}
      <p class="note" style="margin-top:10px">${esc(D.creditNote)}</p>
    </div>`;
  } else if (acct === 'coverflex' && D.coverflex) {
    const F = D.coverflex, net = M.map((_, i) => r2(F.inM[i] - F.outM[i]));
    const dec = F.dec;
    const decHtml = (dec && (dec.inAmt || dec.outAmt || (dec.items && dec.items.length))) ? (() => {
      const rows = (dec.items || []).map((r) => {
        const [y, mm, dd] = r[0].split('-');
        return [dd + '/' + mm, r[1] + (r[3] === 'in' ? ' (carregamento)' : ''), r[3] === 'in' ? sgn(r[2]) : eur(r[2])];
      });
      return `<div class="card">
        <div class="card-head"><h3>${esc(dec.title || 'Mês em curso')}</h3><small>Fora dos totais ${esc(periodLabel(D))} · já incluído no saldo atual</small></div>
        ${table(['Data', 'Movimento', 'Valor'], rows, ['', 'w', 'n'])}
      </div>`;
    })() : '';
    body = `
    <div class="metrics full">
      <div class="m"><span>Entrou (subsídio)</span><b>${eur(F.inTotal)}</b><i>${F.inCount} carregamentos (não é gasto)</i></div>
      <div class="m"><span>Saiu (despesas)</span><b>${eur(F.outTotal)}</b><i>${F.outCount} pagamentos, média ${eur(avg(F.outTotal, F.outCount))}</i></div>
      <div class="m"><span>Saldo atual</span><b>${eur(F.balance)}</b><i>o que o Coverflex mostra</i></div>
      <div class="m"><span>Já nas faturas Continente</span><b>${eur(F.matTotal)}</b><i>${F.matCount} pagamentos, contam 1 vez</i></div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Entrou vs Saiu por mês</h3><small>Diferença ${esc(periodLabel(D))}: ${sgn(r2(F.inTotal - F.outTotal))}</small></div>
      ${pairColumns(M, [F.inM, F.outM], ['var(--g)', 'var(--cf)'], { names: ['Entrou', 'Saiu'], net, aria: 'Coverflex entrou e saiu por mês', id: 'cfm' })}
      <div class="legend"><span><i style="background:var(--g)"></i>Entrou</span><span><i style="background:var(--cf)"></i>Saiu</span></div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Onde foi o dinheiro</h3><small>Categorias e top comerciantes Coverflex</small></div>
      ${hbars(F.cats, F.outTotal)}
      <div style="margin-top:12px">${table(['Comerciante', 'Total', 'Pag.'], F.merchants.slice(0, 6).map((x) => [x[0], eur(x[1]), String(x[2])]), ['w', 'n', 'n'])}</div>
    </div>
    ${decHtml}
    <div class="card">
      <div class="card-head"><h3>Cruzamento Continente</h3><small>Sem duplicação</small></div>
      ${stackedColumns(M, [F.matM, F.unM], ['var(--bar-alt)', 'var(--cf)'], { names: ['Com fatura Continente', 'Sem fatura'], aria: 'Coverflex com e sem fatura', id: 'cfx' })}
      <div class="legend"><span><i style="background:var(--bar-alt)"></i>Com fatura Continente (${eur(F.matTotal)})</span><span><i style="background:var(--cf)"></i>Sem fatura (${eur(F.unTotal)})</span></div>
    </div>`;
  } else if (acct === 'continente' && D.continente) {
    const C = D.continente, rt = r2(sum(C.revSpend)), rn = sum(C.revN), cf = C.cfAmt || M.map(() => 0), cfN = C.cfN || M.map(() => 0), cfA = r2(sum(cf)), cfC = sum(cfN), unN = sum(C.unN), unA = r2(sum(C.unAmt));
    const totM = C.revSpend.map((v, i) => r2(v + cf[i] + (C.unAmt[i] || 0)));
    const grand = r2(rt + cfA + unA), cT = r2(sum(C.catsTot.map((c) => c[1])));
    body = `
    <div class="metrics full">
      <div class="m"><span>Total Continente</span><b>${eur(grand)}</b><i>Revolut + Coverflex + Outro</i></div>
      <div class="m"><span>Revolut</span><b>${eur(rt)}</b><i>${rn} compras, média ${eur(avg(rt, rn))}</i></div>
      <div class="m"><span>Coverflex</span><b>${eur(cfA)}</b><i>${cfC} pagamentos (cartão refeição)</i></div>
      <div class="m"><span>Outro cartão</span><b>${eur(unA)}</b><i>${unN} faturas (entra nos totais)</i></div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Continente por mês</h3><small>Por meio de pagamento</small></div>
      ${stackedColumns(M, [C.revSpend, cf, C.unAmt], ['var(--g)', 'var(--cf)', 'var(--bar-alt)'], { names: ['Revolut', 'Coverflex', 'Outro'], aria: 'Continente por mês', id: 'cnt' })}
      <div class="legend"><span><i style="background:var(--g)"></i>Revolut</span><span><i style="background:var(--cf)"></i>Coverflex</span><span><i style="background:var(--bar-alt)"></i>Outro</span></div>
    </div>
    <div class="card">
      <div class="card-head"><h3>O que se compra</h3><small>Pelas faturas detalhadas (${eur(cT)})</small></div>
      ${hbars(C.catsTot, cT)}
    </div>
    <div class="card full">
      <div class="card-head"><h3>Tabela mensal Continente</h3><small>Faturas cruzadas sem duplicar</small></div>
      ${table(['Mês', 'Revolut', 'Coverflex', 'Outro', 'Total', 'Nº'], M.map((m, i) => [m, eur(C.revSpend[i]), eur(cf[i]), eur(C.unAmt[i]), eur(totM[i]), String(C.revN[i] + cfN[i] + C.unN[i])]), ['', 'n', 'n', 'n', 'n', 'n'])}
    </div>`;
  } else if (acct === 'viaverde' && D.viaverde) {
    const V = D.viaverde, tp = V.porTipo, pk = tp['Parques de estacionamento'] + tp['Estacionamento de rua'];
    const pkM = M.map((_, i) => r2(V['t_Parques de estacionamento'][i] + V['t_Estacionamento de rua'][i]));
    const sp = V.setembro, pd = V.pendente;
    body = `
    <div class="metrics full">
      <div class="m"><span>Total ${esc(periodLabel(D))}</span><b>${eur(V.total)}</b><i>${V.nLinhas} passagens, parques e carregamentos</i></div>
      <div class="m"><span>Média por mês</span><b>${eur(V.mediaMensal)}</b><i>${n} meses, mês do débito (ActivoBank)</i></div>
      <div class="m"><span>Portagens</span><b>${eur(tp['Portagens'])}</b><i>${pct(tp['Portagens'] / V.total * 100)} do total</i></div>
      <div class="m"><span>Carregamento elétrico</span><b>${eur(tp['Carregamento elétrico'])}</b><i>${pct(tp['Carregamento elétrico'] / V.total * 100)} (${V.debitosDiretos} débitos diretos)</i></div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Via Verde por mês e por tipo</h3><small>Débito no ActivoBank</small></div>
      ${stackedColumns(M, [V['t_Portagens'], pkM, V['t_Carregamento elétrico']], ['var(--vv)', 'var(--bar-alt)', 'var(--g)'], { names: ['Portagens', 'Parques e estacionamento', 'Carregamento elétrico'], aria: 'Via Verde por mês', id: 'vvm' })}
      <div class="legend"><span><i style="background:var(--vv)"></i>Portagens</span><span><i style="background:var(--bar-alt)"></i>Parques</span><span><i style="background:var(--g)"></i>Carregamento elétrico</span></div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Portagens mais frequentes</h3><small>Ida e volta juntas</small></div>
      ${table(['Lanço', 'Vezes', 'Total', 'Cada'], V.lancos.slice(0, 6).map((l) => [l.lanco, String(l.n), eur(l.total), eur(avg(l.total, l.n))]), ['w', 'n', 'n', 'n'])}
    </div>
    <div class="card">
      <div class="card-head"><h3>Tabela mensal Via Verde</h3><small>Coincide com extrato ActivoBank</small></div>
      ${table(['Mês', 'Total', 'Portagens', 'Parques', 'Carreg.'], M.map((m, i) => [m, eur(V.m[i]), eur(V['t_Portagens'][i]), eur(pkM[i]), eur(V['t_Carregamento elétrico'][i])]), ['', 'n', 'n', 'n', 'n'])}
    </div>
    <div class="card">
      <div class="card-head"><h3>Parques e nota de setembro</h3><small>Regularização sem duplicar</small></div>
      ${table(['Parque', 'Vezes', 'Total'], V.parques.slice(0, 5).map((p) => [p.parque, String(p.n), eur(p.total)]), ['w', 'n', 'n'])}
      <p class="note" style="margin-top:10px"><b>Pagamento falhado em setembro:</b> a 7/09 o cartão foi inibido; a Via Verde acumulou ${sp.linhasRegularizadas} passagens (${eur(sp.valorLinhas)}) e debitou uma única vez a 14/09 (${eur(sp.debitoBanco)} com parque). Setembro fica em ${eur(sp.total)}.${pd && pd.n ? ` Dezembro por debitar: ${eur(pd.total)} (${pd.n} linha).`: ''}</p>
    </div>`;
  }

  return `
  <div class="sec-head full"><h2>Contas e Serviços</h2><span class="sub-lbl">Detalhe operacional por origem</span></div>
  <div class="seg-ctrl wide-seg full" id="acct-toggle" role="tablist" aria-label="Escolher conta ou serviço">
    <button type="button" data-acct="revolut" class="${acct === 'revolut' ? 'on' : ''}" role="tab" aria-selected="${acct === 'revolut'}">Revolut</button>
    <button type="button" data-acct="coverflex" class="${acct === 'coverflex' ? 'on' : ''}" role="tab" aria-selected="${acct === 'coverflex'}">Coverflex</button>
    <button type="button" data-acct="continente" class="${acct === 'continente' ? 'on' : ''}" role="tab" aria-selected="${acct === 'continente'}">Continente</button>
    <button type="button" data-acct="viaverde" class="${acct === 'viaverde' ? 'on' : ''}" role="tab" aria-selected="${acct === 'viaverde'}">Via Verde</button>
  </div>
  ${body}
  `;
}

// ---------- Plano de poupança (meta 25 000 € em dez 2027) ----------
const SAV_GOAL = 25000, SAV_GOAL_Y = 2027, SAV_GOAL_M = 11, SAV_BASE = 1000;
function savingsPlan(D) {
  const M = D.months, n = M.length, last = monthYM(D, n - 1);
  const left = Math.max(1, (SAV_GOAL_Y - last.year) * 12 + (SAV_GOAL_M - last.month));
  const net = M.map((_, i) => r2(D.savDep[i] - D.savWd[i]));
  const bal = D.savBal[n - 1], falta = Math.max(0, r2(SAV_GOAL - bal)), need = r2(falta / left);
  const ci = (D.credit || []).findIndex((v) => v > 0);
  let st = ci >= 0 && ci < n - 1 ? ci + 1 : Math.max(0, n - 5);
  const stable = net.slice(st), recent = r2(sum(stable) / stable.length);
  const opening = r2(D.savBal[0] - net[0]), yearAvg = r2((bal - opening) / n);
  const projRecent = r2(bal + recent * left), projYear = r2(bal + yearAvg * left), projBase = r2(bal + SAV_BASE * left);
  const ratio = recent / (need || 1);
  const verdict = ratio >= 1 ? ['good', 'No caminho certo'] : ratio >= 0.75 ? ['warn', 'Ligeiramente atrasado'] : ['bad', 'Fora do caminho'];
  const wdStable = r2(sum(D.savWd.slice(st))), depStable = r2(sum(D.savDep.slice(st)));
  return { n, left, net, bal, falta, need, st, recent, opening, yearAvg, projRecent, projYear, projBase, verdict, wdStable, depStable, pctDone: bal / SAV_GOAL * 100, ci };
}
function _planChart(D, p) {
  const W = CHW, H = chartH(W) + 20, pl = 8, pr = 8, pt = 24, pb = 26, tot = p.n + p.left, bw = (W - pl - pr) / tot;
  const max = SAV_GOAL * 1.08, Y = (v) => H - pb - (v / max) * (H - pt - pb), X = (i) => pl + i * bw + bw / 2;
  const mo = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const start = monthYM(D, 0);
  let o = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="Saldo de poupança e trajetória até 25 000 €">`;
  o += `<line x1="${pl}" x2="${W - pr}" y1="${Y(SAV_GOAL).toFixed(1)}" y2="${Y(SAV_GOAL).toFixed(1)}" stroke="var(--good)" stroke-width="1" stroke-dasharray="2 3" opacity=".6"/>`;
  o += `<text x="${pl + 2}" y="${(Y(SAV_GOAL) - 4).toFixed(1)}" font-size="9.5" font-weight="700" fill="var(--good)">Meta 25 000 €</text>`;
  for (let i = 0; i < p.n; i++) {
    const v = D.savBal[i], x = pl + i * bw + bw * .15, w = bw * .7, ex = p.ci >= 0 && i >= p.ci - 2 && i <= p.ci;
    o += `<rect class="c-seg" data-g="pl-${i}" x="${x.toFixed(1)}" y="${Y(v).toFixed(1)}" width="${w.toFixed(1)}" height="${(H - pb - Y(v)).toFixed(1)}" rx="2" fill="${ex ? 'var(--credit)' : 'var(--g)'}"/>`;
    o += `<rect class="c-hit" data-g="pl-${i}" data-title="${esc(monthFullLabel(D, i))}" data-rows="${esc('Reforçado::' + eur(D.savDep[i]) + '||Levantado::' + eur(D.savWd[i]) + '||Líquido::' + sgn(p.net[i]) + '||Saldo::' + eur(v))}" tabindex="0" role="button" x="${(pl + i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>`;
  }
  const x0 = X(p.n - 1), y0 = Y(p.bal), x1 = X(tot - 1);
  o += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${Y(SAV_GOAL).toFixed(1)}" stroke="var(--good)" stroke-width="2.2" stroke-dasharray="6 4"/>`;
  o += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${Y(p.projBase).toFixed(1)}" stroke="var(--cf)" stroke-width="1.6" stroke-dasharray="3 3"/>`;
  o += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${Y(p.projRecent).toFixed(1)}" stroke="var(--bad)" stroke-width="1.6" stroke-dasharray="3 3"/>`;
  const yearMarks = [];
  for (let i = 0; i < tot; i++) {
    const ym = addMonths(start, i);
    if (tot > 16 && i % 2 && i !== tot - 1) { if (ym.month === 0 || i === 0) yearMarks.push([i, ym.year]); continue; }
    o += `<text x="${X(i).toFixed(1)}" y="${H - 11}" font-size="9.5" text-anchor="middle" fill="${i < p.n ? 'var(--mut)' : 'var(--line2)'}">${mo[ym.month]}</text>`;
    if (ym.month === 0 || i === 0) yearMarks.push([i, ym.year]);
  }
  yearMarks.forEach(([i, year]) => {
    o += `<text x="${X(i).toFixed(1)}" y="${H - 1}" font-size="8.5" fill="var(--mut)">${year}</text>`;
  });
  return o + '</svg>';
}
function buildPlanoHtml(D) {
  const p = savingsPlan(D), M = D.months, v = p.verdict;
  const stLbl = M[p.st] + '–' + M[p.n - 1];
  const gapR = r2(p.projRecent - SAV_GOAL), gapB = r2(p.projBase - SAV_GOAL), extra = r2(p.need - SAV_BASE);
  const noWd = r2(p.bal + p.wdStable);
  return `<div class="card full plano" id="plano-poupanca">
    <div class="card-head"><h3>Plano de Poupança · Meta 25 000 € até dezembro de 2027</h3><span class="delta ${v[0] === 'warn' ? 'neu' : v[0]}" id="plano-veredito" style="${v[0] === 'warn' ? 'background:#fef3c7;color:#b45309;border-color:#fde68a' : ''}">${v[0] === 'good' ? '✓' : '!'} ${esc(v[1])}</span></div>
    <div class="split-bar" style="height:12px" aria-hidden="true"><i style="width:${Math.min(100, p.pctDone).toFixed(1)}%;background:var(--g)"></i></div>
    <div class="split-leg" style="margin-bottom:12px"><span>Saldo <strong>${eur(p.bal)}</strong> (${pct(p.pctDone)})</span><span>Faltam <strong>${eur(p.falta)}</strong> em ${p.left} meses</span></div>
    <div class="metrics">
      <div class="m"><span>Reforço líquido necessário</span><b>${eur(p.need)}/mês</b><i>${p.left} meses até dez 2027 (atualiza-se sozinho)</i></div>
      <div class="m"><span>Ritmo recente (${esc(stLbl)})</span><b>${sgn(p.recent)}/mês</b><i>líquido médio após o crédito auto</i></div>
      <div class="m"><span>Ritmo médio do ano</span><b>${sgn(p.yearAvg)}/mês</b><i>(saldo atual − saldo inicial ${eur(p.opening)}) / ${p.n} meses</i></div>
      <div class="m"><span>Projeção dez 2027 (ritmo recente)</span><b>${eur(p.projRecent)}</b><i>desvio ${sgn(gapR)} face à meta · ao ritmo do ano: ${eur(p.projYear)}</i></div>
    </div>
  </div>
  <div class="card">
    <div class="card-head"><h3>Saldo e trajetória até 25 000 €</h3><small>Barras = saldo no fim do mês</small></div>
    ${chartWrap(_planChart, [D, p])}
    <div class="legend"><span><i style="background:var(--g)"></i>Saldo</span><span><i style="background:var(--credit)"></i>Abr–jun: crédito auto</span><span><i style="background:var(--good)"></i>Necessário</span><span><i style="background:var(--cf)"></i>Só 1 000 €/mês</span><span><i style="background:var(--bad)"></i>Ritmo recente</span></div>
  </div>
  <div class="card">
    <div class="card-head"><h3>Plano prático</h3><small>Como chegar aos 25 000 €</small></div>
    <div class="drv-list">
      <div class="drv-item"><div class="drv-info"><div class="drv-title">Cenário 1 · Só os 1 000 €/mês, sem levantar</div><div class="drv-sub">${eur(p.bal)} + ${p.left} × 1 000 € = ${eur(p.projBase)} em dez 2027</div></div><div class="drv-val"><span class="delta ${gapB >= 0 ? 'good' : 'bad'}">${sgn(gapB)}</span></div></div>
      <div class="drv-item"><div class="drv-info"><div class="drv-title">Cenário 2 · Ritmo necessário: ${eur0(p.need)}/mês líquidos</div><div class="drv-sub">Manter os 1 000 €/mês intocáveis + ${eur0(extra)}/mês extra (≈ ${eur0(extra * p.left)} no total), por exemplo canalizando subsídios de férias e Natal ou cortes nos variáveis</div></div><div class="drv-val"><span class="delta good">Meta</span></div></div>
      <div class="drv-item"><div class="drv-info"><div class="drv-title">O «furo» dos levantamentos (${esc(stLbl)})</div><div class="drv-sub">Reforçado ${eur(p.depStable)}, levantado ${eur(p.wdStable)}. Sem essas retiradas, o saldo seria ${eur(noWd)} em vez de ${eur(p.bal)}.</div></div><div class="drv-val"><span class="delta bad">−${eur0(p.wdStable)}</span></div></div>
    </div>
  </div>
  <div class="card full">
    <div class="card-head"><h3>Reforçado vs Levantado</h3><small>* abr–jun: movimentação extraordinária do crédito auto</small></div>
    ${table(['Mês', 'Reforçado', 'Levantado', 'Líquido', 'Saldo'], M.map((m, i) => [m + (p.ci >= 0 && i >= p.ci - 2 && i <= p.ci ? ' *' : ''), eur(D.savDep[i]), eur(D.savWd[i]), { html: `<span class="${p.net[i] >= 0 ? 'yes' : 'no'}">${sgn(p.net[i])}</span>` }, eur(D.savBal[i])]), ['', 'n', 'n', 'n', 'n'])}
  </div>`;
}

// ---------- Renderização: Separador 5 — ONDE POUPAR ----------
function trendWindow(n) {
  if (n >= 6) return { last: 3, prevEnd: n - 3 };
  if (n >= 4) return { last: 2, prevEnd: n - 2 };
  if (n >= 2) return { last: 1, prevEnd: n - 1 };
  return null;
}
function buildPouparHtml(D) {
  const V = D.save, M = D.months, n = M.length;
  const tw = trendWindow(n);
  const trends = tw ? D.heatRows.map((name, i) => {
    const vals = D.heatVals[i];
    const last3 = avg(sum(vals.slice(-tw.last)), tw.last);
    const prev = avg(sum(vals.slice(0, tw.prevEnd)), tw.prevEnd);
    return { name, last3: r2(last3), prev: r2(prev), diff: r2(last3 - prev) };
  }).sort((a, b) => b.diff - a.diff) : [];
  const trendHead = tw
    ? (`Média ${esc(monthShortLabel(D, n - tw.last))}–${esc(monthShortLabel(D, n - 1))} vs ${esc(monthShortLabel(D, 0))}–${esc(monthShortLabel(D, tw.prevEnd - 1))}`)
    : 'Ainda não há meses suficientes para comparar tendências';

  const weTot = D.wdSpend[5] + D.wdSpend[6], cardTot = sum(D.wdSpend), wePct = weTot / (cardTot || 1) * 100;

  return `
  <div class="sec-head full"><h2>Onde Poupar</h2><span class="sub-lbl">Meta de poupança, tendências e margem de corte</span></div>
  ${buildPlanoHtml(D)}
  ${V ? `<div class="metrics full">
    <div class="m"><span>Potencial anual estimado</span><b>${eur(V.total)}</b><i>soma de hipóteses realistas</i></div>
    <div class="m"><span>Fácil (cortes diretos)</span><b>${eur(V.easy)}</b><i>${V.items.filter((i) => i.kind === 'fácil').length} subscrições ou alugueres</i></div>
    <div class="m"><span>Hábitos (teto mensal)</span><b>${eur(V.habit)}</b><i>${V.items.filter((i) => i.kind === 'hábitos').length} ajustes de ritmo</i></div>
    <div class="m"><span>Por mês, se avançar tudo</span><b>${eur(V.total / 12)}</b><i>família de 4, ${esc(periodLabel(D))}</i></div>
  </div>` : ''}

  <div class="card">
    <div class="card-head"><h3>${tw && tw.last === 3 ? 'Tendências dos últimos 3 meses' : 'Tendências recentes'}</h3><small>${trendHead}</small></div>
    <div class="drv-list">
      ${trends.length ? trends.slice(0, 6).map((t) => `<div class="drv-item">
        <div class="drv-info"><div class="drv-title">${esc(t.name)}</div><div class="drv-sub">${eur(t.last3)}/mês (antes ${eur(t.prev)}/mês)</div></div>
        <div class="drv-val">${deltaBadge(t.last3, t.prev, { round: true })}</div>
      </div>`).join('') : '<p class="note">Quando houver pelo menos dois meses, a comparação aparece aqui.</p>'}
    </div>
  </div>

  ${V ? `<div class="card">
    <div class="card-head"><h3>Oportunidades de poupança</h3><small>Ordenadas por impacto anual</small></div>
    ${hbars(V.items.map((i) => [i.name, i.yearSave]), V.total)}
    <div style="margin-top:14px;display:flex;flex-direction:column;gap:8px">
      ${V.items.map((i) => `<div class="drv-item"><div class="drv-info"><div class="drv-title">${i.rank}. ${esc(i.name)} <span class="tag">${esc(i.kind)}</span></div><div class="drv-sub">${esc(i.tip)} ${esc(i.assum)}</div></div><div class="drv-val"><strong>${eur0(i.yearSave)}/ano</strong></div></div>`).join('')}
    </div>
  </div>` : ''}

  <div class="card">
    <div class="card-head"><h3>Hábitos: dia da semana</h3><small>Fim de semana = ${pct(wePct)} do gasto com cartão (${eur(weTot)})</small></div>
    ${columns(D.weekdays, D.wdSpend, [5, 6], { aria: 'Gasto com cartão por dia da semana', id: 'wd', name: 'Cartão' })}
  </div>

  <div class="card">
    <div class="card-head"><h3>Ritmo ao longo do mês</h3><small>Total vs só cartão por semana</small></div>
    ${table(['Dia do mês', 'Total', 'Por dia', 'Só cartão'], D.bucketLabels.map((b, i) => [b, eur(D.bucketAll[i]), eur(avg(D.bucketAll[i], D.bucketDays[i])), eur(D.bucketCard[i])]), ['', 'n', 'n', 'n'])}
  </div>

  <details class="acc full">
    <summary>Regras de contagem e notas técnicas</summary>
    <div class="acc-body">
      <div><h4>Destaques do relatório</h4><ul class="ins">${D.insights.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
      <div><h4>Regras e cobertura dos dados</h4><ul class="ins">${D.notes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
      ${V && V.notes ? `<p class="note">${V.notes.map((t) => esc(t)).join(' ')}</p>` : ''}
    </div>
  </details>

  <footer class="full">Dados cifrados no dispositivo. Esta app não envia nada para fora. A sessão dura 30 dias; «Sair» apaga-a. ${APP_VER}</footer>
  `;
}

// ---------- Renderização Principal e Navegação ----------
function render(D) {
  inferMonthSeries(D);
  CUR_D = D;
  ST.monthIdx = D.months.length - 1;
  ST.tab = 'mensal';
  ST.cmpMode = 'prev1';
  ST.acct = 'revolut';
  ST.openCats.clear();
  chartReg.clear();
  CHW = Math.max(280, Math.min(innerWidth, 1360) - 2 * 14 - 32);

  const navBtns = (mobile) => TABS.map(([id, shortLbl, fullLbl]) => `<button type="button" data-tab="${id}" class="${id === ST.tab ? 'on' : ''}" role="tab" aria-selected="${id === ST.tab}">${ICONS[id]}<span>${esc(mobile ? shortLbl : fullLbl)}</span></button>`).join('');

  $('app').innerHTML = `
    <header class="top">
      <div class="safe-spacer" aria-hidden="true"></div>
      <div class="bar-row">
        <div class="brand">
          <h1>Report Conta Revolut</h1>
          <span class="period">${esc(D.period)} · atualizado ${esc(D.updated)}</span>
        </div>
        <div class="actions">
          <button type="button" class="theme-btn" data-theme-toggle aria-label="Mudar tema"></button>
          <button type="button" class="theme-btn" id="bio-btn" hidden aria-label="Face ID"></button>
          <button type="button" id="out">Sair</button>
          <span class="ver-pill" id="app-ver" title="versão da app">${APP_VER}</span>
        </div>
      </div>
      <nav class="top-nav" id="top-nav" role="tablist" aria-label="Separadores">${navBtns(false)}</nav>
    </header>
    <div id="bio-sheet" class="bio-sheet" hidden role="dialog" aria-modal="true" aria-labelledby="bio-sheet-title"><div class="bio-sheet-card"><h3 id="bio-sheet-title"></h3><p id="bio-sheet-txt" class="note"></p><div class="bio-sheet-actions"><button type="button" id="bio-sheet-a"></button><button type="button" id="bio-sheet-b" hidden></button><button type="button" id="bio-sheet-cancel">Cancelar</button></div></div></div>
    <div id="bio-banner" class="bio-banner" hidden><span id="bio-banner-txt">Queres entrar com Face ID nas próximas vezes?</span><button type="button" id="bio-banner-yes">Ativar Face ID</button><button type="button" id="bio-banner-no">Agora não</button></div>
    <main id="main">
      <section id="tab-mensal" class="tab-panel" data-tab="mensal" role="tabpanel">${buildMensalHtml(D)}</section>
      <section id="tab-anual" class="tab-panel" data-tab="anual" role="tabpanel" hidden>${buildAnualHtml(D)}</section>
      <section id="tab-fixos" class="tab-panel" data-tab="fixos" role="tabpanel" hidden>${buildFixosHtml(D)}</section>
      <section id="tab-contas" class="tab-panel" data-tab="contas" role="tabpanel" hidden>${buildContasHtml(D)}</section>
      <section id="tab-poupar" class="tab-panel" data-tab="poupar" role="tabpanel" hidden>${buildPouparHtml(D)}</section>
    </main>
    <nav class="bottom-nav" id="bottom-nav" role="tablist" aria-label="Separadores">${navBtns(true)}</nav>
  `;

  hideChartTip();
  syncThemeButtons();
  wireAppEvents();
}

function setTab(id) {
  if (!CUR_D || !TABS.some((t) => t[0] === id)) return;
  ST.tab = id;
  hideChartTip();
  document.querySelectorAll('.tab-panel').forEach((p) => { p.hidden = p.dataset.tab !== id; });
  document.querySelectorAll('#top-nav button, #bottom-nav button').forEach((b) => {
    const on = b.dataset.tab === id;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const main = $('main');
  if (main) main.scrollTop = 0;
  layoutPage();
}

function refreshMensal() {
  const sec = $('tab-mensal');
  if (!sec || !CUR_D) return;
  sec.innerHTML = buildMensalHtml(CUR_D);
  layoutPage();
}

function refreshContas() {
  const sec = $('tab-contas');
  if (!sec || !CUR_D) return;
  sec.innerHTML = buildContasHtml(CUR_D);
  layoutPage();
}

let appWired = false;
function wireAppEvents() {
  const app = $('app');
  $('out').onclick = () => lockAgain();
  if (appWired) return;
  appWired = true;

  app.addEventListener('click', (e) => {
    const gt = e.target.closest('[data-goto]');
    if (gt) { e.preventDefault(); setTab(gt.dataset.goto); return; }
    const tabBtn = e.target.closest('button[data-tab]');
    if (tabBtn) { setTab(tabBtn.dataset.tab); return; }

    const cmpBtn = e.target.closest('#cmp-toggle button[data-cmp]');
    if (cmpBtn) { ST.cmpMode = cmpBtn.dataset.cmp; refreshMensal(); return; }

    if (e.target.closest('#m-prev')) { if (ST.monthIdx > 0) { ST.monthIdx--; refreshMensal(); } return; }
    if (e.target.closest('#m-next')) { if (CUR_D && ST.monthIdx < CUR_D.months.length - 1) { ST.monthIdx++; refreshMensal(); } return; }

    const catBtn = e.target.closest('.cat-item .cat-btn');
    if (catBtn) {
      const item = catBtn.closest('.cat-item');
      const name = item.dataset.cat;
      if (ST.openCats.has(name)) ST.openCats.delete(name); else ST.openCats.add(name);
      refreshMensal();
      return;
    }

    const acctBtn = e.target.closest('#acct-toggle button[data-acct]');
    if (acctBtn) { ST.acct = acctBtn.dataset.acct; refreshContas(); return; }
  });

  app.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'month-sel') {
      ST.monthIdx = Number(e.target.value);
      refreshMensal();
    }
  });

  let rz = 0;
  const onResize = () => {
    clearTimeout(rz);
    rz = setTimeout(() => layoutPage(), 100);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
}

// Layout responsivo (>= 960px grelha 2 colunas com auto-rows max-content + redesenho SVG)
function layoutPage() {
  const app = $('app'); if (!app || app.hidden) return;
  hideChartTip();
  const wide = innerWidth >= 960;
  document.documentElement.classList.toggle('wide', wide);
  const active = document.querySelector('.tab-panel:not([hidden])');
  if (!active) return;

  const redraw = () => active.querySelectorAll('.cw').forEach((el) => {
    const w = Math.round(el.clientWidth), ent = chartReg.get(el.dataset.ci);
    if (!w || !ent) return;
    CHW = Math.max(240, w);
    el.innerHTML = ent[0](...ent[1]);
  });

  [...active.children].forEach((c) => {
    if (c.classList.contains('card') && !c.dataset.keepFull) c.classList.remove('auto-full');
  });
  redraw();

  if (wide) {
    const kids = [...active.children];
    kids.forEach((c) => {
      if (c.classList.contains('card') && !c.classList.contains('full')) {
        const tw = c.querySelector('.tw');
        if (tw && tw.scrollWidth > tw.clientWidth + 1) c.classList.add('full', 'auto-full');
      }
    });
    let run = [];
    const flush = () => {
      if (run.length % 2 === 1) run[run.length - 1].classList.add('full', 'auto-full');
      run = [];
    };
    kids.forEach((c) => {
      if (c.classList.contains('card') && !c.classList.contains('full')) run.push(c);
      else flush();
    });
    flush();
    redraw();
  } else {
    [...active.children].forEach((c) => {
      if (c.classList.contains('auto-full')) c.classList.remove('full', 'auto-full');
    });
  }
}

// ---------- Abertura / Fecho do Relatório ----------
async function openReport(D) {
  const inp = $('pw');
  if (inp) { inp.blur(); inp.value = ''; }
  try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await new Promise((r) => setTimeout(r, 60));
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
  syncThemeButtons();
  updateBioUi();
  scheduleBioLock();
}

function wipeSecrets() {
  hideChartTip();
  const tip = $('chart-tip');
  if (tip) { tip.innerHTML = ''; tip.hidden = true; }
  chartReg.clear();
  chartSeq = 0;
  if (MEM_RAW) { try { MEM_RAW.fill(0); } catch (e) {} }
  MEM_RAW = null;
  CUR_D = null;
}
function announceLock() {
  try { localStorage.setItem('report-lock', String(Date.now())); } catch (e) {}
  try { LOCK_BUS && LOCK_BUS.postMessage({ t: 'lock' }); } catch (e) {}
}
let bioLockTimer = 0;
function scheduleBioLock() {
  clearTimeout(bioLockTimer);
  if (!BIO || !$('app') || $('app').hidden) return;
  const wait = Math.max(250, bioUnlockedUntil - Date.now());
  bioLockTimer = setTimeout(() => {
    if (BIO && $('app') && !$('app').hidden && Date.now() >= bioUnlockedUntil) lockForBio();
    else scheduleBioLock();
  }, wait);
}

async function lockAgain(fromRemote) {
  wipeSecrets();
  await deleteSessionKey();
  await clearBioGrace();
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
  await applyLockMode(!!BIO);
  if (!fromRemote) announceLock();
}

function showLock() {
  document.documentElement.classList.remove('booting');
  applyLockMode(!!BIO);
  const lock = $('lock');
  lock.hidden = false;
  lock.removeAttribute('aria-hidden');
  const app = $('app');
  app.hidden = true;
  document.body.classList.remove('is-open');
  syncThemeButtons();
}

$('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('go'), er = $('err'); b.disabled = true; b.textContent = 'A abrir…'; er.hidden = true;
  const wantBioEarly = !BIO && BIO_AVAIL && $('bio-opt-cb') && $('bio-opt-cb').checked;
  const credP = wantBioEarly ? startBioCreate() : null;
  try {
    const j = await loadEnc();
    let out;
    try { out = await deriveAndDecrypt($('pw').value, j); } catch (x) { er.textContent = 'Palavra-passe errada.'; er.hidden = false; return; }
    const saltHex = hex(b64(j.salt));
    if (BIO && BIO.saltHex !== saltHex) await forgetStaleBio();
    await rememberKey(out.key);
    if (BIO) await saveBioGrace(out.key, saltHex);
    else try { await saveSessionKey(await nonExtractable(out.key)); } catch (x) {}
    await openReport(out.D);
    const wantBio = !BIO && BIO_AVAIL && $('bio-opt-cb') && $('bio-opt-cb').checked;
    if (wantBio) { await enableBio(credP); if (BIO) await saveBioGrace(out.key, saltHex); else maybeShowBioBanner(); }
    else maybeShowBioBanner();
  } catch (x) { er.textContent = 'Não consegui carregar os dados. Tenta de novo.'; er.hidden = false; }
  finally { b.disabled = false; b.textContent = 'Abrir'; }
});

// ---------- Tooltips dos Gráficos e Clique nas Barras YTD ----------
function hideChartTip() {
  const tip = $('chart-tip');
  if (tip) tip.hidden = true;
  document.querySelectorAll('.c-on').forEach((el) => el.classList.remove('c-on'));
}
function clearChartTip() {
  const tip = $('chart-tip');
  if (tip) { tip.innerHTML = ''; tip.hidden = true; }
}
function showChartTip(hit) {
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
  if (hit) {
    e.preventDefault();
    const om = hit.getAttribute('data-open-month');
    if (om !== null && om !== '') {
      ST.monthIdx = Number(om);
      refreshMensal();
      setTab('mensal');
      return;
    }
    showChartTip(hit);
  } else if (!(e.target.closest && e.target.closest('#chart-tip'))) {
    hideChartTip();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideChartTip();
  else if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('c-hit')) {
    e.preventDefault();
    const om = e.target.getAttribute('data-open-month');
    if (om !== null && om !== '') { ST.monthIdx = Number(om); refreshMensal(); setTab('mensal'); return; }
    showChartTip(e.target);
  } else if (document.body.classList.contains('is-open') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    if (/INPUT|SELECT|TEXTAREA/.test((document.activeElement && document.activeElement.tagName) || '')) return;
    const i = TABS.findIndex((t) => t[0] === ST.tab);
    const j = i + (e.key === 'ArrowRight' ? 1 : -1);
    if (j >= 0 && j < TABS.length) { e.preventDefault(); setTab(TABS[j][0]); }
  }
});
document.addEventListener('scroll', hideChartTip, { passive: true, capture: true });

// ---------- Tema Claro / Escuro ----------
const THEME_KEY = 'theme';
const THEME_META = { light: '#0d6a43', dark: '#0e1b15' };
const ICON_SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></g></svg>';
const ICON_MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 14.3A8.4 8.4 0 1 1 9.7 3 7 7 0 0 0 21 14.3z"/></svg>';
function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
function applyTheme(t, persist) {
  document.documentElement.setAttribute('data-theme', t);
  document.documentElement.style.colorScheme = t;
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', THEME_META[t]);
  if (persist) { try { localStorage.setItem(THEME_KEY, t); } catch (e) {} }
  syncThemeButtons();
}
function syncThemeButtons() {
  const dark = currentTheme() === 'dark';
  document.querySelectorAll('[data-theme-toggle]').forEach((b) => {
    b.setAttribute('aria-label', dark ? 'Mudar para tema claro' : 'Mudar para tema escuro');
    b.setAttribute('title', dark ? 'Tema claro' : 'Tema escuro');
    b.innerHTML = dark ? ICON_SUN : ICON_MOON;
  });
}
function toggleTheme() { applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-theme-toggle]'); if (b) toggleTheme(); });
try {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (!localStorage.getItem(THEME_KEY)) applyTheme(e.matches ? 'dark' : 'light', false);
  });
} catch (e) {}
syncThemeButtons();
(function () { const v = $('lock-ver'); if (v) v.textContent = APP_VER; })();

// ---------- Service Worker ----------
if ('serviceWorker' in navigator) {
  let reloading = false;
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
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

// ---------- Boot ----------
(async () => {
  BIO = await bioLoad();
  if (BIO) {   // Face ID ativo: abre sozinho só dentro de 1 h desde o último desbloqueio
    try {
      const j = await loadEnc();
      if (BIO.saltHex !== hex(b64(j.salt))) {
        await forgetStaleBio();
        showLock();
        setLockErr('A chave dos dados mudou. Entra com a password e volta a ativar o ' + BIO_NAME + '.');
        return;
      }
      const k = await loadBioGrace(j);
      if (k) { const D = await decryptWithKey(k, j); await rememberKey(k); await openReport(D); return; }
    } catch (e) {
      if (isNetErr(e)) {
        showLock();
        setLockErr('Não consegui carregar os dados. Tenta de novo.');
        await applyLockMode(!!BIO);
        return;
      }
      await clearBioGrace();
    }
    showLock(); await applyLockMode(!!BIO); return;
  }
  try {
    const key = await loadSessionKey();
    if (key) {
      let j;
      try { j = await loadEnc(); }
      catch (e) {
        showLock();
        setLockErr('Não consegui carregar os dados. Tenta de novo.');
        return;
      }
      try {
        const D = await decryptWithKey(key, j);
        await openReport(D);
        return;
      } catch (e) { await deleteSessionKey(); }
    }
  } catch (e) {}
  showLock();
})();

// ---------- Face ID / biometria (WebAuthn, por dispositivo) ----------
let BIO = null;            // config biométrica deste dispositivo (IndexedDB)
let MEM_RAW = null;        // bytes da chave AES só em memória enquanto desbloqueado
let BIO_AVAIL = false;
let biometricInProgress = false, bioGraceUntil = 0, hiddenAt = 0;
const IS_APPLE = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const BIO_NAME = IS_APPLE ? 'Face ID' : 'biometria';
const FACE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 9v1.5M15 9v1.5M12 9.5v3.5h-1"/><path d="M9 16c1.8 1.2 4.2 1.2 6 0"/></svg>';
const hex = (u8) => [...new Uint8Array(u8)].map((b) => b.toString(16).padStart(2, '0')).join('');
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const bioBusy = () => biometricInProgress || Date.now() < bioGraceUntil;

async function idbGet(store, k) { const db = await openSessionDb(); return new Promise((res, rej) => { const g = db.transaction(store, 'readonly').objectStore(store).get(k); g.onsuccess = () => res(g.result); g.onerror = () => rej(g.error); }); }
async function idbPut(store, k, v) { const db = await openSessionDb(); return new Promise((res, rej) => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); }
async function idbDel(store, k) { const db = await openSessionDb(); return new Promise((res, rej) => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).delete(k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); }
async function bioLoad() { try { return (await idbGet(BIO_STORE, 'cfg')) || null; } catch (e) { return null; } }

async function rememberKey(key) { try { MEM_RAW = new Uint8Array(await crypto.subtle.exportKey('raw', key)); } catch (e) { MEM_RAW = null; } }
async function nonExtractable(key) { const raw = await crypto.subtle.exportKey('raw', key); return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']); }

async function detectBio() {
  try { BIO_AVAIL = !!(window.PublicKeyCredential && window.isSecureContext && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { BIO_AVAIL = false; }
  updateBioUi();
  applyLockMode(!!BIO && $('app').hidden);
}
function updateBioUi() {
  const b = $('bio-btn'); if (!b) return;
  b.hidden = !(BIO_AVAIL || BIO);
  b.innerHTML = FACE_SVG;
  b.classList.toggle('on', !!BIO);
  b.setAttribute('aria-label', BIO ? BIO_NAME + ' ativo: opções' : 'Ativar ' + BIO_NAME);
  b.title = b.getAttribute('aria-label');
}

function setLockErr(msg) { const er = $('err'); if (!er) return; er.textContent = msg || ''; er.hidden = !msg; }
async function applyLockMode(bioMode, pwFocus) {
  const panel = $('bio-panel'), f = $('f'), back = $('back-bio');
  if (!panel) return;
  const showBio = !!BIO && bioMode;
  panel.hidden = !showBio; f.hidden = showBio;
  back.hidden = !(BIO && !bioMode);
  $('bio-go-lbl').textContent = 'Desbloquear com ' + BIO_NAME;
  panel.querySelector('.bio-ico').innerHTML = FACE_SVG;
  back.textContent = 'Voltar ao ' + BIO_NAME;
  const opt = $('bio-opt');
  if (opt) { opt.hidden = !(BIO_AVAIL && !BIO) || showBio; $('bio-opt-lbl').textContent = 'Ativar ' + BIO_NAME + ' para as próximas entradas'; }
  if (!showBio && pwFocus) { const i = $('pw'); if (i) try { i.focus(); } catch (e) {} }
}

async function wrapKeyFromPrf(prfOut, usages) {
  const hk = await crypto.subtle.importKey('raw', prfOut, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('report-conta-bio-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, usages);
}
async function bioGet(credId, prfSalt) {
  const opt = { challenge: rnd(32), rpId: location.hostname, allowCredentials: [{ id: b64(credId), type: 'public-key' }], userVerification: 'required', timeout: 60000 };
  if (prfSalt) opt.extensions = { prf: { eval: { first: b64(prfSalt) } } };
  biometricInProgress = true;
  try { return await navigator.credentials.get({ publicKey: opt }); }
  finally { biometricInProgress = false; bioGraceUntil = Date.now() + 1200; hiddenAt = 0; }
}

function bioCreateOptions() {
  return {
    challenge: rnd(32), rp: { id: location.hostname, name: 'Relatório Financeiro' },
    user: { id: rnd(16), name: 'relatorio', displayName: 'Relatório Financeiro' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
    extensions: { prf: {} }, timeout: 60000
  };
}
function startBioCreate() {
  biometricInProgress = true;
  return navigator.credentials.create({ publicKey: bioCreateOptions() });
}
async function forgetStaleBio() {
  try { await idbDel(BIO_STORE, 'cfg'); } catch (e) {}
  BIO = null;
  await clearBioGrace();
  updateBioUi();
}
async function enableBio(preCreated) {
  if (!(BIO_AVAIL || window.PublicKeyCredential)) return;
  // credentials.create tem de arrancar ainda no gesto do utilizador (iOS Safari).
  const credP = preCreated || startBioCreate();
  try {
    const cred = await credP;
    const j = ENC_JSON || await loadEnc();
    if (!cred) throw new Error('nocred');
    const credId = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
    const prfOn = !!(cred.getClientExtensionResults().prf && cred.getClientExtensionResults().prf.enabled);
    let cfg = null;
    if (prfOn && MEM_RAW) {
      const prfSalt = rnd(32);
      const asr = await (async () => { biometricInProgress = true; try { return await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, allowCredentials: [{ id: cred.rawId, type: 'public-key' }], userVerification: 'required', extensions: { prf: { eval: { first: prfSalt } } }, timeout: 60000 } }); } finally { biometricInProgress = false; } })();
      const out = asr && asr.getClientExtensionResults().prf && asr.getClientExtensionResults().prf.results && asr.getClientExtensionResults().prf.results.first;
      if (out) {
        const wk = await wrapKeyFromPrf(out, ['wrapKey']);
        const ek = await crypto.subtle.importKey('raw', MEM_RAW, 'AES-GCM', true, ['decrypt']);
        const iv = rnd(12);
        const wrapped = await crypto.subtle.wrapKey('raw', ek, wk, { name: 'AES-GCM', iv });
        cfg = { mode: 'prf', credId, wrappedKey: btoa(String.fromCharCode(...new Uint8Array(wrapped))), iv: btoa(String.fromCharCode(...iv)), prfSalt: btoa(String.fromCharCode(...prfSalt)), saltHex: hex(b64(j.salt)) };
      }
    }
    if (!cfg && prfOn) {
      alert('Este dispositivo anunciou PRF, mas não foi possível embrulhar a chave. Tenta ativar o ' + BIO_NAME + ' outra vez.');
      return;
    }
    if (!cfg) {
      // Fallback sem PRF: portão biométrico + chave não extraível neste dispositivo.
      // Qualquer script na mesma origem github.io poderia usar essa chave; ver README.
      let k = null;
      if (MEM_RAW) k = await crypto.subtle.importKey('raw', MEM_RAW, 'AES-GCM', false, ['decrypt']);
      else k = await loadSessionKey();
      if (!k) { alert('Para ativar o ' + BIO_NAME + ', sai e entra outra vez com a password.'); return; }
      cfg = { mode: 'gate', credId, key: k, saltHex: hex(b64(j.salt)) };
    }
    await idbPut(BIO_STORE, 'cfg', cfg);
    BIO = cfg;
    await deleteSessionKey();
    if (!$('app').hidden) { try { const gk = MEM_RAW ? await crypto.subtle.importKey('raw', MEM_RAW, 'AES-GCM', false, ['decrypt']) : cfg.key; if (gk) await saveBioGrace(gk, cfg.saltHex); } catch (e) {} }   // com Face ID ativo não há abertura automática pela sessão
  } catch (e) {
    if (e && e.name !== 'NotAllowedError' && e.name !== 'AbortError') console.warn('bio', e && e.name);
  } finally { biometricInProgress = false; bioGraceUntil = Date.now() + 1200; hiddenAt = 0; }
  hideBioBanner();
  updateBioUi();
}
async function disableBio() {
  const prev = BIO;
  await idbDel(BIO_STORE, 'cfg');
  BIO = null;
  await clearBioGrace();
  try {
    if (MEM_RAW) await saveSessionKey(await crypto.subtle.importKey('raw', MEM_RAW, 'AES-GCM', false, ['decrypt']));
    else if (prev && prev.key) await saveSessionKey(prev.key);
  } catch (e) {}
  updateBioUi();
}

async function unlockBio() {
  if (!BIO) return;
  const btn = $('bio-go'); btn.disabled = true; setLockErr('');
  try {
    const j = await loadEnc();
    if (hex(b64(j.salt)) !== BIO.saltHex) {
      await forgetStaleBio();
      setLockErr('A chave dos dados mudou. Entra com a password e volta a ativar o ' + BIO_NAME + '.');
      await applyLockMode(false, true);
      return;
    }
    let asr;
    try { asr = await bioGet(BIO.credId, BIO.mode === 'prf' ? BIO.prfSalt : null); } catch (e) { asr = null; }
    if (!asr) { setLockErr(BIO_NAME + ' cancelado. Tenta novamente ou usa a password.'); return; }
    let key = null;
    if (BIO.mode === 'prf') {
      const out = asr.getClientExtensionResults().prf && asr.getClientExtensionResults().prf.results && asr.getClientExtensionResults().prf.results.first;
      if (!out) { setLockErr('Este dispositivo não devolveu a chave do ' + BIO_NAME + '. Usa a password.'); return; }
      const wk = await wrapKeyFromPrf(out, ['unwrapKey']);
      try { key = await crypto.subtle.unwrapKey('raw', b64(BIO.wrappedKey), wk, { name: 'AES-GCM', iv: b64(BIO.iv) }, { name: 'AES-GCM' }, true, ['decrypt']); }
      catch (e) { setLockErr('Não consegui abrir com ' + BIO_NAME + '. Usa a password.'); return; }
    } else {
      key = BIO.key;
    }
    let D;
    try { D = await decryptWithKey(key, j); } catch (e) { setLockErr('Não consegui abrir os dados. Usa a password.'); return; }
    await rememberKey(key);
    await saveBioGrace(key, BIO.saltHex);
    await openReport(D);
  } finally { btn.disabled = false; }
}

function lockForBio() {
  if (!BIO || $('app').hidden) return;
  clearBioGrace();
  wipeSecrets();
  const app = $('app'); app.hidden = true; app.innerHTML = '';
  document.body.classList.remove('is-open');
  const lock = $('lock'); lock.hidden = false; lock.removeAttribute('aria-hidden');
  setLockErr('');
  applyLockMode(true);
  syncThemeButtons();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (!bioBusy()) hiddenAt = Date.now(); return; }
  if (bioBusy()) { hiddenAt = 0; return; }
  if (BIO && hiddenAt && Date.now() >= bioUnlockedUntil) lockForBio();
  hiddenAt = 0;
});
addEventListener('pageshow', (e) => { if (e.persisted && BIO && !$('app').hidden && Date.now() >= bioUnlockedUntil) lockForBio(); });

let sheetMode = '';
function B_relabel() { $('bio-sheet-b').textContent = 'Sim, desativar'; }
function openBioSheet(mode) {
  sheetMode = mode;
  const s = $('bio-sheet'); if (!s) return;
  const A = $('bio-sheet-a'), B = $('bio-sheet-b');
  B.hidden = true;
  if (mode === 'enable') { $('bio-sheet-title').textContent = 'Ativar ' + BIO_NAME; $('bio-sheet-txt').textContent = 'Neste dispositivo, o ' + BIO_NAME + ' é pedido ao abrir a app quando passou mais de 1 h desde o último desbloqueio. Os outros telemóveis não mudam.'; A.textContent = 'Ativar ' + BIO_NAME; }
  else { $('bio-sheet-title').textContent = BIO_NAME + ' ativo'; $('bio-sheet-txt').textContent = 'O ' + BIO_NAME + ' está ativo neste dispositivo.'; A.textContent = 'Bloquear agora'; B.hidden = false; B.textContent = 'Desativar ' + BIO_NAME; }
  s.hidden = false;
}
function hideBioBanner() { const b = $('bio-banner'); if (b) b.hidden = true; }
async function maybeShowBioBanner() {
  if (BIO || !BIO_AVAIL) return;
  let d = null; try { d = localStorage.getItem('bio-banner-dismissed'); } catch (e) {}
  if (d) return;
  const b = $('bio-banner'); if (!b) return;
  $('bio-banner-txt').textContent = 'Queres entrar com ' + BIO_NAME + ' nas próximas vezes?';
  $('bio-banner-yes').textContent = 'Ativar ' + BIO_NAME;
  b.hidden = false;
}

document.addEventListener('click', async (e) => {
  const t = e.target.closest && e.target.closest('button');
  if (!t) return;
  if (t.id === 'bio-go') { unlockBio(); }
  else if (t.id === 'use-pw') { setLockErr(''); applyLockMode(false, true); }
  else if (t.id === 'back-bio') { setLockErr(''); applyLockMode(true); }
  else if (t.id === 'bio-btn') {
    openBioSheet(!BIO ? 'enable' : 'menu');
  } else if (t.id === 'bio-sheet-cancel') { $('bio-sheet').hidden = true; }
  else if (t.id === 'bio-sheet-a') { if (sheetMode === 'enable') { $('bio-sheet').hidden = true; enableBio(); } else { $('bio-sheet').hidden = true; lockForBio(); } }
  else if (t.id === 'bio-sheet-b') { if (sheetMode === 'menu') { sheetMode = 'disable'; $('bio-sheet-title').textContent = 'Desativar ' + BIO_NAME; $('bio-sheet-txt').textContent = 'Voltas a entrar com a password e a sessão de 30 dias.'; B_relabel(); } else if (sheetMode === 'disable') { $('bio-sheet').hidden = true; disableBio(); } }
  else if (t.id === 'bio-banner-yes') { enableBio(); }
  else if (t.id === 'bio-banner-no') { hideBioBanner(); try { localStorage.setItem('bio-banner-dismissed', '1'); } catch (x) {} }
});
const LOCK_BUS = ('BroadcastChannel' in window) ? new BroadcastChannel('report-conta') : null;
if (LOCK_BUS) LOCK_BUS.onmessage = (ev) => { if (ev && ev.data && ev.data.t === 'lock' && document.body.classList.contains('is-open')) lockAgain(true); };
addEventListener('storage', (e) => {
  if (e.key === 'report-lock' && document.body.classList.contains('is-open')) lockAgain(true);
});
detectBio();
