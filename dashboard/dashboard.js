/* DASHBOARD LOGIC
   1. Reads an Excel file (data/trades.xlsx on load, or any file you upload)
   2. Applies the filters
   3. Draws the figures, charts, leaderboard and trade log
   Sections are marked with  ===== NAME =====  so you can jump to them. */
(function () {
'use strict';

/* ===== SMALL HELPERS ===== */
const $ = (s, r = document) => r.querySelector(s);
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const TF_ORDER = ['M1','M5','M15','M30','H1','H4','D1','W1','MN1'];
const INS_ORDER = ['EUR/USD','GBP/USD','USD/JPY','XAU/USD','US30','NAS100'];
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const k in attrs || {}) { if (k === 'class') e.className = attrs[k]; else if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); } kids.flat().forEach(c => c != null && e.append(c.nodeType ? c : document.createTextNode(String(c)))); return e; };
const sv = (tag, attrs, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'style') e.setAttribute('style', attrs[k]); else e.setAttribute(k, attrs[k]); } kids.flat().forEach(c => c && e.append(c)); return e; };
const pad = n => String(n).padStart(2, '0');
const int = n => Math.round(n).toLocaleString('en-US');
const money = (v, sign) => { const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (v < 0 ? '−' : sign && v > 0 ? '+' : '') + '$' + s; };
const compact = v => { const a = Math.abs(v); const s = a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e4 ? (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K' : a.toLocaleString('en-US', { maximumFractionDigits: a < 100 ? 2 : 0 }); return (v < 0 ? '−' : '') + s; };
const moneyC = v => (v < 0 ? '−' : '') + '$' + compact(Math.abs(v));
const pct = (a, b) => b ? (a / b * 100) : 0;
const fDate = ms => { const d = new Date(ms); return pad(d.getUTCDate()) + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const fShort = ms => { const d = new Date(ms); return pad(d.getUTCDate()) + ' ' + MON[d.getUTCMonth()]; };
const fDT = ms => ms == null ? '–' : fDate(ms) + ' ' + pad(new Date(ms).getUTCHours()) + ':' + pad(new Date(ms).getUTCMinutes());
const iso = ms => { const d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
const dayKey = ms => Math.floor(ms / 864e5);
const weekKey = k => k - ((k + 3) % 7);            // Monday of that week
const dur = ms => { if (ms == null || !isFinite(ms)) return '–'; const m = ms / 6e4; if (m < 60) return Math.round(m) + ' min'; if (m < 2880) return (m / 60).toFixed(1) + ' h'; return (m / 1440).toFixed(1) + ' days'; };
const sum = a => a.reduce((s, x) => s + x, 0);
const by = (arr, f) => { const m = new Map(); arr.forEach(x => { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; };

/* ===== READ THE EXCEL FILE ===== */
const ALIAS = {
  trader: ['trader','tradername','name','user','username','account','client'],
  ins: ['instrument','symbol','pair','market','asset'],
  side: ['side','type','direction','action','buysell'],
  tf: ['timeframe','tf','period','interval'],
  lots: ['lots','lot','volume','size','quantity'],
  entry: ['entrytime','opentime','entrydate','opened','timeopen','entry'],
  entryP: ['entryprice','openprice','priceopen'],
  exit: ['exittime','closetime','exitdate','closed','timeclose','exit'],
  exitP: ['exitprice','closeprice','priceclose'],
  profit: ['profit','pnl','pl','netprofit','result','profitusd','pnlusd'],
  id: ['tradeid','id','ticket','order','deal'],
  login: ['lastlogin','lastseen','lastactive','login'],
  status: ['status','online','state'],
  country: ['country','region']
};
const norm = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
function toMs(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds());
  if (typeof v === 'number') return isFinite(v) ? Math.round((v - 25569) * 864e5 / 1000) * 1000 : null;   // Excel serial date, read as written (no time-zone shift)
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);     // 31/12/2026 (day first)
  if (m) return Date.UTC(+m[3], m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
  return null;
}
const num = v => { if (v == null || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null; const n = parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : null; };
function findSheet(wb, name, needKeys) {
  const hit = wb.SheetNames.find(n => norm(n) === name);
  if (hit) return wb.Sheets[hit];
  if (!needKeys) return null;
  return wb.SheetNames.map(n => wb.Sheets[n]).find(ws => { const r = tableOf(ws); return r && needKeys.every(k => r.cols[k] != null); }) || null;
}
function tableOf(ws) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const cols = {}; let hits = 0;
    (rows[i] || []).forEach((h, c) => { const k = norm(h); for (const f in ALIAS) if (cols[f] == null && ALIAS[f].includes(k)) { cols[f] = c; hits++; } });
    if (hits >= 3 && cols.trader != null) return { cols, rows: rows.slice(i + 1) };
  }
  return null;
}
const fixIns = s => { s = String(s || '').trim().toUpperCase(); return /^[A-Z]{6}$/.test(s) ? s.slice(0, 3) + '/' + s.slice(3) : s; };
function parseWorkbook(wb) {
  const out = { trades: [], traders: new Map(), skipped: 0, noProfit: 0 };
  const ws = findSheet(wb, 'trades', ['trader', 'entry']);
  if (!ws) throw new Error('No sheet with trades found. The file needs a "Trades" sheet with Trader and EntryTime columns.');
  const t = tableOf(ws), c = t.cols;
  if (c.trader == null || c.entry == null) throw new Error('The Trades sheet needs at least the columns Trader and EntryTime.');
  const get = (r, k) => c[k] == null ? null : r[c[k]];
  t.rows.forEach((r, i) => {
    const trader = String(get(r, 'trader') || '').trim(), entry = toMs(get(r, 'entry'));
    if (!trader || entry == null) { if (r.some(x => x != null && x !== '')) out.skipped++; return; }
    const exit = toMs(get(r, 'exit')); let profit = num(get(r, 'profit'));
    const closed = exit != null || profit != null;
    if (closed && profit == null) { profit = 0; out.noProfit++; }
    const side = String(get(r, 'side') || '').trim();
    out.trades.push({
      id: String(get(r, 'id') || 'R' + (i + 1)), trader, ins: fixIns(get(r, 'ins')) || 'Unknown',
      side: /^b/i.test(side) ? 'Buy' : /^s/i.test(side) ? 'Sell' : (side || '–'),
      tf: String(get(r, 'tf') || '–').trim().toUpperCase(), lots: num(get(r, 'lots')) || 0,
      entry, entryP: num(get(r, 'entryP')), exit, exitP: num(get(r, 'exitP')), profit: closed ? profit : null, open: !closed
    });
  });
  const wt = findSheet(wb, 'traders');
  if (wt) { const tt = tableOf(wt); if (tt) tt.rows.forEach(r => { const n = String(r[tt.cols.trader] || '').trim(); if (n) out.traders.set(n, { login: toMs(r[tt.cols.login]), status: tt.cols.status != null ? String(r[tt.cols.status] || '') : '', country: tt.cols.country != null ? String(r[tt.cols.country] || '') : '' }); }); }
  return out;
}

/* ===== STATE ===== */
const S = { trades: [], traders: new Map(), source: '', anchor: 0, f: { from: null, to: null, trader: '', ins: '', tf: '', status: '', preset: 'all' }, sort: { key: 'net', dir: -1 }, page: 0, q: '', logSort: 'new', insColor: new Map() };
const PAGE = 15;

function setData(d, source) {
  S.trades = d.trades; S.traders = d.traders; S.source = source;
  S.anchor = Math.max(0, ...d.trades.map(t => Math.max(t.entry, t.exit || 0)));
  S.insColor = new Map(); const seen = [...new Set(d.trades.map(t => t.ins))].sort((a, b) => (INS_ORDER.indexOf(a) + 1 || 99) - (INS_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
  seen.forEach((n, i) => S.insColor.set(n, i < 8 ? 'var(--s' + (i + 1) + ')' : 'var(--mut)'));
  const f = S.f; f.trader = f.ins = f.tf = f.status = ''; setPreset('all', true);
  fillSelect('#fTrader', 'All traders', [...new Set(d.trades.map(t => t.trader))].sort());
  fillSelect('#fIns', 'All instruments', seen);
  fillSelect('#fTf', 'All timeframes', [...new Set(d.trades.map(t => t.tf))].sort((a, b) => (TF_ORDER.indexOf(a) + 1 || 99) - (TF_ORDER.indexOf(b) + 1 || 99)));
  const w = []; if (d.skipped) w.push(d.skipped + ' row(s) skipped (missing trader or entry time)'); if (d.noProfit) w.push(d.noProfit + ' closed trade(s) had no profit value and count as $0');
  const wn = $('#warn'); wn.hidden = !w.length; wn.textContent = w.join('. ') + '.';
  $('#src').textContent = source + ' · ' + int(d.trades.length) + ' trades · ' + new Set(d.trades.map(t => t.trader)).size + ' traders'; $('#src').title = source;
  S.page = 0; render();
}
function fillSelect(sel, all, vals) { const e = $(sel), cur = e.value; e.replaceChildren(el('option', { value: '', text: all })); vals.forEach(v => e.append(el('option', { value: v, text: v }))); e.value = vals.includes(cur) ? cur : ''; }
function setPreset(p, silent) {
  S.f.preset = p; document.querySelectorAll('#presets button').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  if (p === 'all') { S.f.from = S.f.to = null; } else { S.f.to = S.anchor; S.f.from = S.anchor - (+p - 1) * 864e5; S.f.from = Math.floor(S.f.from / 864e5) * 864e5; }
  syncDates(); if (!silent) { S.page = 0; render(); }
}
function syncDates() { $('#fFrom').value = S.f.from != null ? iso(S.f.from) : ''; $('#fTo').value = S.f.to != null ? iso(S.f.to) : ''; }
function filtered(skipTrader) {
  const f = S.f, from = f.from, to = f.to != null ? Math.floor(f.to / 864e5) * 864e5 + 864e5 : null;
  return S.trades.filter(t => (from == null || t.entry >= from) && (to == null || t.entry < to) &&
    (skipTrader || !f.trader || t.trader === f.trader) && (!f.ins || t.ins === f.ins) && (!f.tf || t.tf === f.tf) &&
    (!f.status || (f.status === 'open' ? t.open : f.status === 'closed' ? !t.open : f.status === 'win' ? t.profit > 0 : t.profit != null && t.profit <= 0 && !t.open)));
}

/* ===== NUMBERS ===== */
function agg(list) {
  const closed = list.filter(t => !t.open), wins = closed.filter(t => t.profit > 0), loss = closed.filter(t => t.profit <= 0);
  const gw = sum(wins.map(t => t.profit)), gl = -sum(loss.map(t => t.profit));
  const holds = closed.filter(t => t.exit != null).map(t => t.exit - t.entry);
  const topOf = f => { const m = by(list, f); let b = null; m.forEach((v, k) => { if (!b || v.length > b[1]) b = [k, v.length]; }); return b ? b[0] : '–'; };
  return { n: list.length, closed: closed.length, open: list.length - closed.length, wins: wins.length, loss: loss.length, net: gw - gl, gw, gl,
    wr: pct(wins.length, closed.length), pf: gl > 0 ? gw / gl : (gw > 0 ? Infinity : 0), avg: closed.length ? (gw - gl) / closed.length : 0,
    best: closed.length ? Math.max(...closed.map(t => t.profit)) : null, worst: closed.length ? Math.min(...closed.map(t => t.profit)) : null,
    bestT: closed.length ? closed.reduce((a, t) => t.profit > a.profit ? t : a) : null, worstT: closed.length ? closed.reduce((a, t) => t.profit < a.profit ? t : a) : null,
    hold: holds.length ? sum(holds) / holds.length : null, lots: sum(list.map(t => t.lots)), topIns: topOf(t => t.ins), topTf: topOf(t => t.tf) };
}
const pfTxt = v => v === Infinity ? '∞' : v.toFixed(2);

/* ===== TOOLTIP ===== */
const tipEl = $('#tip');
function showTip(e, title, rows) {
  tipEl.replaceChildren(); if (title) tipEl.append(el('div', { class: 't', text: title }));
  rows.forEach(r => { const k = el('span', {}); if (r.key) { const i = el('i', { class: 'k' }); i.style.borderColor = r.key; k.append(i); } k.append(r.label); tipEl.append(el('div', { class: 'r' }, k, el('b', { text: r.value }))); });
  tipEl.hidden = false; moveTip(e);
}
function moveTip(e) { const w = tipEl.offsetWidth, h = tipEl.offsetHeight; let x = e.clientX + 14, y = e.clientY + 14; if (x + w > innerWidth - 8) x = e.clientX - w - 14; if (y + h > innerHeight - 8) y = e.clientY - h - 14; tipEl.style.left = Math.max(8, x) + 'px'; tipEl.style.top = Math.max(8, y) + 'px'; }
const hideTip = () => { tipEl.hidden = true; };
function focusPoint(node) { const r = node.getBoundingClientRect(); return { clientX: r.left + r.width / 2, clientY: r.top }; }

/* ===== CHART TOOLKIT (plain SVG) ===== */
const tables = {};
function host(id, draw, table) {
  const h = $('#' + id); h._draw = draw; tables[id] = table; draw();
  if (!h._ro) { h._ro = new ResizeObserver(() => { const w = h.clientWidth; if (w && w !== h._w) { h._w = w; h._draw && h._draw(); } }); h._ro.observe(h); }
  const tv = h.parentNode.querySelector('.tview'); if (tv) buildTable(h.parentNode, id);
}
function buildTable(card, id) {
  card.querySelector('.tview')?.remove(); const t = tables[id]; if (!t) return;
  const tb = el('table', {}, el('thead', {}, el('tr', {}, t.head.map((h, i) => el('th', { class: i ? 'n' : '', text: h })))), el('tbody', {}, t.rows.map(r => el('tr', {}, r.map((c, i) => el('td', { class: i ? 'n' : '', text: c }))))));
  card.append(el('div', { class: 'tview' }, tb));
}
function empty(h, msg) { h.replaceChildren(el('div', { class: 'empty', text: msg || 'No trades in this selection' })); }
function niceTicks(lo, hi, n = 4) {
  if (lo === hi) { hi = lo + 1; }
  const raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p, step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, t = []; for (let v = a; v <= b + step / 2; v += step) t.push(Math.round(v / step) * step);
  return { ticks: t, min: a, max: b };
}
function barPath(x, y, w, h, r, dir) {      // rounded data end (r), square baseline
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (dir === 'right') return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  if (dir === 'left') return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z`;
  if (dir === 'up') return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
}
/* horizontal bars: rows = [{label, value, color, tip:[{label,value}], click}] */
function hbars(id, rows, o = {}) {
  const h = $('#' + id);
  if (!rows.length) return empty(h);
  const W = h.clientWidth || 560, rowH = 30, bar = 18, top = 4;
  const labW = Math.min(150, Math.max(70, Math.max(...rows.map(r => r.label.length)) * 7 + 8));
  const mn = Math.min(0, ...rows.map(r => r.value)), mx = Math.max(0, ...rows.map(r => r.value));
  const padL = mn < 0 ? 78 : 4, padR = 84, x0 = labW + padL, x1 = W - padR, span = (mx - mn) || 1;
  const sx = v => x0 + (v - mn) / span * (x1 - x0), zero = sx(0), H = top + rows.length * rowH + 4;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.aria || '' });
  svg.append(sv('line', { x1: zero, x2: zero, y1: 0, y2: H, class: 'zero' }));
  rows.forEach((r, i) => {
    const y = top + i * rowH, by_ = y + (rowH - bar) / 2, vx = sx(r.value), w = Math.max(2, Math.abs(vx - zero));
    const g = sv('g', { class: 'row' + (r.sel ? ' sel' : ''), tabindex: 0, role: r.click ? 'button' : 'img', 'aria-label': r.label + ': ' + r.text });
    g.append(sv('text', { x: 0, y: y + rowH / 2 + 4, class: 'lab', text: r.label.length > 20 ? r.label.slice(0, 19) + '…' : r.label }));
    const path = sv('path', { d: barPath(r.value >= 0 ? zero : zero - w, by_, w, bar, 4, r.value >= 0 ? 'right' : 'left'), class: 'bar', style: 'fill:' + r.color });
    g.append(path);
    g.append(sv('text', { x: r.value >= 0 ? zero + w + 8 : zero - w - 8, y: y + rowH / 2 + 4, 'text-anchor': r.value >= 0 ? 'start' : 'end', class: 'val', text: r.text }));
    const hit = sv('rect', { x: 0, y, width: W, height: rowH, class: 'hit' + (r.click ? ' click' : '') }); g.append(hit);
    hit.addEventListener('pointermove', e => showTip(e, r.label, r.tip)); hit.addEventListener('pointerleave', hideTip);
    g.addEventListener('focus', () => showTip(focusPoint(g), r.label, r.tip)); g.addEventListener('blur', hideTip);
    if (r.click) { hit.addEventListener('click', r.click); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.click(); } }); }
    svg.append(g);
  });
  h.replaceChildren(svg);
}
/* vertical columns: rows = [{label, value, color, text, tip, click}] */
function columns(id, rows, o = {}) {
  const h = $('#' + id);
  if (!rows.length) return empty(h);
  const W = h.clientWidth || 360, H = o.h || 230, L = 46, R = 8, T = 18, B = 26;
  const lo = Math.min(0, ...rows.map(r => r.value)), hi = Math.max(0, ...rows.map(r => r.value)), nt = niceTicks(lo, hi || 1, 4);
  const sy = v => T + (nt.max - v) / (nt.max - nt.min || 1) * (H - T - B), band = (W - L - R) / rows.length, bw = Math.min(24, Math.max(4, band * .66));
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.aria || '' });
  nt.ticks.forEach(t => { svg.append(sv('line', { x1: L, x2: W - R, y1: sy(t), y2: sy(t), class: t === 0 ? 'zero' : 'grid-l' })); svg.append(sv('text', { x: L - 6, y: sy(t) + 4, 'text-anchor': 'end', class: 'axis', text: o.money ? moneyC(t) : compact(t) })); });
  const every = Math.ceil(rows.length / Math.max(1, Math.floor((W - L - R) / 34)));
  const maxV = Math.max(...rows.map(r => r.value)), minV = Math.min(...rows.map(r => r.value));
  rows.forEach((r, i) => {
    const cx = L + band * i + band / 2, y0 = sy(0), y1 = sy(r.value), top = Math.min(y0, y1), hh = Math.max(2, Math.abs(y1 - y0));
    const g = sv('g', { class: 'row' + (r.sel ? ' sel' : ''), tabindex: 0, role: r.click ? 'button' : 'img', 'aria-label': r.label + ': ' + r.text });
    if (r.value !== 0) g.append(sv('path', { d: barPath(cx - bw / 2, top, bw, hh, 4, r.value >= 0 ? 'up' : 'down'), class: 'bar', style: 'fill:' + r.color }));
    if (i % every === 0) g.append(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'axis', text: r.label }));
    if ((rows.length <= 9 || r.value === maxV || r.value === minV) && r.value !== 0 && band > 26) g.append(sv('text', { x: cx, y: r.value >= 0 ? top - 5 : top + hh + 13, 'text-anchor': 'middle', class: 'val', text: r.text }));
    const hit = sv('rect', { x: cx - band / 2, y: T - 8, width: band, height: H - T - B + 8, class: 'hit' + (r.click ? ' click' : '') }); g.append(hit);
    hit.addEventListener('pointermove', e => showTip(e, r.label, r.tip)); hit.addEventListener('pointerleave', hideTip);
    g.addEventListener('focus', () => showTip(focusPoint(g), r.label, r.tip)); g.addEventListener('blur', hideTip);
    if (r.click) { hit.addEventListener('click', r.click); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.click(); } }); }
    svg.append(g);
  });
  h.replaceChildren(svg);
}
/* lines over time: series = [{name, color, pts:[{x, y}], area, fmt}] */
function lines(id, series, o = {}) {
  const h = $('#' + id), all = series.flatMap(s => s.pts);
  if (!all.length) return empty(h);
  const W = h.clientWidth || 560, H = o.h || 250, L = 56, R = 64, T = 16, B = 28;
  const xs = all.map(p => p.x), x0 = Math.min(...xs), x1 = Math.max(...xs), lo = Math.min(0, ...all.map(p => p.y)), hi = Math.max(0, ...all.map(p => p.y)), nt = niceTicks(lo, hi || 1, 4);
  const sx = x => L + (x1 === x0 ? .5 : (x - x0) / (x1 - x0)) * (W - L - R), sy = y => T + (nt.max - y) / (nt.max - nt.min || 1) * (H - T - B);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.aria || '' });
  nt.ticks.forEach(t => { svg.append(sv('line', { x1: L, x2: W - R, y1: sy(t), y2: sy(t), class: t === 0 ? 'zero' : 'grid-l' })); svg.append(sv('text', { x: L - 6, y: sy(t) + 4, 'text-anchor': 'end', class: 'axis', text: o.money ? moneyC(t) : compact(t) })); });
  const nx = Math.max(2, Math.floor((W - L - R) / 80)); for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; svg.append(sv('text', { x: sx(x), y: H - 8, 'text-anchor': i === 0 ? 'start' : i === nx ? 'end' : 'middle', class: 'axis', text: fShort(x) })); }
  series.forEach(s => {
    if (!s.pts.length) return;
    const d = s.pts.map((p, i) => (i ? 'L' : 'M') + sx(p.x).toFixed(1) + ',' + sy(p.y).toFixed(1)).join('');
    if (s.area) svg.append(sv('path', { d: d + `L${sx(s.pts[s.pts.length - 1].x)},${sy(0)}L${sx(s.pts[0].x)},${sy(0)}Z`, style: 'fill:' + s.color + ';opacity:.1' }));
    svg.append(sv('path', { d, fill: 'none', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', style: 'stroke:' + s.color }));
    const last = s.pts[s.pts.length - 1];
    svg.append(sv('circle', { cx: sx(last.x), cy: sy(last.y), r: 4, style: 'fill:' + s.color + ';stroke:var(--surface);stroke-width:2' }));
    if (series.length === 1) svg.append(sv('text', { x: sx(last.x) + 9, y: sy(last.y) + 4, class: 'val', text: o.money ? moneyC(last.y) : compact(last.y) }));
  });
  const cross = sv('line', { y1: T, y2: H - B, class: 'zero', visibility: 'hidden' }), dots = series.map(s => { const c = sv('circle', { r: 4, visibility: 'hidden', style: 'fill:' + s.color + ';stroke:var(--surface);stroke-width:2' }); return c; });
  svg.append(cross, ...dots);
  const hit = sv('rect', { x: L, y: T - 6, width: W - L - R, height: H - T - B + 6, class: 'hit', tabindex: 0, 'aria-label': (o.aria || 'Chart') + ': move across to read values' }); svg.append(hit);
  const xsAll = [...new Set(xs)].sort((a, b) => a - b);
  const at = e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * (W / r.width), xv = x0 + (px - L) / (W - L - R) * (x1 - x0);
    let best = xsAll[0]; xsAll.forEach(x => { if (Math.abs(x - xv) < Math.abs(best - xv)) best = x; });
    cross.setAttribute('x1', sx(best)); cross.setAttribute('x2', sx(best)); cross.setAttribute('visibility', 'visible');
    const rows = []; series.forEach((s, i) => { const p = s.pts.find(q => q.x === best); if (p) { dots[i].setAttribute('cx', sx(best)); dots[i].setAttribute('cy', sy(p.y)); dots[i].setAttribute('visibility', 'visible'); rows.push({ key: s.color, label: s.name, value: (s.fmt || (v => o.money ? money(v) : int(v)))(p.y) }); } else dots[i].setAttribute('visibility', 'hidden'); });
    if (o.extra) rows.push(...(o.extra(best) || []));
    showTip(e, (o.xTitle || fDate)(best), rows);
  };
  hit.addEventListener('pointermove', at); hit.addEventListener('pointerleave', () => { hideTip(); cross.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); });
  h.replaceChildren(svg);
}
function segbar(id, parts, total) {
  const h = $('#' + id); h.replaceChildren(); const t = total || sum(parts.map(p => p.value));
  if (!t) return h.append(el('div', { class: 'note', text: 'No trades in this selection' }));
  const bar = el('div', { class: 'sbar', role: 'img', 'aria-label': parts.map(p => p.label + ' ' + p.value).join(', ') });
  parts.filter(p => p.value > 0).forEach(p => { const d = el('div', { text: p.value / t > .09 ? Math.round(p.value / t * 100) + '%' : '' }); d.style.flex = p.value + ' 1 0'; d.style.background = p.color; d.style.color = p.on; d.addEventListener('pointermove', e => showTip(e, p.label, [{ label: 'Trades', value: int(p.value) }, { label: 'Share', value: (p.value / t * 100).toFixed(1) + '%' }])); d.addEventListener('pointerleave', hideTip); bar.append(d); });
  h.append(bar, el('div', { class: 'sleg' }, parts.map(p => { const i = el('i'); i.style.background = p.color; return el('span', {}, i, p.label + ' · ' + int(p.value) + ' (' + (p.value / t * 100).toFixed(0) + '%)'); })));
}

/* ===== RENDER ===== */
function render() {
  const list = filtered(false), all = filtered(true), a = agg(list);
  kpis(list, a); headlines(list, a, all);
  charts(list, all); leaderboard(all); tradeLog(list);
  const tr = $('#fTrader'); if (tr.value !== S.f.trader) tr.value = S.f.trader;
}
function kpis(list, a) {
  const set = (id, v, c) => { const e = $('#' + id); e.textContent = v; if (c !== undefined) { e.classList.toggle('gain', c > 0); e.classList.toggle('loss', c < 0); } };
  set('kNet', money(a.net, true), a.net); $('#kNetSub').textContent = a.closed ? 'from ' + int(a.closed) + ' closed trades · avg ' + money(a.avg, true) + ' per trade' : 'no closed trades in this view';
  set('kTrades', int(a.n)); $('#kTradesSub').textContent = a.n ? a.topIns + ' most traded' : '';
  set('kExits', int(a.closed)); $('#kExitsSub').textContent = a.n ? pct(a.closed, a.n).toFixed(0) + '% of entries closed' : '';
  set('kOpen', int(a.open));
  set('kWin', a.closed ? a.wr.toFixed(1) + '%' : '–'); $('#kWinSub').textContent = a.closed ? int(a.wins) + ' won · ' + int(a.loss) + ' lost' : '';
  set('kPf', a.closed ? pfTxt(a.pf) : '–');
  const names = [...new Set(S.trades.map(t => t.trader))], act = new Set(list.map(t => t.trader)).size;
  set('kActive', int(act) + ' / ' + names.length);
  const hasStatus = [...S.traders.values()].some(v => v.status), on = names.filter(n => /^(online|active|logged)/i.test((S.traders.get(n) || {}).status || '')).length;
  set('kOnline', hasStatus ? on + ' / ' + names.length : '–'); $('#kOnlineSub').textContent = hasStatus ? 'logged in now' : 'add a Traders sheet to show this';
  set('kHold', a.hold != null ? dur(a.hold) : '–');
  set('kBest', a.best != null ? money(a.best, true) : '–'); $('#kBestSub').textContent = a.bestT ? a.bestT.trader + ' · ' + a.bestT.ins : '';
  set('kWorst', a.worst != null ? money(a.worst, true) : '–'); $('#kWorstSub').textContent = a.worstT ? a.worstT.trader + ' · ' + a.worstT.ins : '';
  set('kLots', a.lots.toLocaleString('en-US', { maximumFractionDigits: 2 }));
}
function headlines(list, a, all) {
  const ul = $('#heads'); ul.replaceChildren(); const add = t => ul.append(el('li', { text: t }));
  if (!list.length) return add('No trades match the current filters. Press Reset to clear them.');
  const per = [...by(all, t => t.trader)].map(([n, v]) => ({ n, g: agg(v) })).filter(x => x.g.closed);
  if (per.length) { const t = per.reduce((x, y) => y.g.net > x.g.net ? y : x), b = per.reduce((x, y) => y.g.net < x.g.net ? y : x); add('Top trader: ' + t.n + ' (' + money(t.g.net, true) + ' from ' + int(t.g.closed) + ' trades)' + (per.length > 1 ? '. Weakest: ' + b.n + ' (' + money(b.g.net, true) + ').' : '.')); }
  const insN = by(list, t => t.ins), top = [...insN].sort((x, y) => y[1].length - x[1].length)[0];
  add('Most traded: ' + top[0] + ' with ' + pct(top[1].length, list.length).toFixed(0) + '% of trades. Most used timeframe: ' + a.topTf + '.');
  const hrs = by(list, t => new Date(t.entry).getUTCHours()), bh = [...hrs].sort((x, y) => y[1].length - x[1].length)[0];
  add('Busiest entry hour: ' + pad(bh[0]) + ':00 (' + int(bh[1].length) + ' trades). ' + (a.closed ? 'Win rate ' + a.wr.toFixed(0) + '%, profit factor ' + pfTxt(a.pf) + '.' : ''));
  if (a.open) add(int(a.open) + ' position' + (a.open > 1 ? 's are' : ' is') + ' still open, so net profit does not include them yet.');
}
function charts(list, all) {
  const closed = list.filter(t => !t.open && t.exit != null);
  /* cumulative profit */
  const days = [...by(closed, t => dayKey(t.exit))].sort((x, y) => x[0] - y[0]); let run = 0;
  const cum = days.map(([k, v]) => { const d = sum(v.map(t => t.profit)); run += d; return { x: k * 864e5, y: run, day: d, n: v.length }; });
  if (cum.length) cum.unshift({ x: cum[0].x - 864e5, y: 0, day: 0, n: 0 });
  host('chCum', () => lines('chCum', [{ name: 'Cumulative profit', color: 'var(--brand)', pts: cum, area: true }], { money: true, aria: 'Cumulative profit over time', extra: x => { const p = cum.find(q => q.x === x); return p && p.n ? [{ label: 'That day', value: money(p.day, true) + ' (' + p.n + ' closed)' }] : []; } }),
    { head: ['Date', 'Day profit', 'Cumulative'], rows: cum.slice(1).map(p => [fDate(p.x), money(p.day, true), money(p.y, true)]) });
  /* entries vs exits */
  const span = list.length ? (Math.max(...list.map(t => dayKey(t.entry))) - Math.min(...list.map(t => dayKey(t.entry)))) : 0, wk = span > 70, key = k => wk ? weekKey(k) : k;
  const ent = new Map(), ext = new Map(); list.forEach(t => { const k = key(dayKey(t.entry)); ent.set(k, (ent.get(k) || 0) + 1); if (t.exit != null) { const e = key(dayKey(t.exit)); ext.set(e, (ext.get(e) || 0) + 1); } });
  const ks = [...new Set([...ent.keys(), ...ext.keys()])].sort((a, b) => a - b), fill = [], step = wk ? 7 : 1;
  if (ks.length) for (let k = ks[0]; k <= ks[ks.length - 1]; k += step) fill.push(k);
  const mk = m => fill.map(k => ({ x: k * 864e5, y: m.get(k) || 0 }));
  $('#flowNote').textContent = wk ? 'Trades opened and closed per week (week starting Monday).' : 'Trades opened and closed per day.';
  $('#lgFlow').replaceChildren(...[['Entries', 'var(--s1)'], ['Exits', 'var(--s2)']].map(([n, c]) => { const i = el('i'); i.style.borderColor = c; return el('span', {}, i, n); }));
  host('chFlow', () => lines('chFlow', [{ name: 'Entries', color: 'var(--s1)', pts: mk(ent), fmt: int }, { name: 'Exits', color: 'var(--s2)', pts: mk(ext), fmt: int }], { aria: 'Entries and exits over time', xTitle: x => (wk ? 'Week of ' : '') + fDate(x) }),
    { head: [wk ? 'Week of' : 'Date', 'Entries', 'Exits'], rows: fill.map(k => [fDate(k * 864e5), int(ent.get(k) || 0), int(ext.get(k) || 0)]) });
  /* by trader */
  const per = [...by(all, t => t.trader)].map(([n, v]) => ({ n, g: agg(v) })).sort((x, y) => y.g.net - x.g.net);
  host('chTrader', () => hbars('chTrader', per.map(p => ({ label: p.n, value: p.g.net, color: p.g.net >= 0 ? 'var(--gain)' : 'var(--loss)', text: money(p.g.net, true), sel: S.f.trader === p.n, click: () => toggle('trader', p.n),
      tip: [{ label: 'Net profit', value: money(p.g.net, true) }, { label: 'Trades', value: int(p.g.n) }, { label: 'Win rate', value: p.g.closed ? p.g.wr.toFixed(0) + '%' : '–' }] })), { aria: 'Net profit by trader' }),
    { head: ['Trader', 'Net profit', 'Trades', 'Win rate'], rows: per.map(p => [p.n, money(p.g.net, true), int(p.g.n), p.g.closed ? p.g.wr.toFixed(0) + '%' : '–']) });
  /* instruments */
  const insG = [...by(list, t => t.ins)].map(([n, v]) => ({ n, g: agg(v) })).sort((x, y) => y.g.n - x.g.n);
  host('chIns', () => hbars('chIns', insG.map(p => ({ label: p.n, value: p.g.n, color: S.insColor.get(p.n), text: int(p.g.n) + ' · ' + pct(p.g.n, list.length).toFixed(0) + '%', sel: S.f.ins === p.n, click: () => toggle('ins', p.n),
      tip: [{ label: 'Trades', value: int(p.g.n) }, { label: 'Share', value: pct(p.g.n, list.length).toFixed(1) + '%' }, { label: 'Net profit', value: money(p.g.net, true) }, { label: 'Win rate', value: p.g.closed ? p.g.wr.toFixed(0) + '%' : '–' }] })), { aria: 'Trades per instrument' }),
    { head: ['Instrument', 'Trades', 'Share', 'Net profit'], rows: insG.map(p => [p.n, int(p.g.n), pct(p.g.n, list.length).toFixed(1) + '%', money(p.g.net, true)]) });
  host('chInsP', () => columns('chInsP', insG.map(p => ({ label: p.n, value: p.g.net, color: p.g.net >= 0 ? 'var(--gain)' : 'var(--loss)', text: moneyC(p.g.net), sel: S.f.ins === p.n, click: () => toggle('ins', p.n), tip: [{ label: 'Net profit', value: money(p.g.net, true) }, { label: 'Trades', value: int(p.g.n) }] })), { money: true, aria: 'Net profit per instrument' }),
    { head: ['Instrument', 'Net profit'], rows: insG.map(p => [p.n, money(p.g.net, true)]) });
  /* timeframes */
  const tfG = [...by(list, t => t.tf)].map(([n, v]) => ({ n, g: agg(v) })).sort((x, y) => (TF_ORDER.indexOf(x.n) + 1 || 99) - (TF_ORDER.indexOf(y.n) + 1 || 99));
  host('chTf', () => columns('chTf', tfG.map(p => ({ label: p.n, value: p.g.n, color: 'var(--brand)', text: int(p.g.n), sel: S.f.tf === p.n, click: () => toggle('tf', p.n), tip: [{ label: 'Trades', value: int(p.g.n) }, { label: 'Net profit', value: money(p.g.net, true) }, { label: 'Win rate', value: p.g.closed ? p.g.wr.toFixed(0) + '%' : '–' }] })), { aria: 'Trades per timeframe' }),
    { head: ['Timeframe', 'Trades', 'Net profit'], rows: tfG.map(p => [p.n, int(p.g.n), money(p.g.net, true)]) });
  /* hour of day */
  const hr = by(list, t => new Date(t.entry).getUTCHours()), hrRows = Array.from({ length: 24 }, (_, h) => { const v = hr.get(h) || [], g = agg(v); return { label: pad(h), value: v.length, color: 'var(--brand)', text: int(v.length), tip: [{ label: 'Trades opened', value: int(v.length) }, { label: 'Net profit', value: money(g.net, true) }] }; });
  host('chHour', () => columns('chHour', list.length ? hrRows : [], { aria: 'Trades by hour of day' }), { head: ['Hour', 'Trades'], rows: hrRows.map(r => [r.label + ':00', r.text]) });
  /* weekday */
  const dw = by(list, t => new Date(t.entry).getUTCDay()), dwRows = [1, 2, 3, 4, 5, 6, 0].filter(d => d < 6 && d > 0 || dw.has(d)).map(d => { const g = agg(dw.get(d) || []); return { label: DOW[d], value: g.net, color: g.net >= 0 ? 'var(--gain)' : 'var(--loss)', text: moneyC(g.net), tip: [{ label: 'Net profit', value: money(g.net, true) }, { label: 'Trades', value: int(g.n) }] }; });
  host('chDow', () => columns('chDow', list.length ? dwRows : [], { money: true, aria: 'Net profit by weekday' }), { head: ['Weekday', 'Net profit'], rows: dwRows.map(r => [r.label, money(r.value, true)]) });
  /* direction and outcomes */
  const buy = list.filter(t => t.side === 'Buy').length, sell = list.filter(t => t.side === 'Sell').length, a = agg(list);
  segbar('sgSide', [{ label: 'Buy', value: buy, color: 'var(--s1)', on: 'var(--on-s1)' }, { label: 'Sell', value: sell, color: 'var(--s2)', on: 'var(--on-s2)' }]);
  segbar('sgOut', [{ label: 'Winners', value: a.wins, color: 'var(--gain)', on: 'var(--on-gain)' }, { label: 'Losers', value: a.loss, color: 'var(--loss)', on: 'var(--on-loss)' }, { label: 'Open', value: a.open, color: 'var(--mut)', on: 'var(--on-mut)' }]);
}
function toggle(k, v) { S.f[k] = S.f[k] === v ? '' : v; ({ trader: '#fTrader', ins: '#fIns', tf: '#fTf' })[k] && ($({ trader: '#fTrader', ins: '#fIns', tf: '#fTf' }[k]).value = S.f[k]); S.page = 0; render(); }

/* ===== LEADERBOARD ===== */
const LB = [
  ['rank', '#', null], ['trader', 'Trader', g => g.name], ['status', 'Logged in', g => g.statusRank], ['n', 'Trades', g => g.n], ['open', 'Open', g => g.open], ['wr', 'Win %', g => g.wr],
  ['net', 'Net profit', g => g.net], ['pf', 'Profit factor', g => g.pf === Infinity ? 1e9 : g.pf], ['avg', 'Avg trade', g => g.avg], ['best', 'Best', g => g.best ?? -1e9], ['worst', 'Worst', g => g.worst ?? 1e9],
  ['topIns', 'Top instrument', g => g.topIns], ['topTf', 'Top timeframe', g => g.topTf], ['hold', 'Avg hold', g => g.hold ?? -1]
];
function leaderboard(all) {
  const names = [...new Set(S.trades.map(t => t.trader))], g = by(all, t => t.trader);
  let rows = names.map(n => { const x = agg(g.get(n) || []), info = S.traders.get(n) || {}, last = Math.max(0, ...(g.get(n) || []).map(t => Math.max(t.entry, t.exit || 0))); return Object.assign(x, { name: n, info, online: /^(online|active|logged)/i.test(info.status || ''), statusRank: /^(online|active|logged)/i.test(info.status || '') ? 1 : 0, lastSeen: info.login || last }); });
  const col = LB.find(c => c[0] === S.sort.key) || LB[6]; rows.sort((a, b) => { const va = col[2] ? col[2](a) : 0, vb = col[2] ? col[2](b) : 0; return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * S.sort.dir; });
  const t = $('#lb'); t.replaceChildren();
  t.append(el('thead', {}, el('tr', {}, LB.map(([k, label]) => { const th = el('th', { scope: 'col', 'aria-sort': S.sort.key === k ? (S.sort.dir > 0 ? 'ascending' : 'descending') : 'none', class: ['n', 'wr', 'net', 'pf', 'avg', 'best', 'worst', 'hold', 'open'].includes(k) ? 'n' : '' }); if (k === 'rank') th.textContent = label; else { const b = el('button', { type: 'button', text: label + (S.sort.key === k ? (S.sort.dir > 0 ? ' ▲' : ' ▼') : '') }); b.addEventListener('click', () => { S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : (k === 'trader' || k === 'topIns' || k === 'topTf' ? 1 : -1) }; leaderboard(all); }); th.append(b); } return th; }))));
  const body = el('tbody'); rows.forEach((r, i) => {
    const tr = el('tr', { class: 'click' + (S.f.trader === r.name ? ' sel' : ''), tabindex: 0 });
    const cells = [i + 1, r.name, null, int(r.n), int(r.open), r.closed ? r.wr.toFixed(1) + '%' : '–', money(r.net, true), r.closed ? pfTxt(r.pf) : '–', r.closed ? money(r.avg, true) : '–', r.best != null ? money(r.best, true) : '–', r.worst != null ? money(r.worst, true) : '–', r.topIns, r.topTf, dur(r.hold)];
    cells.forEach((c, j) => { const td = el('td'); if (j === 2) { td.append(el('span', { class: 'dot' + (r.online ? ' on' : '') }), r.info.status ? r.info.status : '–', el('span', { class: 'sub', text: r.lastSeen ? ' · ' + (r.info.login ? 'login ' : 'last trade ') + fDT(r.lastSeen) : '' })); } else td.textContent = c; if ([3, 4, 5, 6, 7, 8, 9, 10, 13].includes(j)) td.className = 'n'; if (j === 6 || j === 8 || j === 9 || j === 10) td.classList.add(parseFloat(String(c).replace('−', '-').replace(/[$,+]/g, '')) < 0 ? 'loss' : 'gain'); tr.append(td); });
    const go = () => toggle('trader', r.name); tr.addEventListener('click', go); tr.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }); body.append(tr);
  }); t.append(body);
}

/* ===== TRADE LOG ===== */
function sortedLog(list) {
  const q = S.q.trim().toLowerCase(), r = list.filter(t => !q || (t.trader + ' ' + t.ins + ' ' + t.id + ' ' + t.tf).toLowerCase().includes(q));
  const f = { new: (a, b) => b.entry - a.entry, old: (a, b) => a.entry - b.entry, best: (a, b) => (b.profit ?? -1e12) - (a.profit ?? -1e12), worst: (a, b) => (a.profit ?? 1e12) - (b.profit ?? 1e12) }[S.logSort];
  return r.sort(f);
}
function tradeLog(list) {
  const rows = sortedLog(list), pages = Math.max(1, Math.ceil(rows.length / PAGE)); S.page = Math.min(S.page, pages - 1);
  const t = $('#log'); t.replaceChildren();
  const head = ['Trade', 'Trader', 'Instrument', 'Side', 'Timeframe', 'Lots', 'Entry time', 'Entry price', 'Exit time', 'Exit price', 'Profit', 'Duration', 'Status'];
  t.append(el('thead', {}, el('tr', {}, head.map((h, i) => el('th', { scope: 'col', class: [5, 7, 9, 10, 11].includes(i) ? 'n' : '', text: h })))));
  const body = el('tbody'); rows.slice(S.page * PAGE, S.page * PAGE + PAGE).forEach(x => {
    const tr = el('tr'), cell = (v, cls) => tr.append(el('td', { class: cls || '', text: v }));
    cell(x.id); cell(x.trader); cell(x.ins); cell(x.side); cell(x.tf); cell(String(x.lots), 'n'); cell(fDT(x.entry)); cell(x.entryP != null ? String(x.entryP) : '–', 'n'); cell(fDT(x.exit)); cell(x.exitP != null ? String(x.exitP) : '–', 'n');
    cell(x.profit != null ? money(x.profit, true) : '–', 'n ' + (x.profit > 0 ? 'gain' : x.profit < 0 ? 'loss' : '')); cell(x.exit != null ? dur(x.exit - x.entry) : '–', 'n');
    const td = el('td'); const b = el('span', { class: 'badge', text: x.open ? 'Open' : x.profit > 0 ? 'Win' : 'Loss' }); b.style.color = x.open ? 'var(--mut)' : x.profit > 0 ? 'var(--gain)' : 'var(--loss)'; td.append(b); tr.append(td); body.append(tr);
  });
  if (!rows.length) body.append(el('tr', {}, el('td', { colspan: head.length, text: 'No trades match.' })));
  t.append(body);
  $('#pgInfo').textContent = rows.length ? 'Page ' + (S.page + 1) + ' of ' + pages + ' · ' + int(rows.length) + ' trades' : '0 trades';
  $('#pgPrev').disabled = S.page === 0; $('#pgNext').disabled = S.page >= pages - 1;
}
function exportCsv() {
  const rows = sortedLog(filtered(false)), safe = v => { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const lines = [['TradeID', 'Trader', 'Instrument', 'Side', 'Timeframe', 'Lots', 'EntryTime', 'EntryPrice', 'ExitTime', 'ExitPrice', 'Profit'].join(',')].concat(rows.map(t => [t.id, t.trader, t.ins, t.side, t.tf, t.lots, fDT(t.entry), t.entryP, t.exit != null ? fDT(t.exit) : '', t.exitP, t.profit].map(safe).join(',')));
  const a = el('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: 'gdfx-trades.csv' }); document.body.append(a); a.click(); a.remove();
}

/* ===== LOADING ===== */
function fromBuffer(buf, name) {
  if (!window.XLSX) throw new Error('The Excel reader did not load (check your internet connection) and try again.');
  const d = parseWorkbook(XLSX.read(buf, { type: 'array' }));
  if (!d.trades.length) throw new Error('No trades found in the file.');
  setData(d, name);
}
function fail(e) { const w = $('#warn'); w.hidden = false; w.textContent = e.message || String(e); }
async function loadDefault() {
  try { const r = await fetch('data/trades.xlsx', { cache: 'no-cache' }); if (!r.ok) throw new Error('data/trades.xlsx was not found. Use Upload Excel to load a file.'); fromBuffer(await r.arrayBuffer(), 'data/trades.xlsx'); }
  catch (e) { $('#src').textContent = 'No data loaded'; fail(e); render(); }
}
function readFile(f) { if (!f) return; const rd = new FileReader(); rd.onload = () => { try { fromBuffer(rd.result, 'Uploaded: ' + f.name); } catch (e) { fail(e); } }; rd.readAsArrayBuffer(f); }

/* ===== EVENTS ===== */
function wire() {
  $('#upBtn').addEventListener('click', () => $('#upFile').click());
  $('#upFile').addEventListener('change', e => { readFile(e.target.files[0]); e.target.value = ''; });
  addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
  addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); readFile(e.dataTransfer.files[0]); });
  document.querySelectorAll('#presets button').forEach(b => b.addEventListener('click', () => setPreset(b.dataset.p)));
  const dateIn = (id, k) => $(id).addEventListener('change', e => { const v = e.target.value; S.f[k] = v ? Date.parse(v + 'T00:00:00Z') : null; S.f.preset = ''; document.querySelectorAll('#presets button').forEach(b => b.classList.remove('on')); S.page = 0; render(); });
  dateIn('#fFrom', 'from'); dateIn('#fTo', 'to');
  [['#fTrader', 'trader'], ['#fIns', 'ins'], ['#fTf', 'tf'], ['#fStatus', 'status']].forEach(([id, k]) => $(id).addEventListener('change', e => { S.f[k] = e.target.value; S.page = 0; render(); }));
  $('#fReset').addEventListener('click', () => { Object.assign(S.f, { trader: '', ins: '', tf: '', status: '' }); ['#fTrader', '#fIns', '#fTf', '#fStatus'].forEach(i => $(i).value = ''); setPreset('all'); });
  $('#logQ').addEventListener('input', e => { S.q = e.target.value; S.page = 0; tradeLog(filtered(false)); });
  $('#logSort').addEventListener('change', e => { S.logSort = e.target.value; S.page = 0; tradeLog(filtered(false)); });
  $('#pgPrev').addEventListener('click', () => { S.page--; tradeLog(filtered(false)); }); $('#pgNext').addEventListener('click', () => { S.page++; tradeLog(filtered(false)); });
  $('#csvBtn').addEventListener('click', exportCsv);
  document.querySelectorAll('.tbtn').forEach(b => b.addEventListener('click', () => { const card = b.closest('.card'), on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); if (on) buildTable(card, card.querySelector('.viz').id); else card.querySelector('.tview')?.remove(); }));
  $('#themeBtn').addEventListener('click', () => { const cur = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'), nx = cur === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', nx); try { localStorage.setItem('gdfx_dash_theme', nx); } catch (e) { } });
  addEventListener('scroll', hideTip, { passive: true });
}
wire(); loadDefault();
window.gdfxDash = { S, parseWorkbook, agg, filtered };   // handy for tests and for poking around in the browser console
})();
