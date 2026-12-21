{
// ================= helpers =================
const $ = id => document.getElementById(id);
const num = id => parseFloat($(id).value);
const fmt = (x, d = 2) => (x == null || !Number.isFinite(x)) ? '–' : x.toFixed(d);
const money = x => (x == null || !Number.isFinite(x)) ? '–' : (x < 0 ? '−$' : '$') + Math.abs(x).toFixed(2);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const C = () => ({ blue: css('--blue'), red: css('--red'), amber: '#ffb400', green: css('--green'), ink: css('--ink'), mut: css('--mut'), line: css('--line') });
const stats = (el, items) => { el.innerHTML = items.map(([l, v, c]) => `<div class="stat ${c || ''}"><small>${l}</small><strong>${v}</strong></div>`).join(''); };
const bars = (el, items, max) => {
  const m = max || Math.max(1e-9, ...items.map(i => Math.abs(i[1])));
  el.innerHTML = items.map(([l, v, col, txt]) => `<div class="bar"><span>${l}</span><span><i style="width:${Math.min(100, Math.abs(v) / m * 100)}%;background:${col}"></i></span><span>${txt ?? fmt(v)}</span></div>`).join('');
};
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };

function ticks(a, b, n = 5) {
  const span = b - a; if (!(span > 0)) return [a];
  const s = Math.pow(10, Math.floor(Math.log10(span / n)));
  const e = [1, 2, 2.5, 5, 10].find(m => span / (s * m) <= n) * s;
  const out = []; for (let v = Math.ceil(a / e - 1e-9) * e; v <= b + 1e-9; v += e) out.push(+v.toFixed(10));
  return out;
}
// Simple SVG chart. series: {pts:[[x,y]], color, w, dash, step, label}; dots: {x,y,color,fill,r,ring}; hl: {y,color,label}
function chart(svg, o) {
  const W = Math.max(280, svg.clientWidth || svg.parentNode.clientWidth || 600), H = o.h || 240;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H);
  const L = 52, R = o.right ?? 70, T = 14, B = 34;
  const xs = [], ys = [];
  (o.series || []).forEach(s => s.pts.forEach(p => { if (p[1] != null && Number.isFinite(p[1])) { xs.push(p[0]); ys.push(p[1]); } }));
  (o.dots || []).forEach(d => { xs.push(d.x); ys.push(d.y); });
  (o.hl || []).forEach(h => ys.push(h.y));
  let x0 = o.xmin ?? Math.min(...xs), x1 = o.xmax ?? Math.max(...xs), y0 = o.ymin ?? Math.min(...ys), y1 = o.ymax ?? Math.max(...ys);
  if (!Number.isFinite(x0)) { x0 = 0; x1 = 1; } if (!(x1 > x0)) x1 = x0 + 1;
  if (!Number.isFinite(y0)) { y0 = 0; y1 = 1; } if (!(y1 > y0)) { y0 -= 0.5; y1 += 0.5; }
  const pad = (y1 - y0) * 0.06; if (o.ymin == null) y0 -= pad; if (o.ymax == null) y1 += pad;
  const X = x => L + (x - x0) / (x1 - x0) * (W - L - R), Y = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const c = C(); let g = '';
  const yt = ticks(y0, y1, 5), xt = ticks(x0, x1, Math.max(3, Math.floor((W - L - R) / 80)));
  const yd = o.yd ?? (Math.max(...yt.map(v => (String(v).split('.')[1] || '').length)));
  for (const v of yt) g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="mut" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(Math.min(yd, 4))}</text>`;
  for (const v of xt) g += `<text class="mut" x="${X(v)}" y="${H - B + 16}" text-anchor="middle">${+v.toFixed(4)}</text>`;
  if (o.xlab) g += `<text class="mut" x="${W - R}" y="${H - 2}" text-anchor="end">${esc(o.xlab)}</text>`;
  if (o.ylab) g += `<text class="mut" x="${L}" y="${10}" text-anchor="start">${esc(o.ylab)}</text>`;
  for (const h of (o.hl || [])) g += `<line x1="${L}" x2="${W - R}" y1="${Y(h.y)}" y2="${Y(h.y)}" stroke="${h.color}" stroke-width="2" stroke-dasharray="6 4"/>` + (h.label ? `<text x="${W - R + 4}" y="${Y(h.y) + 4}" style="fill:${h.color}">${esc(h.label)}</text>` : '');
  for (const v of (o.vl || [])) if (v.x >= x0 && v.x <= x1) g += `<line x1="${X(v.x)}" x2="${X(v.x)}" y1="${T}" y2="${H - B}" stroke="${v.color}" stroke-width="2" stroke-dasharray="3 3"/><text x="${X(v.x) + 4}" y="${T + 12}" style="fill:${v.color};font-weight:600">${esc(v.label || '')}</text>`;
  for (const b of (o.bars || [])) g += `<rect x="${X(b.x0)}" y="${Y(b.y)}" width="${Math.max(1, X(b.x1) - X(b.x0) - 1)}" height="${Y(y0 < 0 ? 0 : y0) - Y(b.y)}" fill="${b.color}"/>`;
  const labels = [];
  for (const s of (o.series || [])) {
    let d = '', pen = false, prev = null;
    for (const p of s.pts) {
      if (p[1] == null || !Number.isFinite(p[1]) || p[0] < x0 - 1e-9) { pen = false; prev = null; continue; }
      if (!pen) { d += `M${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`; pen = true; }
      else if (s.step && prev) d += `L${X(p[0]).toFixed(1)} ${Y(prev[1]).toFixed(1)}L${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`;
      else d += `L${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`;
      prev = p;
    }
    if (s.step && prev && s.extend != null) d += `L${X(s.extend).toFixed(1)} ${Y(prev[1]).toFixed(1)}`;
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} ${s.op ? `opacity="${s.op}"` : ''} stroke-linejoin="round"/>`;
    if (s.label && prev) labels.push({ y: Y(prev[1]), x: s.step && s.extend != null ? X(s.extend) : X(prev[0]), t: s.label, color: s.color });
  }
  for (const d of (o.dots || [])) g += `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="${d.r || 4}" fill="${d.fill || 'none'}" stroke="${d.color || c.ink}" stroke-width="${d.sw || 1.5}"/>` + (d.ring ? `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="${(d.r || 4) + 3}" fill="none" stroke="${c.ink}" stroke-width="1.5"/>` : '');
  labels.sort((a, b) => a.y - b.y); for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
  for (const l of labels) g += `<text x="${l.x + 5}" y="${l.y + 4}" style="fill:${l.color};font-weight:600">${esc(l.t)}</text>`;
  svg.innerHTML = g;
}
const redraws = [];
const onResize = fn => redraws.push(fn);
let rt; const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => redraws.forEach(f => { try { f(); } catch (e) { console.error(e); } }), 80); });
ro.observe(document.querySelector('main'));

// ================= routing =================
const views = ['gm', 'learn', 'eo', 'dealer', 'floor', 'lob', 'roll', 'kyle', 'class'];
function route() {
  const h = location.hash.slice(1); const v = views.includes(h) ? h : 'gm';
  for (const s of views) $(s).classList.toggle('on', s === v);
  document.querySelectorAll('#nav a').forEach(a => { if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const cur = document.querySelector('#nav a[aria-current]'); const nav = $('nav');
  if (cur) nav.scrollLeft = cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2;
  redraws.forEach(f => { try { f(); } catch (e) { console.error(e); } });
}
addEventListener('hashchange', route);
const go = v => { if (location.hash !== '#' + v) location.hash = v; else route(); };

// ================= 1. Glosten–Milgrom =================
function gmParams() { return { VL: num('gmVL'), VH: num('gmVH'), d: num('gmD'), mu: num('gmMu') }; }
let gmRevealed = true;
function gmDraw() {
  const p = gmParams(); const q = M.gm(p); const c = C();
  $('gmDv').textContent = fmt(p.d); $('gmMuv').textContent = fmt(p.mu);
  const hide = $('gmPredict').checked && !gmRevealed;
  $('gmGuess').classList.toggle('hide', !$('gmPredict').checked);
  // tree
  const node = (x, y, t, col) => `<circle cx="${x}" cy="${y}" r="7" fill="${col || c.ink}"/><text x="${x}" y="${y - 12}" text-anchor="middle" style="font-weight:600">${t}</text>`;
  const edge = (x1, y1, x2, y2, t) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c.mut}" stroke-width="1.5"/><text class="mut" x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 5}" text-anchor="middle" style="font-style:italic">${t}</text>`;
  let g = '';
  const root = [40, 165];
  const vals = [{ y: 85, lab: `V = ${p.VL}`, pr: fmt(p.d), low: true }, { y: 245, lab: `V = ${p.VH}`, pr: fmt(1 - p.d), low: false }];
  for (const v of vals) {
    g += edge(root[0], root[1], 200, v.y, v.pr) + node(200, v.y, v.lab);
    const types = [{ y: v.y - 40, t: 'Informed', pr: fmt(p.mu), inf: true }, { y: v.y + 40, t: 'Uninformed', pr: fmt(1 - p.mu), inf: false }];
    for (const ty of types) {
      g += edge(200, v.y, 400, ty.y, ty.pr) + node(400, ty.y, ty.t);
      for (const side of ['B', 'S']) {
        const y = ty.y + (side === 'B' ? -18 : 18);
        const cp = ty.inf ? ((v.low && side === 'S') || (!v.low && side === 'B') ? 1 : 0) : 0.5;
        const tp = (v.low ? p.d : 1 - p.d) * (ty.inf ? p.mu : 1 - p.mu) * cp;
        g += `<line x1="400" y1="${ty.y}" x2="600" y2="${y}" stroke="${side === 'B' ? c.blue : c.red}" stroke-width="${1 + 5 * tp}" opacity="${cp ? 1 : .25}"/>`;
        g += `<text class="mut" x="560" y="${y + (side === 'B' ? -4 : 12)}" text-anchor="end" style="font-style:italic">${fmt(cp)}</text>`;
        g += `<text x="608" y="${y + 4}" style="fill:${side === 'B' ? c.blue : c.red};font-weight:600">${side === 'B' ? 'Buy' : 'Sell'}</text><text x="750" y="${y + 4}" text-anchor="end" style="font-weight:800">${tp.toFixed(3)}</text>`;
      }
    }
  }
  g += node(root[0], root[1], 'Value') + `<text class="mut" x="750" y="14" text-anchor="end">total probability</text>`;
  $('gmTree').innerHTML = g;
  const H = v => hide ? '?' : v;
  $('gmOut').innerHTML = `<div class="stats">
    <div class="stat"><small>Pr(buy)</small><strong>${H(fmt(q.pB, 3))}</strong></div>
    <div class="stat"><small>Pr(V<sub>L</sub> | buy)</small><strong>${H(fmt(q.dB, 3))}</strong></div>
    <div class="stat b"><small>Bid = E[V | sell]</small><strong>${H(fmt(q.bid))}</strong></div>
    <div class="stat r"><small>Ask = E[V | buy]</small><strong>${H(fmt(q.ask))}</strong></div>
    <div class="stat a"><small>Spread</small><strong>${H(fmt(q.spread))}</strong></div></div>`;
  if (hide) $('gmBars').innerHTML = '<p class="note">Hidden until you check your quotes.</p>';
  else bars($('gmBars'), [['Loss to informed', -q.infLoss, c.red, fmt(-q.infLoss, 3)], ['Gain from uninformed', q.uninfGain, c.blue, fmt(q.uninfGain, 3)], ['Net', q.uninfGain - q.infLoss, c.amber, fmt(q.uninfGain - q.infLoss, 3)]]);
  const pts = []; for (let m = 0; m <= 0.99; m += 0.01) pts.push([m, M.gm({ ...p, mu: m }).spread]);
  chart($('gmMuChart'), { series: [{ pts, color: c.amber, w: 3, label: 'spread' }], dots: hide ? [] : [{ x: p.mu, y: q.spread, fill: c.ink, color: c.ink, r: 5 }], xlab: 'informed share μ', ylab: 'spread', ymin: 0 });
}
['gmVL', 'gmVH', 'gmD', 'gmMu'].forEach(id => $(id).addEventListener('input', () => { gmRevealed = !$('gmPredict').checked; $('gmFeedback').innerHTML = ''; gmDraw(); }));
$('gmPredict').addEventListener('change', () => { gmRevealed = !$('gmPredict').checked; $('gmFeedback').innerHTML = ''; gmDraw(); });
$('gmCheck').addEventListener('click', () => {
  const q = M.gm(gmParams()), b = num('gmGB'), a = num('gmGA');
  if (!Number.isFinite(a) || !Number.isFinite(b)) { $('gmFeedback').innerHTML = '<div class="msg bad">Enter both a bid and an ask.</div>'; return; }
  const eb = Math.abs(b - q.bid), ea = Math.abs(a - q.ask), good = eb < 0.01 && ea < 0.01;
  $('gmFeedback').innerHTML = `<div class="msg ${good ? 'ok' : 'bad'}">${good ? 'Exactly right.' : `Your bid is off by ${fmt(eb)} and your ask by ${fmt(ea)}.`} The answer is bid ${fmt(q.bid)}, ask ${fmt(q.ask)}.</div>`;
  gmRevealed = true; gmDraw();
});
onResize(gmDraw);

// ================= 2. Sequential learning =================
const L = { trades: [], seed: 1, fixedV: null };
function lParams() { return { VL: num('lVL'), VH: num('lVH'), d0: num('lD'), mu: num('lMu') }; }
// Replays the stored trade list; model trades are drawn from the seed, forced trades are fixed.
function lPath() {
  const p = lParams(); const r = M.rng(L.seed);
  const low = L.fixedV != null ? L.fixedV === p.VL : r() < p.d0; const V = low ? p.VL : p.VH;
  let d = p.d0; const rows = []; let pnlI = 0, pnlU = 0, pnlF = 0;
  for (const t of L.trades) {
    const q = M.gm({ VL: p.VL, VH: p.VH, d, mu: p.mu });
    let type = t.type, side = t.side;
    if (!side) { type = r() < p.mu ? 'I' : 'U'; side = type === 'I' ? (low ? 'S' : 'B') : (r() < 0.5 ? 'B' : 'S'); } else { r(); r(); }
    const price = side === 'B' ? q.ask : q.bid, dealer = side === 'B' ? price - V : V - price;
    if (type === 'I') pnlI += dealer; else if (type === 'U') pnlU += dealer; else pnlF += dealer;
    d = side === 'B' ? q.dB : q.dS;
    rows.push({ i: rows.length + 1, bid: q.bid, ask: q.ask, spread: q.spread, side, type, price, d, EV: d * p.VL + (1 - d) * p.VH });
  }
  return { V, rows, pnlI, pnlU, pnlF, p };
}
function lDraw() {
  const P = lPath(), p = P.p, c = C(), rv = $('lReveal').checked;
  $('lDv').textContent = fmt(p.d0); $('lMuv').textContent = fmt(p.mu);
  const last = P.rows[P.rows.length - 1], q0 = M.gm({ VL: p.VL, VH: p.VH, d: last ? last.d : p.d0, mu: p.mu });
  stats($('lStats'), [['Trades so far', P.rows.length], ['Next bid', fmt(q0.bid), 'b'], ['Next ask', fmt(q0.ask), 'r'], ['Spread', fmt(q0.spread), 'a'], ['True value', rv ? fmt(P.V) : 'hidden', 'g']]);
  const pts = k => [[0, k === 'EV' ? p.d0 * p.VL + (1 - p.d0) * p.VH : M.gm({ VL: p.VL, VH: p.VH, d: p.d0, mu: p.mu })[k]]].concat(P.rows.map(r => [r.i, k === 'EV' ? r.EV : M.gm({ VL: p.VL, VH: p.VH, d: r.d, mu: p.mu })[k]]));
  chart($('lQuotes'), {
    h: 260, xlab: 'trade number', ylab: 'quotes after each trade', xmin: 0, xmax: Math.max(10, P.rows.length),
    series: [{ pts: pts('ask'), color: c.red, label: 'ask', step: true }, { pts: pts('bid'), color: c.blue, label: 'bid', step: true }, { pts: pts('EV'), color: c.mut, dash: '4 4', label: 'E[V]' }],
    dots: P.rows.map(r => ({ x: r.i, y: r.price, color: r.side === 'B' ? c.blue : c.red, fill: rv && r.type === 'I' ? c.ink : (r.side === 'B' ? c.blue : c.red), r: rv && r.type === 'I' ? 5 : 3.5 })),
    hl: rv ? [{ y: P.V, color: c.green, label: 'V' }] : []
  });
  chart($('lBelief'), { h: 170, xlab: 'trade number', ylab: 'belief Pr(V = VL)', xmin: 0, xmax: Math.max(10, P.rows.length), ymin: 0, ymax: 1, series: [{ pts: [[0, p.d0]].concat(P.rows.map(r => [r.i, r.d])), color: c.amber, w: 3, label: 'δ' }] });
  if (rv) bars($('lPnl'), [['vs informed', P.pnlI, c.red], ['vs uninformed', P.pnlU, c.blue], ['vs forced trades', P.pnlF, c.mut], ['Total', P.pnlI + P.pnlU + P.pnlF, c.amber]]);
  else $('lPnl').innerHTML = '<p class="note">Tick "Reveal" to see the dealer\'s profit and loss.</p>';
  $('lTable').innerHTML = '<thead><tr><th>#</th><th>Bid</th><th>Ask</th><th>Trade</th><th>Price</th><th>Type</th><th>δ after</th></tr></thead><tbody>' +
    P.rows.map(r => `<tr><td>${r.i}</td><td>${fmt(r.bid)}</td><td>${fmt(r.ask)}</td><td>${r.side === 'B' ? 'buy' : 'sell'}</td><td>${fmt(r.price)}</td><td>${rv ? ({ I: 'informed', U: 'uninformed', F: 'forced' }[r.type]) : '?'}</td><td>${fmt(r.d, 4)}</td></tr>`).join('') + '</tbody>';
}
const lReset = () => { L.trades = []; L.seed = Math.round(num('lSeed')) || 1; L.fixedV = null; lDraw(); };
$('lNew').addEventListener('click', () => { $('lSeed').value = Math.floor(Math.random() * 1e6); $('lReveal').checked = false; lReset(); });
$('lSeed').addEventListener('change', lReset);
['lVL', 'lVH', 'lD', 'lMu'].forEach(id => $(id).addEventListener('input', lDraw));
$('lStep').addEventListener('click', () => { L.trades.push({}); lDraw(); });
$('lRun').addEventListener('click', () => { for (let i = 0; i < 10; i++) L.trades.push({}); lDraw(); });
$('lForceB').addEventListener('click', () => { L.trades.push({ side: 'B', type: 'F' }); lDraw(); });
$('lForceS').addEventListener('click', () => { L.trades.push({ side: 'S', type: 'F' }); lDraw(); });
$('lReveal').addEventListener('change', lDraw);
$('lWorkbook').addEventListener('click', () => {
  $('lVL').value = 100; $('lVH').value = 150; $('lD').value = 0.5; $('lMu').value = 0.3;
  L.fixedV = 100; L.trades = 'SSBSSSSSSSSS'.split('').map(s => ({ side: s, type: 'F' })); lDraw();
});
$('lMcN').addEventListener('input', () => $('lMcNv').textContent = $('lMcN').value);
let lMcData = null;
function lMcDraw() {
  if (!lMcData) { $('lMcChart').innerHTML = ''; return; }
  const cols = [C().blue, C().amber, C().red, C().ink];
  chart($('lMcChart'), { h: 260, xlab: 'trade number', ylab: 'average |E[V] − V|', ymin: 0, series: lMcData.map((s, i) => ({ pts: s.pts, color: cols[i % 4], w: 2.5, label: 'μ = ' + s.mu })) });
}
$('lMc').addEventListener('click', () => {
  const p = lParams(), n = +$('lMcN').value, mus = [...new Set([0.1, 0.3, 0.5, p.mu])].sort();
  lMcData = mus.map(mu => {
    const err = new Array(n + 1).fill(0);
    for (let k = 0; k < 500; k++) {
      const P = M.gmPath({ VL: p.VL, VH: p.VH, d0: p.d0, mu, n, seed: 1000 + k });
      err[0] += Math.abs(p.d0 * p.VL + (1 - p.d0) * p.VH - P.V);
      P.rows.forEach((r, i) => err[i + 1] += Math.abs(r.EV - P.V));
    }
    return { mu, pts: err.map((e, i) => [i, e / 500]) };
  });
  lMcDraw();
});
$('lMcNv').textContent = $('lMcN').value;
onResize(lDraw); onResize(lMcDraw);

// ================= 3. Easley–O'Hara =================
const E = { trades: [], state: null, overlay: [] , rng: M.rng(42) };
function eParams() { return { V: num('eV'), Vup: num('eUp'), Vdn: num('eDn'), mu: num('eMu'), th0: num('eTh'), d0: num('eDl') }; }
function eMake() {
  const p = eParams(); $('eCounts').classList.toggle('hide', $('eSrc').value !== 'counts'); $('eModel').classList.toggle('hide', $('eSrc').value === 'counts');
  if ($('eSrc').value === 'counts') {
    const base = [...Array(Math.max(0, +$('eB').value | 0)).fill('B'), ...Array(Math.max(0, +$('eS').value | 0)).fill('S'), ...Array(Math.max(0, +$('eN').value | 0)).fill('N')];
    E.trades = M.shuffle(base, E.rng); E.state = null;
  } else { const d = M.eoDraw(p, Math.min(400, +$('eNt').value | 0), E.rng); E.trades = d.trades; E.state = d.state; }
  E.overlay = [];
  eDraw();
}
function eDraw() {
  const p = eParams(), c = C(); const rows = M.eoPath(p, E.trades); const end = rows[rows.length - 1];
  const cnt = s => E.trades.filter(t => t === s).length;
  stats($('eStats'), [['Buys / sells / none', `${cnt('B')} / ${cnt('S')} / ${cnt('N')}`], ['Final θ', fmt(end.th, 4), 'a'], ['Final δ', fmt(end.d, 4)], ['Final bid', fmt(end.bid), 'b'], ['Final ask', fmt(end.ask), 'r']]);
  const ov = E.overlay.flatMap(o => [{ pts: o.map(r => [r.i, r.th]), color: c.amber, w: 1, op: 0.35 }, { pts: o.map(r => [r.i, r.d]), color: c.ink, w: 1, op: 0.25 }]);
  chart($('eBelief'), { h: 230, ymin: 0, ymax: 1, xmin: 0, xlab: 'interval', ylab: 'beliefs', series: ov.concat([{ pts: rows.map(r => [r.i, r.th]), color: c.amber, w: 3, label: 'θ news' }, { pts: rows.map(r => [r.i, r.d]), color: c.ink, w: 2, label: 'δ bad' }]) });
  const ovq = E.overlay.flatMap(o => [{ pts: o.map(r => [r.i, r.ask]), color: c.red, w: 1, op: .3 }, { pts: o.map(r => [r.i, r.bid]), color: c.blue, w: 1, op: .3 }]);
  chart($('eQuotes'), { h: 230, xmin: 0, xlab: 'interval', ylab: 'quotes', series: ovq.concat([{ pts: rows.map(r => [r.i, r.ask]), color: c.red, label: 'ask' }, { pts: rows.map(r => [r.i, r.bid]), color: c.blue, label: 'bid' }]), hl: E.state ? [] : [] });
  $('eHidden').textContent = $('eSrc').value === 'model' ? `Hidden state this time: ${E.state === 'none' ? 'no news' : E.state + ' news'}.` : 'Every ordering of the same counts ends at the same beliefs, because Bayesian updating depends only on the counts.';
}
$('eGo').addEventListener('click', eMake);
$('eSrc').addEventListener('change', eMake);
['eB', 'eS', 'eN', 'eNt'].forEach(id => $(id).addEventListener('change', eMake));
['eV', 'eUp', 'eDn', 'eMu', 'eTh', 'eDl'].forEach(id => $(id).addEventListener('input', () => { E.overlay = []; eDraw(); }));
$('eMany').addEventListener('click', () => {
  const p = eParams(); E.overlay = [];
  for (let k = 0; k < 20; k++) E.overlay.push(M.eoPath(p, $('eSrc').value === 'counts' ? M.shuffle(E.trades.slice(), E.rng) : M.eoDraw(p, E.trades.length, E.rng).trades));
  eDraw();
});
const sheet = (mu, b, s, n) => { $('eSrc').value = 'counts'; Object.entries({ eV: 25, eUp: 27, eDn: 18, eMu: mu, eTh: .5, eDl: .5, eB: b, eS: s, eN: n }).forEach(([k, v]) => $(k).value = v); eMake(); };
$('eSheet1').addEventListener('click', () => sheet(0.1, 32, 32, 56));
$('eSheet2').addEventListener('click', () => sheet(0.3, 32, 56, 32));
onResize(eDraw);

// ---- PIN ----
const PIN = { data: null, fit: null, reps: null, truth: null };
function pTruth() { return { alpha: num('pA'), delta: num('pD'), mu: num('pMu'), eb: num('pEb'), es: num('pEs'), days: Math.min(2000, Math.max(10, num('pDays') | 0)) }; }
function pDraw() {
  const c = C(), T = PIN.truth; if (!PIN.data) return;
  const f = PIN.fit, rows = [['α', T.alpha, f.alpha], ['δ', T.delta, f.delta], ['μ', T.mu, f.mu], ['ε<sub>b</sub>', T.eb, f.eb], ['ε<sub>s</sub>', T.es, f.es], ['PIN', M.pinOf(T), f.pin]];
  $('pOut').innerHTML = `<div class="stats"><div class="stat g"><small>True PIN</small><strong>${fmt(M.pinOf(T), 3)}</strong></div><div class="stat a"><small>Estimated PIN</small><strong>${fmt(f.pin, 3)}</strong></div><div class="stat"><small>Days</small><strong>${PIN.data.length}</strong></div></div>
  <table><thead><tr><th>Parameter</th><th>True</th><th>Estimate</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${fmt(r[1], 3)}</td><td>${fmt(r[2], 3)}</td></tr>`).join('')}</tbody></table>`;
  const show = $('pShow').checked, col = { none: c.mut, good: c.blue, bad: c.red };
  chart($('pScatter'), { h: 280, right: 20, xlab: 'buys per day', ylab: 'sells per day', series: [], dots: PIN.data.map(d => ({ x: d.B, y: d.S, color: show ? col[d.type] : c.ink, fill: show ? col[d.type] : 'none', r: 3.5 })) });
  if (PIN.reps) {
    const v = PIN.reps, lo = 0, hi = Math.max(0.6, ...v) , nb = 24, w = (hi - lo) / nb, h = new Array(nb).fill(0);
    v.forEach(x => h[Math.min(nb - 1, Math.floor((x - lo) / w))]++);
    chart($('pHist'), { h: 200, right: 60, ymin: 0, xmin: lo, xmax: hi, xlab: `PIN estimates from ${v.length} samples`, ylab: 'count', series: [], bars: h.map((n, i) => ({ x0: lo + i * w, x1: lo + (i + 1) * w, y: n, color: c.amber })), hl: [] });
    const svg = $('pHist'); const W = svg.viewBox.baseVal.width; // true PIN marker
    const X = x => 52 + (x - lo) / (hi - lo) * (W - 52 - 60);
    svg.insertAdjacentHTML('beforeend', `<line x1="${X(M.pinOf(T))}" x2="${X(M.pinOf(T))}" y1="14" y2="166" stroke="${c.green}" stroke-width="3"/><text x="${X(M.pinOf(T)) + 5}" y="26" style="fill:${c.green};font-weight:600">true PIN</text>`);
  } else $('pHist').innerHTML = '';
}
$('pSim').addEventListener('click', () => {
  const T = pTruth(); PIN.truth = T; PIN.reps = null;
  PIN.data = M.pinSim({ ...T, seed: num('pSeed') | 0 }); PIN.fit = M.pinFit(PIN.data); pDraw();
});
$('pRep').addEventListener('click', () => {
  const T = pTruth(); PIN.truth = T; PIN.reps = []; const btn = $('pRep'); btn.disabled = true;
  let k = 0; const base = (num('pSeed') | 0) * 1000;
  const stepRep = () => {
    for (let j = 0; j < 2 && k < 40; j++, k++) PIN.reps.push(M.pinFit(M.pinSim({ ...T, seed: base + k + 1 })).pin);
    btn.textContent = `Running… ${k} of 40`;
    if (!PIN.data) { PIN.data = M.pinSim({ ...T, seed: num('pSeed') | 0 }); PIN.fit = M.pinFit(PIN.data); }
    pDraw();
    if (k < 40) setTimeout(stepRep, 0); else { btn.disabled = false; btn.textContent = 'Repeat 40 samples'; }
  };
  stepRep();
});
$('pShow').addEventListener('change', pDraw);
onResize(pDraw);

// ================= 3b. Dealer lab =================
const DL = { eng: null, run: false, timer: 0, lock: null, sc: null, seed: 1, acc: 0, last: 0, raf: 0 };
$('dScen').innerHTML = M.DEALER_SCEN.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
function dPar() {
  const p = { model: $('dModel').value, states: $('dStates').value, mu: num('dMu'), eps: num('dEps'), theta: num('dTheta'), c: num('dC'), gam: num('dGam'), delta: num('dDel') };
  if (p.states === 'two') {
    p.vd = num('dVd'); p.vu = num('dVu'); if (!Number.isFinite(p.vd)) p.vd = 49; if (!Number.isFinite(p.vu)) p.vu = 51;
    if (p.vu < p.vd) [p.vd, p.vu] = [p.vu, p.vd];
    p.v0 = Number.isFinite(num('dV0')) ? num('dV0') : (p.vd + p.vu) / 2;
  }
  return p;
}
function dFromAnalysts() { if (!DL.eng) return; const { mean, sd } = M.dealerStats(DL.eng.w); $('dVd').value = (mean - sd).toFixed(2); $('dVu').value = (mean + sd).toFixed(2); $('dV0').value = mean.toFixed(2); }
function dNewWorld() { dReset(); dFromAnalysts(); dReset(); }
function dLabels() { $('dMuv').textContent = fmt(num('dMu')); $('dEpsv').textContent = fmt(num('dEps')); $('dThetav').textContent = fmt(num('dTheta')); $('dCv').textContent = fmt(num('dC')); $('dGamv').textContent = fmt(num('dGam'), 3); $('dEoBox').classList.toggle('hide', $('dModel').value !== 'EO'); $('dDelv').textContent = fmt(num('dDel')); $('dTwoBox').classList.toggle('hide', $('dStates').value !== 'two'); $('dV0Box').classList.toggle('hide', $('dModel').value !== 'EO'); }
function dWorldFromUi() {
  const base = M.dealerScen($('dScen').value);
  const N = DL.lock ? (DL.lock.dN || 200) : (+$('dN').value || 200);
  if (DL.lock) return { ...base, N };
  const k = Math.max(2, Math.min(10, Math.round(num('dK')) || base.K));
  return { ...base, N, K: k, sdF: Math.max(0.1, num('dSdF') || base.sdF), sI: Math.max(0, Math.min(0.95, num('dSI'))), edge: Math.max(0.5, num('dEdge') || 1), rival: $('dRival').checked, outlier: k === base.K ? base.outlier : 0 };
}
function dFillWorld() { const s = M.dealerScen($('dScen').value); $('dK').value = s.K; $('dSdF').value = s.sdF; $('dSI').value = s.sI; $('dEdge').value = s.edge; $('dRival').checked = s.rival; $('dDesc').textContent = s.desc; }
function dReset() {
  clearInterval(DL.timer); cancelAnimationFrame(DL.raf); DL.run = false;
  DL.sc = dWorldFromUi(); DL.seed = DL.lock ? DL.lock.seed : (Math.round(num('dSeed')) || 1);
  DL.eng = M.DealerEngine(M.dealerWorld(DL.sc, DL.seed), dPar());
  $('dStart').disabled = false; $('dStart').textContent = 'Start'; $('dPause').disabled = true; $('dStep').disabled = false;
  $('dResult').innerHTML = ''; dDraw();
}
function dDraw() {
  const e = DL.eng, st = e.st, w = e.w, c = C(), q = e.quote(), done = st.done;
  const mid = st.rows.length ? (q.bid + q.ask) / 2 : q.m;
  const rq = e.rquote();
  const pnlMid = st.cash + st.inv * (done ? w.V : q.m);
  const L = st.rows[st.rows.length - 1];
  if (L) {
    const who = done ? (L.g === 'noise' ? 'a noise trader' : L.g === 'right' ? `an informed trader following A${L.k + 1} (the right analyst)` : `an informed trader following A${L.k + 1}`) : 'a trader';
    const venue = L.mine ? 'from you' : 'from the competing dealer';
    $('dLast').innerHTML = `<b>Trader ${L.i}</b>: ${who} ${L.side > 0 ? `<b style="color:${c.blue}">bought</b> at ${fmt(L.price)} ${venue}` : L.side < 0 ? `<b style="color:${c.red}">sold</b> at ${fmt(L.price)} ${L.mine ? 'to you' : 'to the competing dealer'}` : 'looked at the quotes and did not trade'}. Your quotes are now ${fmt(q.bid)} / ${fmt(q.ask)}${rq ? `; the other dealer's are ${fmt(rq.bid)} / ${fmt(rq.ask)}` : ''}.`;
  } else $('dLast').textContent = 'Press Start. Traders arrive one at a time.';
  stats($('dStats'), [['Trader', `${st.i} of ${DL.sc.N}`], ['Your bid / ask', `${fmt(q.bid)} / ${fmt(q.ask)}`, 'b']].concat(rq ? [['Other dealer bid / ask', `${fmt(rq.bid)} / ${fmt(rq.ask)}`]] : []).concat([['Inventory', st.inv.toLocaleString()], [done ? 'Profit at announced value' : 'Profit at your model value', money(pnlMid), 'a'], ['Trades won', `${st.share}`]]));
  // analysts strip with the dealer's beliefs
  const svg = $('dAnalysts'), W = Math.max(280, svg.clientWidth || 600), H = 200; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H);
  const two = st.par.states === 'two', F = w.F, V = q.vals;
  let lo = Math.min(...F, ...V, q.bid) - 0.5, hi = Math.max(...F, ...V, q.ask) + 0.5;
  if (DL.drag) ({ lo, hi } = DL.drag); // keep the scale still while a value is being dragged
  const X = x => 30 + (x - lo) / (hi - lo) * (W - 60); DL.scale = { lo, hi, W };
  const mean = F.reduce((a, b) => a + b, 0) / F.length, sd = Math.sqrt(F.reduce((a, b) => a + (b - mean) ** 2, 0) / F.length);
  const base = 150; let g = `<rect x="${X(mean - sd)}" y="${base - 6}" width="${X(mean + sd) - X(mean - sd)}" height="12" fill="${c.line}"/><line x1="30" x2="${W - 30}" y1="${base}" y2="${base}" stroke="${c.mut}"/>`;
  g += `<line x1="${X(mean)}" x2="${X(mean)}" y1="${base - 14}" y2="${base + 14}" stroke="${c.ink}" stroke-width="2"/><text x="30" y="${H - 2}" class="mut">Analysts' mean ${fmt(mean)} (black tick), dispersion ${fmt(sd)} (grey band). Bars: your model's belief in each ${two ? 'value' : 'analyst'}.${two && !done ? ' Drag a diamond to move it.' : ''}</text>`;
  V.forEach((v, j) => {
    if (!two && j === q.none) return;
    const x = X(v), b = st.pi[j], h = 90 * b;
    g += `<rect x="${x - 7}" y="${base - 10 - h}" width="14" height="${h}" fill="${c.amber}" opacity="${two ? 0.85 : 1}"/>`;
    g += `<text x="${x}" y="${base - 16 - h}" text-anchor="middle" style="font-weight:600">${two ? esc(q.names[j]) + ' ' : ''}${(b * 100).toFixed(0)}%</text>`;
    if (two) g += `<g class="dDia" data-k="${j}" style="cursor:${done ? 'default' : 'ew-resize'}"><rect x="${x - 14}" y="${base - 30}" width="28" height="48" fill="transparent"/><path d="M${x} ${base - (DL.drag && DL.drag.k === j ? 10 : 7)} l${DL.drag && DL.drag.k === j ? 10 : 7} ${DL.drag && DL.drag.k === j ? 10 : 7} l-${DL.drag && DL.drag.k === j ? 10 : 7} ${DL.drag && DL.drag.k === j ? 10 : 7} l-${DL.drag && DL.drag.k === j ? 10 : 7} -${DL.drag && DL.drag.k === j ? 10 : 7}z" fill="${c.amber}" stroke="${c.ink}" stroke-width="1.5"/></g>`;
  });
  const order = F.map((f, j) => j).sort((a, b) => F[a] - F[b]);
  order.forEach((j, n) => {
    const x = X(F[j]), right = done && j === w.right, r = two ? 4 : 6;
    g += `<circle cx="${x}" cy="${base}" r="${r}" fill="${right ? c.green : c.ink}"/>` + (right ? `<circle cx="${x}" cy="${base}" r="11" fill="none" stroke="${c.green}" stroke-width="3"/>` : '');
    g += `<text x="${x}" y="${base + (n % 2 ? 34 : 20)}" text-anchor="middle" class="mut">A${j + 1} ${fmt(F[j])}</text>`;
  });
  g += `<line x1="${X(q.bid)}" x2="${X(q.bid)}" y1="20" y2="${base}" stroke="${c.blue}" stroke-width="2"/><text x="${X(q.bid) - 4}" y="16" text-anchor="end" style="fill:${c.blue};font-weight:600">bid ${fmt(q.bid)}</text>`;
  g += `<line x1="${X(q.ask)}" x2="${X(q.ask)}" y1="20" y2="${base}" stroke="${c.red}" stroke-width="2"/><text x="${X(q.ask) + 4}" y="16" style="fill:${c.red};font-weight:600">ask ${fmt(q.ask)}</text>`;
  if (rq) for (const [v, col] of [[rq.bid, c.blue], [rq.ask, c.red]]) g += `<line x1="${X(v)}" x2="${X(v)}" y1="40" y2="${base}" stroke="${col}" stroke-width="2" stroke-dasharray="4 3" opacity=".7"/>`;
  if (rq) g += `<text x="${W - 30}" y="${H - 18}" text-anchor="end" class="mut">dashed: other dealer ${fmt(rq.bid)} / ${fmt(rq.ask)}</text>`;
  if (st.par.model === 'EO') g += `<text x="${W - 30}" y="34" text-anchor="end" class="mut">belief in no news: ${(st.pi[q.none] * 100).toFixed(0)}%</text>`;
  svg.innerHTML = g;
  const rows = st.rows, ser = [{ pts: rows.map(r => [r.i, r.ask]), color: c.red, label: 'your ask', step: true }, { pts: rows.map(r => [r.i, r.bid]), color: c.blue, label: 'your bid', step: true }];
  if (DL.sc.rival) ser.push({ pts: rows.map(r => [r.i, r.rask]), color: c.red, w: 2, dash: '6 4', step: true, label: 'other ask' }, { pts: rows.map(r => [r.i, r.rbid]), color: c.blue, w: 2, dash: '6 4', step: true, label: 'other bid' });
  const col = r => !done ? c.ink : r.g === 'noise' ? c.mut : r.g === 'right' ? c.green : c.amber;
  chart($('dQuotes'), { h: 260, xmin: 0, xmax: DL.sc.N, xlab: 'trader number', ylab: DL.sc.rival ? 'quotes: solid yours, dashed the other dealer' : 'quotes', right: 90, series: ser,
    dots: rows.filter(r => r.side).map(r => ({ x: r.i, y: r.price, r: r.mine ? 4 : 3, fill: r.mine ? col(r) : 'none', color: col(r), ring: !done && r === L })), hl: done ? [{ y: w.V, color: c.green, label: 'announced' }] : [] });
}
function dTick(now) {
  if (!DL.run) return;
  DL.acc += (now - DL.last) / 1000 * (+$('dSpeed').value); DL.last = now;
  let n = 0; while (DL.acc >= 1 && !DL.eng.st.done && n < 20) { DL.eng.step(); DL.acc -= 1; n++; }
  if (n) dDraw();
  if (DL.eng.st.done) { dClose(); return; }
  DL.raf = requestAnimationFrame(dTick);
}
$('dStart').addEventListener('click', () => {
  if (DL.lock && DL.lock.once && cls.myRun(DL.lock.code)) { $('dResult').innerHTML = '<div class="msg bad">You have already played this session. Only one attempt is allowed.</div>'; return; }
  if (DL.eng.st.done) dReset();
  DL.run = true; DL.acc = DL.eng.st.i === 0 ? 1 : 0; DL.last = performance.now(); $('dStart').disabled = true; $('dPause').disabled = false;
  DL.raf = requestAnimationFrame(dTick);
});
$('dPause').addEventListener('click', () => { DL.run = false; cancelAnimationFrame(DL.raf); $('dStart').disabled = false; $('dStart').textContent = 'Continue'; $('dPause').disabled = true; $('dStep').disabled = false; });
$('dStep').addEventListener('click', () => { if (DL.eng.st.done) return; DL.eng.step(); DL.acc = 0; dDraw(); if (DL.eng.st.done) dClose(); });
$('dReset').addEventListener('click', () => { if (DL.lock && DL.eng.st.i > 0) return; dReset(); });
function dClose() {
  DL.run = false; cancelAnimationFrame(DL.raf);
  $('dStart').disabled = false; $('dStart').textContent = 'Play again'; $('dPause').disabled = true; $('dStep').disabled = true;
  const r = DL.eng.result(), w = DL.eng.w, c = C(); dDraw();
  const G = r.grp, lab = { noise: 'Noise traders', right: `Informed, following the right analyst (A${w.right + 1})`, wrong: 'Informed, following wrong analysts' };
  const items = ['noise', 'right', 'wrong'].map(k => [lab[k] + ` (${G[k].n} trades)`, G[k].pnl, G[k].pnl >= 0 ? c.blue : c.red, money(G[k].pnl)]);
  $('dResult').innerHTML = `<div class="msg ok"><b>Announcement:</b> the value is ${fmt(w.V)}, as analyst A${w.right + 1} forecast. You end with ${r.inv.toLocaleString()} shares and a profit of <b>${money(r.pnl)}</b>${r.rival != null ? `; the competing dealer made ${money(r.rival)}` : ''}. Your average spread was ${fmt(r.avgSpread)}, and ${r.lostNoise} of ${r.arrNoise} noise traders walked away. ${r.beliefRight == null ? `Your model's final estimate of the value was ${fmt(r.finalValue)}.` : `At the end you gave the right analyst ${(r.beliefRight * 100).toFixed(0)}% probability.`}</div>
    <h3 style="margin-top:14px">Your profit by counterparty</h3><div class="bars" id="dBars"></div><p class="note">On the quote chart, green trades came from the right analyst's followers, amber from followers of wrong analysts, grey from noise traders. Filled dots traded with you.</p>`;
  bars($('dBars'), items);
  if (DL.lock) cls.submit(DL.lock, { task: 'dealer', log: DL.eng.st.log, res: r });
}
let dParT;
['dModel', 'dStates', 'dVd', 'dVu', 'dV0', 'dDel', 'dMu', 'dEps', 'dTheta', 'dC', 'dGam'].forEach(id => $(id).addEventListener('input', () => {
  dLabels();
  if (!DL.eng || DL.eng.st.done) return;
  if (DL.eng.st.i === 0) { dReset(); return; }
  clearTimeout(dParT); dParT = setTimeout(() => { DL.eng.setPar(dPar()); dDraw(); }, 150); // one log entry per pause in dragging
}));
// drag V down / V up / V0 on the belief strip
(() => {
  const svg = $('dAnalysts'), ids = ['dVd', 'dVu', 'dV0'];
  const valAt = ev => { const r = svg.getBoundingClientRect(), S = DL.scale, x = (ev.clientX - r.left) / r.width * S.W; return S.lo + (x - 30) / (S.W - 60) * (S.hi - S.lo); };
  svg.addEventListener('pointerdown', ev => {
    const g = ev.target.closest('.dDia'); if (!g || !DL.eng || DL.eng.st.done || $('dStates').value !== 'two') return;
    ev.preventDefault(); svg.setPointerCapture(ev.pointerId);
    DL.drag = { k: +g.dataset.k, lo: DL.scale.lo, hi: DL.scale.hi }; dDraw();
  });
  svg.addEventListener('pointermove', ev => {
    if (!DL.drag) return;
    let v = Math.round(valAt(ev) * 100) / 100; v = Math.max(DL.drag.lo, Math.min(DL.drag.hi, v));
    const k = DL.drag.k;
    if (k === 0) v = Math.min(v, num('dVu') - 0.01); if (k === 1) v = Math.max(v, num('dVd') + 0.01);
    $(ids[k]).value = v.toFixed(2); $(ids[k]).dispatchEvent(new Event('input'));
    if (DL.eng.st.i > 0) { clearTimeout(dParT); DL.eng.setPar(dPar()); } // live quotes; one log entry per move is fine
    dDraw();
  });
  const end = () => { if (!DL.drag) return; DL.drag = null; clearTimeout(dParT); if (DL.eng.st.i > 0) DL.eng.setPar(dPar()); dDraw(); };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
})();
$('dScen').addEventListener('change', () => { dFillWorld(); dNewWorld(); });
['dK', 'dSdF', 'dSI', 'dEdge', 'dRival', 'dSeed'].forEach(id => $(id).addEventListener('change', dNewWorld));
$('dN').addEventListener('change', dReset);
$('dNewSeed').addEventListener('click', () => { $('dSeed').value = Math.floor(Math.random() * 1e6); dNewWorld(); });
$('dFromA').addEventListener('click', () => {
  dFromAnalysts(); if (!DL.eng || DL.eng.st.done) return;
  if (DL.eng.st.i === 0) dReset(); else { DL.eng.setPar(dPar()); dDraw(); }
});
$('dTest').addEventListener('click', () => {
  const btn = $('dTest'); btn.disabled = true; btn.textContent = 'Running…';
  setTimeout(() => {
    const sc = dWorldFromUi(), par = dPar(), n = 200, pn = [], rv = [];
    if (par.states === 'two') { const { mean, sd } = M.dealerStats(DL.eng.w), s1 = sd || 1; par.rel = { kd: (mean - par.vd) / s1, ku: (par.vu - mean) / s1, k0: (par.v0 - mean) / s1 }; }
    for (let s = 1; s <= n; s++) { const r = M.dealerRun(sc, 10000 + s, [{ r: 0, p: par }]); pn.push(r.pnl); if (r.rival != null) rv.push(r.rival); }
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length, sdv = a => Math.sqrt(mean(a.map(x => (x - mean(a)) ** 2)));
    $('dTestOut').innerHTML = `<div class="stats"><div class="stat a"><small>Average profit</small><strong>${money(mean(pn))}</strong></div><div class="stat"><small>Standard deviation</small><strong>${money(sdv(pn))}</strong></div><div class="stat"><small>Profitable scenarios</small><strong>${Math.round(pn.filter(x => x > 0).length / n * 100)}%</strong></div>${rv.length ? `<div class="stat"><small>Competing dealer, average</small><strong>${money(mean(rv))}</strong></div>` : ''}</div>`;
    const cs = [0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.13, 0.16, 0.2, 0.25, 0.3], mus = [0.1, 0.3, 0.6], cols = [C().blue, C().amber, C().red];
    const series = mus.map((mu, i) => ({ color: cols[i], w: 2.5, label: 'μ = ' + mu, pts: cs.map(cc => { let s = 0; for (let k = 1; k <= 80; k++) s += M.dealerRun(sc, 20000 + k, [{ r: 0, p: { ...par, mu, c: cc } }]).pnl; return [cc, s / 80]; }) }));
    chart($('dSweep'), { h: 240, xlab: 'extra half-spread c', ylab: `average profit, ${par.model} model`, series, dots: [{ x: par.c, y: mean(pn), r: 5, fill: C().ink, color: C().ink }] });
    btn.disabled = false; btn.textContent = 'Test my settings';
  }, 30);
});
function dLockTo(lock, c) {
  DL.lock = lock; $('dScen').value = c.dscen; dFillWorld(); $('dSeed').value = c.seed; $('dN').value = String(c.dN || 200);
  ['dN', 'dScen', 'dSeed', 'dNewSeed', 'dK', 'dSdF', 'dSI', 'dEdge', 'dRival'].forEach(i => $(i).disabled = true);
  $('dBanner').textContent = `Classroom session ${lock.code}: ${c.title || ''} Everyone faces the same analysts and traders (seed ${c.seed}). You may pause and retune at any time.${c.once ? ' One attempt.' : ' Best attempt counts.'}`; $('dBanner').classList.remove('hide');
  dReset(); dFromAnalysts(); dReset();
}
function dUnlock() { if (!DL.lock) return; DL.lock = null; ['dN', 'dScen', 'dSeed', 'dNewSeed', 'dK', 'dSdF', 'dSI', 'dEdge', 'dRival'].forEach(i => $(i).disabled = false); $('dBanner').classList.add('hide'); dReset(); }
onResize(() => DL.eng && dDraw());

// ================= 4. Trading floor =================
const F = { eng: null, run: false, paused: false, t: 0, last: 0, raf: 0, scen: null, seed: null, lock: null, lastTape: null, drawT: 0 };
$('fScen').innerHTML = M.SCEN.map(s => `<option value="${s.id}">${s.id}: ${esc(s.desc)}</option>`).join('');
function fSetScen() {
  const s = M.scen($('fScen').value); F.scen = s;
  $('fDesc').textContent = s.sugg;
  if (!F.lock) $('fSeed').value = s.seed;
  fReset();
}
function fReset() {
  cancelAnimationFrame(F.raf); F.run = false; F.paused = false;
  const s = F.lock ? M.scen(F.lock.scen) : M.scen($('fScen').value); F.scen = s;
  F.seed = F.lock ? F.lock.seed : (Math.round(num('fSeed')) || s.seed);
  F.eng = M.Engine(M.floor(s, F.seed)); F.t = 0;
  fEnable(false); $('fStart').disabled = false; $('fPause').disabled = true; $('fStop').disabled = true; $('fPause').textContent = 'Pause';
  $('fResult').innerHTML = ''; fUpdate(true);
}
function fEnable(on) { ['fBuy', 'fSell', 'fBpM', 'fBpP', 'fBpR', 'fBpX', 'fOpM', 'fOpP', 'fOpR', 'fOpX'].forEach(id => $(id).disabled = !on); }
function fAct(a) { if (!F.run || F.paused || !F.eng) return; F.eng.act({ t: F.t, ...a }); fUpdate(true); }
function fUpdate(force) {
  const e = F.eng; if (!e) return; const st = e.st, s = F.scen;
  $('fClock').textContent = `${Math.floor(F.t)} s of ${s.T}`;
  $('fBid').textContent = fmt(e.nbb()); $('fOff').textContent = fmt(e.nbo());
  $('fBidL').textContent = st.bp > 0 ? 'Bid (yours)' : 'Bid (crowd)'; $('fOffL').textContent = st.op > 0 ? 'Offer (yours)' : 'Offer (crowd)';
  $('fBp').textContent = st.bp > 0 ? Math.round(st.bp * 100) + '¢' : 'off'; $('fOp').textContent = st.op > 0 ? Math.round(st.op * 100) + '¢' : 'off';
  const r = e.result();
  const items = [['Shares', st.shares.toLocaleString()], ['Cash', money(st.cash)], [st.done ? 'Profit at close' : 'Profit at midpoint', money(r.profit), 'a'], ['Buys / sells', `${st.buys} / ${st.sells}`], ['Active / passive', `${st.act} / ${st.pas}`]];
  if (st.wash) items.push(['Wash trades', st.wash, 'r']);
  if (s.task === 'buy1000') items.splice(1, 0, ['Still to buy', Math.max(0, 1000 - st.shares).toLocaleString(), 'b']);
  stats($('fPos'), items);
  const now = performance.now(); if (force || now - F.drawT > 120) { F.drawT = now; fChart(); }
}
function fChart() {
  const e = F.eng, st = e.st, c = C(), full = $('fFull').checked || st.done, T = F.scen.T;
  const x1 = full ? T : Math.max(20, F.t), x0 = full ? 0 : Math.max(0, x1 - 20);
  const Q = st.quotes.filter((q, i, a) => q.t >= x0 - 1 || (a[i + 1] && a[i + 1].t >= x0));
  const tape = st.tape.filter(x => x.t >= x0);
  const series = [
    { pts: Q.map(q => [Math.max(q.t, x0), q.cbo]), color: c.red, w: 1.5, step: true, extend: F.t, label: 'crowd offer' },
    { pts: Q.map(q => [Math.max(q.t, x0), q.cbb]), color: c.blue, w: 1.5, step: true, extend: F.t, label: 'crowd bid' },
    { pts: Q.map(q => [Math.max(q.t, x0), q.mo]), color: c.red, w: 4, step: true, extend: st.op > 0 ? F.t : null },
    { pts: Q.map(q => [Math.max(q.t, x0), q.mb]), color: c.blue, w: 4, step: true, extend: st.bp > 0 ? F.t : null }
  ];
  const hl = st.done ? [{ y: e.mk.mClose, color: c.green, label: 'close value' }] : [];
  chart($('fChart'), { h: 320, right: 90, xmin: x0, xmax: x1, xlab: 'seconds', series, hl, yd: 2,
    dots: tape.map(x => ({ x: x.t, y: x.price, r: x.mine ? 5 : 4, fill: x.mine ? c.amber : 'none', color: x.mine ? c.amber : c.ink, ring: st.done && x.who === 'I' })) });
}
function fLoop(now) {
  if (!F.run) return;
  if (!F.paused) {
    const dt = Math.min(0.25, (now - F.last) / 1000) * (+$('fSpeed').value || 1);
    F.t = Math.min(F.scen.T, F.t + dt);
    F.eng.advance(F.t);
    if (F.t >= F.scen.T) { fClose(); return; }
    fUpdate(false);
  }
  F.last = now; F.raf = requestAnimationFrame(fLoop);
}
$('fStart').addEventListener('click', () => {
  if (F.lock && F.lock.once && cls.myRun(F.lock.code)) { $('fResult').innerHTML = '<div class="msg bad">You have already played this session. Only one attempt is allowed.</div>'; return; }
  if (F.eng.st.t > 0 || F.eng.st.done) fReset();
  F.run = true; F.paused = false; F.last = performance.now();
  $('fStart').disabled = true; $('fPause').disabled = false; $('fStop').disabled = false; fEnable(true);
  F.raf = requestAnimationFrame(fLoop);
});
$('fPause').addEventListener('click', () => {
  if (F.lock) return; // no pausing in classroom sessions
  F.paused = !F.paused; $('fPause').textContent = F.paused ? 'Continue' : 'Pause'; fEnable(!F.paused); F.last = performance.now();
});
$('fStop').addEventListener('click', () => { F.t = F.scen.T; F.eng.advance(F.t); fClose(); });
function fClose() {
  cancelAnimationFrame(F.raf); F.run = false; F.eng.advance(F.scen.T); F.t = F.scen.T;
  fEnable(false); $('fStart').disabled = false; $('fStart').textContent = 'Play again'; $('fPause').disabled = true; $('fStop').disabled = true;
  const st = F.eng.st, r = F.eng.result(), s = F.scen;
  F.lastTape = st.tape.map(x => ({ ...x }));
  fUpdate(true);
  const inf = st.tape.filter(x => x.who === 'I');
  $('fResult').innerHTML = `<div class="msg ok"><b>Market closed.</b> Closing value ${money(r.mClose)}, you hold ${st.shares.toLocaleString()} shares. Profit at the closing value ${money(r.profit)}.
    ${s.task === 'buy1000' ? `<br>Implementation shortfall: ${fmt(-r.score, 2)} cents per share against the 20.00 arrival value (positive means you paid more). Your average trade price ${fmt(r.myAvg, 3)}; the day's VWAP ${fmt(r.vwap, 3)}. Any shortfall from 1,000 shares is bought at the close at the closing value plus the half-spread.`
      : `<br>Score (profit after closing out your position at the half-spread): <b>${money(r.score)}</b>. Your average trade price ${fmt(r.myAvg, 3)}; the day's VWAP ${fmt(r.vwap, 3)}.`}
    ${inf.length ? `<br>${inf.length} of ${st.tape.length} trades came from the informed trader (black rings on the chart).` : ''}</div>`;
  const hist = store.get('mlab-runs', []); hist.unshift({ at: new Date().toLocaleString(), scen: s.id, seed: F.seed, profit: r.profit, score: r.score, shares: st.shares });
  store.set('mlab-runs', hist.slice(0, 30)); fHist(); fTape();
  if (F.lock) cls.submit(F.lock, { task: 'floor', log: st.log, res: r });
}
function fTapeRows() { return (F.lastTape || []).map(x => ({ time: x.t.toFixed(3), price: x.price.toFixed(2), side: x.dir === 1 ? 'buy' : 'sell', trader: { L: 'liquidity', P: 'price-sensitive', I: 'informed', me: 'you' }[x.who], mine: x.mine ? x.side : '' })); }
function fTape() {
  const rows = fTapeRows();
  $('fTape').innerHTML = '<thead><tr><th>Time (s)</th><th>Price</th><th>Initiator</th><th>Trader</th><th>You</th></tr></thead><tbody>' + rows.map(r => `<tr><td>${r.time}</td><td>${r.price}</td><td>${r.side}</td><td>${r.trader}</td><td>${r.mine}</td></tr>`).join('') + '</tbody>';
}
const toCsv = rows => rows.length ? [Object.keys(rows[0]).join(','), ...rows.map(r => Object.values(r).map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(','))].join('\n') : '';
async function saveFile(name, text, btn) {
  try { const d = await window.claude?.use?.('downloads'); if (d) { await d.save({ filename: name, data: text }); return; } } catch (e) { }
  try { await navigator.clipboard.writeText(text); if (btn) { const t = btn.textContent; btn.textContent = 'Downloads are off here, copied instead'; setTimeout(() => btn.textContent = t, 2500); } } catch { }
}
async function copyText(text, btn) { try { await navigator.clipboard.writeText(text); const t = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => btn.textContent = t, 1500); } catch { btn.textContent = 'Copy failed'; } }
$('fCsv').addEventListener('click', e => saveFile(`tape-${F.scen.id}-${F.seed}.csv`, toCsv(fTapeRows()), e.currentTarget));
$('fCopy').addEventListener('click', e => copyText(toCsv(fTapeRows()), e.currentTarget));
$('fToRoll').addEventListener('click', () => { $('rSrc').value = 'tape'; rGo(); go('roll'); });
function fHist() {
  const h = store.get('mlab-runs', []);
  $('fHist').innerHTML = '<thead><tr><th>When</th><th>Market</th><th>Seed</th><th>Shares</th><th>Profit</th><th>Score</th></tr></thead><tbody>' + h.map(r => `<tr><td>${esc(r.at)}</td><td>${esc(r.scen)}</td><td>${esc(r.seed)}</td><td>${esc(r.shares)}</td><td>${money(+r.profit)}</td><td>${fmt(+r.score)}</td></tr>`).join('') + '</tbody>';
}
const pegStep = (k, d) => { const st = F.eng.st; const cur = st[k] > 0 ? st[k] : 0; fAct({ a: k, v: Math.max(0, Math.round((cur + d) * 100) / 100) }); };
$('fBuy').addEventListener('click', () => fAct({ a: 'B' }));
$('fSell').addEventListener('click', () => fAct({ a: 'S' }));
$('fBpP').addEventListener('click', () => pegStep('bp', 0.01)); $('fBpM').addEventListener('click', () => { const st = F.eng.st; if (st.bp > 0) pegStep('bp', -0.01); });
$('fOpP').addEventListener('click', () => pegStep('op', 0.01)); $('fOpM').addEventListener('click', () => { const st = F.eng.st; if (st.op > 0) pegStep('op', -0.01); });
$('fBpX').addEventListener('click', () => fAct({ a: 'bp', v: 0 })); $('fOpX').addEventListener('click', () => fAct({ a: 'op', v: 0 }));
$('fBpR').addEventListener('click', () => fAct({ a: 'bp', v: F.eng.st.lastBp || 0.01 })); $('fOpR').addEventListener('click', () => fAct({ a: 'op', v: F.eng.st.lastOp || 0.01 }));
addEventListener('keydown', e => {
  if (!$('floor').classList.contains('on') || !F.run || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
  const k = e.key.toLowerCase();
  if (k === 'b') fAct({ a: 'B' }); else if (k === 's') fAct({ a: 'S' });
  else if (k === 'arrowup') pegStep('bp', 0.01); else if (k === 'arrowdown') { if (F.eng.st.bp > 0) pegStep('bp', -0.01); }
  else if (k === 'arrowleft') pegStep('op', 0.01); else if (k === 'arrowright') { if (F.eng.st.op > 0) pegStep('op', -0.01); }
  else return;
  e.preventDefault();
});
$('fScen').addEventListener('change', fSetScen);
$('fSeed').addEventListener('change', fReset);
$('fNewSeed').addEventListener('click', () => { $('fSeed').value = Math.floor(Math.random() * 1e6); fReset(); });
$('fFull').addEventListener('change', () => fChart());
onResize(() => F.eng && fChart());

// ================= 4b. Limit order book =================
const B = { eng: null, run: false, paused: false, t: 0, last: 0, raf: 0, lock: null, drawT: 0, p: null, seed: 5 };
function lobOptsLabel(o) { if (!o) return ''; const p = []; if (o.ins) p.push(`${o.ins} insider${o.ins > 1 ? 's' : ''}`); if (o.mm) p.push('market maker'); if (o.val) p.push('value traders'); if (o.ann) p.push('announcement'); if (o.news) p.push('news traders'); return p.length ? ', with ' + p.join(', ') : ''; }
function lobParams(task, tick, sd, o) { o = o || {}; return { ...M.LOB_DEF, task, tick: +tick, sd: +sd, ins: +o.ins || 0, mm: !!o.mm, val: !!o.val, ann: !!(o.ann || +o.ins > 0), news: !!((o.ann || +o.ins > 0) && o.news) }; }
const bOpts = () => ({ ins: +$('bIns').value, mm: $('bMm').checked, val: $('bVal').checked, ann: $('bAnn').checked || +$('bIns').value > 0, news: $('bNews').checked });
function bOptsUi() {
  const forced = +$('bIns').value > 0; if (forced) $('bAnn').checked = true;
  $('bAnn').disabled = forced || !!B.lock; $('bNews').disabled = !$('bAnn').checked || !!B.lock; if (!$('bAnn').checked) $('bNews').checked = false;
  const o = bOpts(), parts = [];
  if (o.ins) parts.push(`${o.ins} insider${o.ins > 1 ? 's know' : ' knows'} the announcement in advance and trade${o.ins > 1 ? '' : 's'} on it with market orders.`);
  if (o.mm) parts.push('A market maker always quotes 5 lots a side around the value, moves its quotes with order flow and leans against its inventory.');
  if (o.val) parts.push('Value traders estimate the true value with an error of about 15 cents and trade when the price looks wrong.');
  if (o.ann) parts.push(`At ${Math.round(M.LOB_DEF.tA * M.LOB_DEF.T)} s the value jumps by 15 to 30 cents, up or down.`);
  if (o.news) parts.push('News traders rush in for a few seconds afterwards and pick off stale quotes.');
  $('bWhoNote').textContent = parts.join(' ');
}
$('bTask').innerHTML = M.LOB_TASKS.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
$('bTask').value = 'earn';
const bTk = () => B.p.tick, bPx = px => (px * bTk()).toFixed(2);
function bReset() {
  cancelAnimationFrame(B.raf); B.run = false; B.paused = false;
  bOptsUi();
  B.p = B.lock ? lobParams(B.lock.lobTask, B.lock.tick, B.lock.sd || 0.15, B.lock.opts) : lobParams($('bTask').value, $('bTick').value, $('bVol').value, bOpts());
  B.seed = B.lock ? B.lock.seed : (Math.round(num('bSeed')) || 1);
  B.eng = M.LobEngine(M.lobFlow(B.p, B.seed)); B.t = 0;
  $('bDesc').textContent = (M.LOB_TASKS.find(x => x.id === B.p.task) || {}).desc || '';
  bSizeUi(); bEnable(false); $('bStart').disabled = false; $('bStart').textContent = 'Start'; $('bPause').disabled = true; $('bStop').disabled = true; $('bPause').textContent = 'Pause';
  $('bResult').innerHTML = ''; $('bWho').innerHTML = ''; $('bNewsMsg').innerHTML = ''; B.annShown = false; bUpdate(true);
}
function bEnable(on) { document.querySelectorAll('#bMkt button').forEach(b => b.disabled = !on); $('bLadder').classList.toggle('off', !on); $('bPrev').textContent = on ? 'Point at a price row to see what an order there would do.' : (B.run ? 'Paused.' : 'Press Start, then trade on the book below.'); }
function bSizeUi() { const n = bSize(), t = `${n} lot${n > 1 ? 's' : ''}`; $('bSizev').textContent = `${t} (${(n * 100).toLocaleString()} shares)`; document.querySelectorAll('#bMkt .mn').forEach(x => x.textContent = t); }
$('bSize').addEventListener('input', bSizeUi);
function bPreview(side, px) {
  const e = B.eng, n = bSize(), b = e.bb(), a = e.ba(), t = `${n} lot${n > 1 ? 's' : ''}`;
  if (side === 0) return;
  if (side > 0) return (a != null && px >= a) ? `Buy ${t} at up to ${bPx(px)}: trades now against the offers.` : `Bid ${t} at ${bPx(px)}: joins the queue behind ${(e.st.bids.get(px) || []).reduce((x, o) => x + o.size, 0)} lots.`;
  return (b != null && px <= b) ? `Sell ${t} at down to ${bPx(px)}: trades now against the bids.` : `Offer ${t} at ${bPx(px)}: joins the queue behind ${(e.st.asks.get(px) || []).reduce((x, o) => x + o.size, 0)} lots.`;
}
function bAct(a) { if (!B.run || B.paused) return; B.eng.act({ t: B.t, ...a }); bUpdate(true); }
const bSize = () => Math.max(1, Math.min(20, Math.round(num('bSize')) || 1));
function bLimit(side, px) {
  if (!Number.isInteger(px)) return;
  bAct({ a: 'L', side, px, size: bSize() });
}
function bLadder() {
  const e = B.eng, st = e.st, b = e.bb(), a = e.ba();
  const lo0 = b ?? (a != null ? a - 1 : Math.round(st.v / bTk())), hi0 = a ?? lo0 + 1;
  const n = 8; let top = hi0 + n, bot = lo0 - n;
  if (top - bot > 40) { top = hi0 + 4; bot = lo0 - 4; }
  const qty = new Map(); // px -> {bids:[], asks:[]}
  const seg = (orders, cls) => orders.map(o => `<i ${o.own ? `data-x="${o.id}" ` : ''}class="${o.own ? 'me' : o.who === 'mm' ? 'mm' : ''}" style="width:${Math.min(60, 7 * o.size)}px" title="${o.size} lot${o.size > 1 ? 's' : ''}${o.own ? ', yours: click to cancel' : o.who === 'mm' ? ', market maker' : o.who === 'val' ? ', value trader' : ''}"></i>`);
  let html = '';
  for (let px = top; px >= bot; px--) {
    if (top - bot > 40 && px < hi0 && px > lo0 && px !== hi0 - 1 && px !== lo0 + 1) { if (px === lo0 + 2) html += `<div class="lr mid"><div></div><div class="px">⋯</div><div></div></div>`; continue; }
    const bo = st.bids.get(px) || [], ao = st.asks.get(px) || [];
    const bs = bo.reduce((s, o) => s + o.size, 0), as = ao.reduce((s, o) => s + o.size, 0);
    const inSpread = b != null && a != null && px > b && px < a;
    html += `<div class="lr${inSpread ? ' mid' : ''}"><div class="lb" data-px="${px}" data-side="1">${bs ? `<small>${bs}</small>` : ''}${seg(bo).reverse().join('')}</div><div class="px">${bPx(px)}</div><div class="la" data-px="${px}" data-side="-1">${seg(ao).join('')}${as ? `<small>${as}</small>` : ''}</div></div>`;
  }
  $('bLadder').innerHTML = html;
}
$('bLadder').addEventListener('pointerdown', ev => {
  if (!B.run || B.paused) return;
  const x = ev.target.closest('[data-x]'); if (x) { ev.preventDefault(); bAct({ a: 'X', id: +x.dataset.x }); return; }
  const d = ev.target.closest('[data-px]'); if (!d) return;
  ev.preventDefault(); bLimit(+d.dataset.side, +d.dataset.px);
});
$('bLadder').addEventListener('pointermove', ev => {
  if (!B.run || B.paused) return;
  if (ev.target.closest('[data-x]')) { $('bPrev').textContent = 'Click to cancel this order.'; return; }
  const d = ev.target.closest('[data-px]'); if (d) $('bPrev').textContent = bPreview(+d.dataset.side, +d.dataset.px);
});
$('bMkt').addEventListener('click', ev => { const b = ev.target.closest('[data-mkt]'); if (b) bAct({ a: 'M', side: +b.dataset.mkt, size: bSize() }); });
$('bMkt').addEventListener('pointermove', ev => { if (!B.run || B.paused) return; const b = ev.target.closest('[data-mkt]'); if (!b) return; const e = B.eng, side = +b.dataset.mkt, p = side > 0 ? e.ba() : e.bb(); $('bPrev').textContent = `${side > 0 ? 'Buy' : 'Sell'} ${bSize()} lot${bSize() > 1 ? 's' : ''} now, starting at the best ${side > 0 ? 'ask' : 'bid'}${p != null ? ' ' + bPx(p) : ''} and working through the book if needed.`; });
function bMine() {
  const e = B.eng, list = [...e.st.mine.values()].sort((x, y) => y.side - x.side || x.px - y.px);
  $('bMine').innerHTML = list.length ? '<thead><tr><th>Side</th><th>Price</th><th>Lots</th><th>Lots ahead</th><th></th></tr></thead><tbody>' + list.map(o => `<tr><td>${o.side > 0 ? 'buy' : 'sell'}</td><td>${bPx(o.px)}</td><td>${o.size}</td><td>${e.ahead(o)}</td><td><button data-x="${o.id}" ${B.run ? '' : 'disabled'}>Cancel</button></td></tr>`).join('') + '</tbody>'
    : '<tbody><tr><td class="note">None.</td></tr></tbody>';
}
$('bMine').addEventListener('click', ev => { const b = ev.target.closest('button[data-x]'); if (b) bAct({ a: 'X', id: +b.dataset.x }); });
function bUpdate(force) {
  const e = B.eng, st = e.st, r = e.result();
  const fl = e.flow; $('bClock').textContent = `${Math.floor(B.t)} s of ${B.p.T}` + (fl.tA != null && B.t < fl.tA ? `, news at ${Math.round(fl.tA)} s` : '');
  if (fl.tA != null && st.annDone && !B.annShown) { B.annShown = true; $('bNewsMsg').innerHTML = `<div class="msg"><b>Announcement at ${Math.round(fl.tA)} s:</b> the value ${fl.J > 0 ? 'rises' : 'falls'} by ${fmt(Math.abs(fl.J))} to ${fmt(st.v)}.</div>`; }
  $('bBid').textContent = e.bb() == null ? '–' : bPx(e.bb()); $('bAsk').textContent = e.ba() == null ? '–' : bPx(e.ba());
  const items = [['Shares', st.shares.toLocaleString()], ['Cash', money(st.cash)], [st.done ? 'Profit at closing value' : 'Profit at midpoint', money(r.profit), 'a'], ['Fills: passive / active', `${r.passive} / ${r.active}`]];
  if (B.p.task === 'buy20') items.splice(1, 0, ['Still to buy', Math.max(0, 2000 - st.shares).toLocaleString(), 'b']);
  if (B.p.mm) items.push(['Market maker inventory', ((st.ag.mm?.pos) || 0).toLocaleString()]);
  stats($('bPos'), items);
  const now = performance.now(); if (force || now - B.drawT > 150) { B.drawT = now; bLadder(); bMine(); bChart(); }
}
function bChart() {
  const e = B.eng, st = e.st, c = C(), T = B.p.T;
  const x1 = st.done ? T : Math.max(30, B.t), x0 = st.done ? 0 : Math.max(0, x1 - 30);
  const Q = st.quotes.filter((q, i, a) => q.t >= x0 - 1 || (a[i + 1] && a[i + 1].t >= x0));
  chart($('bChart'), { h: 260, right: 80, xmin: x0, xmax: x1, xlab: 'seconds', yd: 2,
    series: [{ pts: Q.map(q => [Math.max(q.t, x0), q.a]), color: c.red, w: 1.5, step: true, extend: B.t, label: 'best ask' }, { pts: Q.map(q => [Math.max(q.t, x0), q.b]), color: c.blue, w: 1.5, step: true, extend: B.t, label: 'best bid' }]
      .concat(st.done ? [{ pts: Q.map(q => [q.t, q.v]), color: c.green, w: 2, dash: '5 4', label: 'value' }] : []),
    vl: e.flow.tA != null ? [{ x: e.flow.tA, color: c.mut, label: 'news' }] : [],
    dots: st.tape.filter(x => x.t >= x0).map(x => { const me = x.mineActive || x.minePassive; return { x: x.t, y: x.price, r: me ? 5 : 3 + Math.min(3, x.size / 2), fill: me ? c.amber : 'none', color: me ? c.amber : c.ink }; }) });
}
function bLoop(now) {
  if (!B.run) return;
  if (!B.paused) {
    const dt = Math.min(0.25, (now - B.last) / 1000) * (+$('bSpeed').value || 1);
    B.t = Math.min(B.p.T, B.t + dt); B.eng.advance(B.t);
    if (B.t >= B.p.T) { bClose(); return; }
    bUpdate(false);
  }
  B.last = now; B.raf = requestAnimationFrame(bLoop);
}
$('bStart').addEventListener('click', () => {
  if (B.lock && B.lock.once && cls.myRun(B.lock.code)) { $('bResult').innerHTML = '<div class="msg bad">You have already played this session. Only one attempt is allowed.</div>'; return; }
  if (B.eng.st.t > 0 || B.eng.st.done) bReset();
  B.run = true; B.paused = false; B.last = performance.now();
  $('bStart').disabled = true; $('bPause').disabled = !!B.lock; $('bStop').disabled = false; bEnable(true);
  B.raf = requestAnimationFrame(bLoop);
});
$('bPause').addEventListener('click', () => { if (B.lock) return; B.paused = !B.paused; $('bPause').textContent = B.paused ? 'Continue' : 'Pause'; bEnable(!B.paused); B.last = performance.now(); });
$('bStop').addEventListener('click', () => { B.t = B.p.T; B.eng.advance(B.t); bClose(); });
addEventListener('keydown', ev => {
  if (!$('lob').classList.contains('on') || !B.run || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
  const k = ev.key.toLowerCase();
  if (k === 'b') bAct({ a: 'M', side: 1, size: bSize() }); else if (k === 's') bAct({ a: 'M', side: -1, size: bSize() }); else return;
  ev.preventDefault();
});
function bClose() {
  cancelAnimationFrame(B.raf); B.run = false; B.eng.advance(B.p.T); B.t = B.p.T;
  bEnable(false); $('bStart').disabled = false; $('bStart').textContent = 'Play again'; $('bPause').disabled = true; $('bStop').disabled = true;
  const r = B.eng.result(), st = B.eng.st; bUpdate(true);
  $('bResult').innerHTML = `<div class="msg ok"><b>Market closed.</b> Closing value ${money(r.vClose)}. You hold ${st.shares.toLocaleString()} shares after ${r.fills} fills (${r.passive} as a liquidity provider, ${r.active} as a taker).<br>` +
    (B.p.task === 'buy20' ? `Implementation shortfall: <b>${fmt(-r.score)} cents per share</b> against the 20.00 opening value (lower is better). Any shortfall from 2,000 shares was bought by walking the closing book.`
      : `Score, after unwinding your position against the closing book: <b>${money(r.score)}</b>. Marked at the closing value instead, it would be ${money(r.markClose)}; the gap is the cost of liquidating.`) + '</div>';
  const g = B.eng.groups(), c = C(), mx = Math.max(1, ...g.map(x => Math.abs(x.pnl)));
  $('bWho').innerHTML = `<h3 style="margin-top:18px">Who made money</h3><p class="note">Trading profit of each group, marked at the closing value${B.eng.flow.tA != null ? ' (after the announcement)' : ''}. Trading is zero-sum, so the gains and losses add up to zero.</p><div class="bars">` +
    g.map(x => `<div class="bar"><span>${esc(x.name)}</span><span><i style="width:${Math.abs(x.pnl) / mx * 100}%;background:${x.pnl >= 0 ? c.blue : c.red}"></i></span><span>${money(x.pnl)}</span></div>`).join('') + '</div>';
  if (B.lock) cls.submit(B.lock, { task: 'lob', log: st.log, res: r });
}
function bLockTo(lock, c) {
  B.lock = lock; $('bTask').value = c.lobTask; $('bTick').value = String(c.tick); $('bVol').value = String(c.sd || 0.15); $('bSeed').value = c.seed; $('bSpeed').value = '0.125';
  const o = c.opts || {}; $('bIns').value = String(o.ins || 0); $('bMm').checked = !!o.mm; $('bVal').checked = !!o.val; $('bAnn').checked = !!o.ann; $('bNews').checked = !!o.news;
  ['bTask', 'bTick', 'bVol', 'bSeed', 'bNewSeed', 'bSpeed', 'bIns', 'bMm', 'bVal', 'bAnn', 'bNews'].forEach(i => $(i).disabled = true);
  $('bBanner').textContent = `Classroom session ${lock.code}: ${c.title || ''} Everyone gets the same order flow (seed ${c.seed}). No pausing.${c.once ? ' One attempt.' : ' Best attempt counts.'}`; $('bBanner').classList.remove('hide');
  bReset();
}
function bUnlock() { if (!B.lock) return; B.lock = null; ['bTask', 'bTick', 'bVol', 'bSeed', 'bNewSeed', 'bSpeed', 'bIns', 'bMm', 'bVal'].forEach(i => $(i).disabled = false); $('bBanner').classList.add('hide'); bReset(); }
['bTask', 'bTick', 'bVol', 'bSeed', 'bIns', 'bMm', 'bVal', 'bAnn', 'bNews'].forEach(id => $(id).addEventListener('change', () => { bReset(); }));
$('bNewSeed').addEventListener('click', () => { $('bSeed').value = Math.floor(Math.random() * 1e6); bReset(); });
$('bCmp').addEventListener('click', () => {
  const btn = $('bCmp'); btn.disabled = true; btn.textContent = 'Running…';
  setTimeout(() => {
    const ticks = [0.01, 0.05, 0.1], sd = +$('bVol').value;
    const res = ticks.map(tk => { const a = []; for (let s = 1; s <= 6; s++) a.push(M.lobStats(lobParams('free', tk, sd, bOpts()), 900 + s)); const avg = k => a.reduce((x, y) => x + (Number.isFinite(y[k]) ? y[k] : 0), 0) / a.length; return { tk, spread: avg('spread'), depth: avg('depth'), orders: avg('orders'), ahead: avg('ahead'), fill: avg('fillRate'), wait: avg('wait') }; });
    const c = C(), row = (lab, k, f, col) => { const mx = Math.max(...res.map(r => r[k])); return `<h3 style="margin-top:14px">${lab}</h3><div class="bars">` + res.map(r => `<div class="bar"><span>Tick ${Math.round(r.tk * 100)}¢</span><span><i style="width:${r[k] / mx * 100}%;background:${col}"></i></span><span>${f(r[k])}</span></div>`).join('') + '</div>'; };
    $('bCmpOut').innerHTML = row('Average quoted spread ($)', 'spread', x => fmt(x, 3), c.amber) + row('Lots resting at the best bid', 'depth', x => fmt(x, 1), c.blue) +
      row('Lots ahead of a newly queued order', 'ahead', x => fmt(x, 1), c.red) + row('Share of queued orders filled within 15 s', 'fill', x => fmt(x * 100, 0) + '%', c.green) + row('Average wait when filled (s)', 'wait', x => fmt(x, 1), c.mut) +
      '<p class="note">Same order flow and volatility in each case. A coarser tick forces orders onto fewer prices: the spread widens, queues lengthen, and a late arrival waits behind more volume, so time priority becomes worth more.</p>';
    btn.disabled = false; btn.textContent = 'Compare tick sizes';
  }, 30);
});
onResize(() => B.eng && bChart());

// ================= 5. Roll =================
let rLast = null;
function rGo() {
  const c = C(), src = $('rSrc').value; $('rSimBox').classList.toggle('hide', src !== 'sim');
  let p, truth = null;
  if (src === 'tape') {
    if (!F.lastTape || F.lastTape.length < 5) { $('rNote').textContent = 'Play a trading floor market first; its trade prices will be used here.'; $('rStats').innerHTML = ''; ['rPath', 'rScatter', 'rHist'].forEach(i => $(i).innerHTML = ''); return; }
    p = F.lastTape.map(x => x.price); $('rNote').textContent = `Using ${p.length} trades from your last ${F.scen.id} market. Its crowd half-spread is ${fmt(F.scen.hs)} plus any temporary price impact.`;
    truth = F.scen.hs;
  } else { const o = { c: num('rC'), su: num('rSu'), n: Math.min(20000, num('rN') | 0), seed: num('rSeed') | 0 }; p = M.rollSim(o); truth = o.c; $('rNote').textContent = ''; }
  const est = M.rollEstimate(p); rLast = { p, est, truth };
  stats($('rStats'), [['Trades', p.length], ['Cov(Δp<sub>t</sub>, Δp<sub>t−1</sub>)', fmt(est.cov, 5)], ['Estimated c', Number.isFinite(est.c) ? fmt(est.c, 4) : 'undefined', 'a'], ['True half-spread', fmt(truth, 4), 'g'], ['Implied spread 2c', fmt(2 * est.c, 4)]]);
  if (!Number.isFinite(est.c)) $('rNote').textContent += ' The autocovariance is positive in this sample, so the Roll estimator is not defined.';
  rDraw();
}
function rDraw() {
  if (!rLast) return; const c = C(), { p } = rLast;
  chart($('rPath'), { h: 200, xlab: 'trade', ylab: 'price', series: [{ pts: p.slice(0, 400).map((v, i) => [i, v]), color: c.ink, w: 1.5 }] });
  const dots = []; for (let i = 2; i < Math.min(p.length, 800); i++) dots.push({ x: p[i - 1] - p[i - 2], y: p[i] - p[i - 1], r: 2.5, color: c.blue, fill: c.blue });
  chart($('rScatter'), { h: 240, right: 20, xlab: 'Δp(t−1)', ylab: 'Δp(t)', series: [], dots });
  if (rLast.reps) {
    const v = rLast.reps.filter(Number.isFinite), lo = 0, hi = Math.max(rLast.truth * 2.2, ...v), nb = 26, w = (hi - lo) / nb, h = new Array(nb).fill(0);
    v.forEach(x => h[Math.min(nb - 1, Math.floor(x / w))]++);
    chart($('rHist'), { h: 200, right: 60, ymin: 0, xmin: lo, xmax: hi, xlab: `estimates of c from ${rLast.reps.length} samples (${rLast.reps.length - v.length} undefined)`, ylab: 'count', series: [], bars: h.map((n, i) => ({ x0: i * w, x1: (i + 1) * w, y: n, color: c.amber })) });
    const svg = $('rHist'), W = svg.viewBox.baseVal.width, X = x => 52 + (x - lo) / (hi - lo) * (W - 112);
    svg.insertAdjacentHTML('beforeend', `<line x1="${X(rLast.truth)}" x2="${X(rLast.truth)}" y1="14" y2="166" stroke="${c.green}" stroke-width="3"/><text x="${X(rLast.truth) + 5}" y="26" style="fill:${c.green};font-weight:600">true c</text>`);
  } else $('rHist').innerHTML = '';
}
$('rGo').addEventListener('click', rGo);
$('rSrc').addEventListener('change', rGo);
$('rRep').addEventListener('click', () => {
  $('rSrc').value = 'sim'; rGo();
  const o = { c: num('rC'), su: num('rSu'), n: Math.min(20000, num('rN') | 0) };
  rLast.reps = []; for (let k = 0; k < 400; k++) rLast.reps.push(M.rollEstimate(M.rollSim({ ...o, seed: 5000 + k })).c);
  rDraw();
});
onResize(rDraw);

// ================= 6. Kyle =================
const K = { game: null, xs: [], lock: null };
function kNew(lock) {
  K.lock = lock || null;
  const g = lock ? { ...KYLE_CLASS, seed: lock.seed } : { p0: num('kP0'), S0: num('kS0'), su: num('kSu'), rounds: 10, seed: num('kSeed') | 0 };
  if (lock) { $('kP0').value = g.p0; $('kS0').value = g.S0; $('kSu').value = g.su; $('kSeed').value = g.seed; }
  ['kP0', 'kS0', 'kSu', 'kSeed', 'kNew'].forEach(i => $(i).disabled = !!lock);
  K.game = g; K.xs = []; K.sent = false; kDraw();
}
const KYLE_CLASS = { p0: 50, S0: 4, su: 10, rounds: 10 };
function kDraw() {
  const g = K.game, c = C(); if (!g) return;
  const eq = M.kyleEq(g), rounds = M.kyleRounds(g), i = K.xs.length, sc = M.kyleScore(g, K.xs);
  stats($('kStats'), [['Round', `${Math.min(i + 1, g.rounds)} of ${g.rounds}`], ['Market maker λ', fmt(eq.lambda, 3)], ['Your total profit', fmt(sc.me), 'a'], ['Optimal strategy profit', fmt(sc.opt), 'g']]);
  if (i < g.rounds) {
    const v = rounds[i].v;
    $('kRound').innerHTML = `<div class="msg">Round ${i + 1}: the true value is <b>${fmt(v)}</b>. The prior mean is ${fmt(g.p0)}.</div>
      <label for="kX">Your order x (positive buys, negative sells)</label><input id="kX" type="number" step="0.1" value="0">
      <div class="row"><button id="kGo" class="pri">Submit order</button></div>`;
    $('kGo').addEventListener('click', () => { const x = parseFloat($('kX').value); if (!Number.isFinite(x)) return; K.xs.push(x); kDraw(); });
    $('kX').addEventListener('keydown', e => { if (e.key === 'Enter') $('kGo').click(); });
    // expected profit curve for this round
    const pts = [], span = Math.max(8, Math.abs(eq.beta * (v - g.p0)) * 2.5);
    for (let k = -40; k <= 40; k++) { const x = k / 40 * span; pts.push([x, x * (v - g.p0) - eq.lambda * x * x]); }
    chart($('kCurve'), { h: 240, xlab: 'your order x', ylab: 'expected profit given v', series: [{ pts, color: c.amber, w: 3, label: 'E[π | v]' }], dots: [] });
  } else {
    $('kRound').innerHTML = `<div class="msg ok">Game over. Your profit ${fmt(sc.me)} against ${fmt(sc.opt)} for the equilibrium strategy x = β(v − p<sub>0</sub>) with β = ${fmt(eq.beta, 3)}.</div>`;
    chart($('kCurve'), { h: 240, xlab: 'v − p0', ylab: 'order x', right: 90, series: [{ pts: [[-3 * Math.sqrt(g.S0), -3 * Math.sqrt(g.S0) * eq.beta], [3 * Math.sqrt(g.S0), 3 * Math.sqrt(g.S0) * eq.beta]], color: c.green, w: 2, label: 'optimal β' }], dots: sc.rows.map(r => ({ x: r.v - g.p0, y: r.x, r: 5, fill: c.amber, color: c.amber })) });
    if (K.lock && !K.sent) K.sent = true, cls.submit(K.lock, { task: 'kyle', xs: K.xs, res: { score: Math.round(sc.me * 100) / 100, opt: sc.opt } });
  }
  $('kTable').innerHTML = sc.rows.length ? '<thead><tr><th>Round</th><th>v</th><th>Your x</th><th>Noise u</th><th>Price p</th><th>Profit</th><th>Optimal x</th><th>Optimal profit</th></tr></thead><tbody>' +
    sc.rows.map(r => `<tr><td>${r.i}</td><td>${fmt(r.v)}</td><td>${fmt(r.x)}</td><td>${fmt(r.u)}</td><td>${fmt(r.p)}</td><td>${fmt(r.pi)}</td><td>${fmt(r.xo)}</td><td>${fmt(r.pio)}</td></tr>`).join('') + '</tbody>' : '';
}
$('kNew').addEventListener('click', () => kNew());
onResize(kDraw);

// ================= 7. Classroom =================
const cls = {
  db: null, user: null, uid: null, teach: false, classes: {}, scores: {}, joined: null, writable: true,
  myRun(code) { return (this.uid && this.scores[this.uid]?.runs?.[code]) || store.get('mlab-run-' + code, null); },
  keyOf(code, c) { const o = { ...c }; delete o.created; delete o.open; const b = btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return code + '.' + b; },
  fromKey(key) {
    const i = key.indexOf('.'); if (i < 1) return null;
    try { const code = key.slice(0, i).toUpperCase(), b = key.slice(i + 1).replace(/-/g, '+').replace(/_/g, '/'); const c = JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))))); if (!c || !c.task || !Number.isFinite(+c.seed)) return null; return { code, c: { ...c, open: true, fromKey: true } }; } catch { return null; }
  },
  taskLabel(c) { return c.task === 'dealer' ? `Dealer lab: ${M.dealerScen(c.dscen).name}, ${c.dN || 200} traders` : c.task === 'kyle' ? 'Kyle insider game' : c.task === 'lob' ? `Order book: ${(M.LOB_TASKS.find(x => x.id === c.lobTask) || {}).name}, tick ${Math.round(c.tick * 100)}¢${lobOptsLabel(c.opts)}` : `Trading floor: ${c.scen}`; },
  scoreOf(c, run) { return run?.res?.score; },
  async submit(lock, payload) {
    const nick = ($('cNick').value || '').trim().slice(0, 40) || 'Anonymous';
    const run = { ...payload, at: Date.now(), nick };
    const code = btoa(unescape(encodeURIComponent(JSON.stringify({ c: lock.code, n: nick, t: payload.task, l: payload.log || payload.xs }))));
    const box = lock.task === 'dealer' ? $('dResult') : lock.task === 'kyle' ? $('kRound') : lock.task === 'lob' ? $('bResult') : $('fResult');
    const fallback = why => box.insertAdjacentHTML('beforeend', `<div class="msg">${why} Copy this result code and send it to your instructor:<textarea readonly id="rcode${Date.now()}">${esc(code)}</textarea></div>`);
    if (!this.db || !this.uid) { store.set('mlab-run-' + lock.code, run); fallback(this.db ? 'Your result could not be saved to the leaderboard from here.' : 'You are not signed in to Claude, so the result is not saved to a live leaderboard.'); return; }
    const ref = this.db.doc('scores/' + this.uid);
    try {
      const snap = await ref.get(); const cur = snap.exists ? JSON.parse(JSON.stringify(snap.data())) : { runs: {} };
      cur.nick = nick; cur.runs = cur.runs || {};
      const prev = cur.runs[lock.code];
      if (!prev || (!lock.once && (payload.res.score > prev.res.score))) { cur.runs[lock.code] = { ...run, attempts: (prev?.attempts || 0) + 1 }; }
      else cur.runs[lock.code].attempts = (prev.attempts || 1) + 1;
      await ref.set(cur);
      box.insertAdjacentHTML('beforeend', `<div class="msg ok">Saved to the leaderboard for session ${esc(lock.code)}.</div>`);
    } catch (e) { this.writable = false; store.set('mlab-run-' + lock.code, run); fallback('You do not have permission to save to the leaderboard.'); }
  }
};
$('cTask').innerHTML = M.SCEN.map(s => `<option value="floor:${s.id}">Trading floor: ${s.id}</option>`).join('') + '<option value="kyle">Kyle insider game (10 rounds)</option>' + M.DEALER_SCEN.map(s => `<option value="dealer:${s.id}">Dealer lab: ${esc(s.name)}</option>`).join('') +
  ['earn', 'buy20'].flatMap(k => [0.01, 0.05, 0.1].map(tk => `<option value="lob:${k}:${tk}">Order book: ${M.LOB_TASKS.find(x => x.id === k).name}, tick ${Math.round(tk * 100)}¢</option>`)).join('');
$('cSeed').value = Math.floor(Math.random() * 1e6);
function lockTo(c, code) {
  const lock = { code, task: c.task, scen: c.scen, seed: c.seed, dN: c.dN, once: !!c.once, lobTask: c.lobTask, tick: c.tick, sd: c.sd, opts: c.opts };
  if (c.task === 'lob') { bLockTo(lock, c); go('lob'); return; }
  if (c.task === 'dealer') { dLockTo(lock, c); go('dealer'); return; }
  if (c.task === 'kyle') { kNew(lock); $('kBanner').textContent = `Classroom session ${code}: ${c.title || ''} Fixed parameters and seed.`; $('kBanner').classList.remove('hide'); go('kyle'); }
  else {
    F.lock = lock; $('fScen').value = c.scen; $('fSeed').value = c.seed; $('fScen').disabled = $('fSeed').disabled = $('fNewSeed').disabled = true; $('fSpeed').value = '1'; $('fSpeed').disabled = true;
    $('fDesc').textContent = M.scen(c.scen).sugg; fReset();
    $('fBanner').textContent = `Classroom session ${code}: ${c.title || ''} Everyone gets the same market (seed ${c.seed}). No pausing.${c.once ? ' One attempt.' : ' Best attempt counts.'}`; $('fBanner').classList.remove('hide'); go('floor');
  }
}
function unlock() {
  F.lock = null; ['fScen', 'fSeed', 'fNewSeed', 'fSpeed'].forEach(i => $(i).disabled = false); $('fBanner').classList.add('hide');
  bUnlock(); dUnlock();
  K.lock = null; ['kP0', 'kS0', 'kSu', 'kSeed', 'kNew'].forEach(i => $(i).disabled = false); $('kBanner').classList.add('hide');
}
function cJoinedDraw() {
  const code = cls.joined; const c = code && cls.classes[code];
  if (!code) { $('cJoined').innerHTML = ''; return; }
  if (!c) { $('cJoined').innerHTML = `<div class="msg bad">No session called ${esc(code)} was found.</div>`; return; }
  const mine = cls.myRun(code);
  $('cJoined').innerHTML = `<div class="msg ${c.open ? 'ok' : 'bad'}"><b>${esc(c.title || code)}</b><br>${esc(cls.taskLabel(c))}, seed ${esc(c.seed)}. ${c.open ? 'Open.' : 'Closed by the instructor.'}${mine ? ` Your saved score: ${fmt(mine.res?.score)}.` : ''}</div>
    <div class="row"><button id="cGo" class="pri" ${c.open ? '' : 'disabled'}>Go to the task</button><button id="cLeave">Leave session</button></div>`;
  $('cGo').addEventListener('click', () => lockTo(c, code));
  $('cLeave').addEventListener('click', () => { cls.joined = null; unlock(); cJoinedDraw(); cLbDraw(); });
}
function lbRows(code) {
  const c = cls.classes[code]; const rows = [];
  for (const [id, s] of Object.entries(cls.scores)) { const r = s?.runs?.[code]; if (r && r.res) rows.push({ id, nick: r.nick || s.nick || 'Anonymous', score: +r.res.score, r, manual: !!s.manual }); }
  rows.sort((a, b) => b.score - a.score); return rows;
}
function cLbDraw() {
  const code = cls.joined || cls.viewing; const c = code && cls.classes[code];
  $('cLbTitle').textContent = c ? `Leaderboard: ${c.title || code}` : 'Leaderboard';
  if (!c) { $('cLb').innerHTML = '<tbody><tr><td class="note">Join a session to see its leaderboard.</td></tr></tbody>'; return; }
  if (c.fromKey && !cls.db) { $('cLb').innerHTML = '<tbody><tr><td class="note">Your instructor keeps the leaderboard for this session. When you finish, send them your result code.</td></tr></tbody>'; return; }
  const rows = lbRows(code), floor = c.task !== 'kyle' && c.task !== 'dealer', split = (c.task === 'floor' && M.scen(c.scen).task === 'buy1000') || (c.task === 'lob' && c.lobTask === 'buy20');
  $('cLb').innerHTML = `<thead><tr><th>#</th><th>Name</th><th>${split ? 'Shortfall (¢/share, higher is better)' : 'Score'}</th>${floor ? '<th>Shares</th><th>Trades</th>' : ''}${cls.teach ? '<th>Check</th>' : ''}</tr></thead><tbody>` +
    rows.map((x, i) => `<tr${x.id === cls.uid ? ' style="font-weight:700"' : ''}><td>${i + 1}</td><td>${esc(x.nick)}${x.manual ? ' (code)' : ''}</td><td>${fmt(x.score)}</td>${floor ? `<td>${esc(x.r.res.shares)}</td><td>${c.task === 'lob' ? (+x.r.res.fills || 0) : (+x.r.res.buys || 0) + (+x.r.res.sells || 0)}</td>` : ''}${cls.teach ? `<td>${verify(c, x.r) ? '✓ replayed' : '✗ mismatch'}</td>` : ''}</tr>`).join('') + '</tbody>';
}
function rescore(c, task, log) {
  if (task === 'kyle') { const s = M.kyleScore({ ...KYLE_CLASS, seed: c.seed }, (log || []).map(Number).slice(0, KYLE_CLASS.rounds)); return { score: Math.round(s.me * 100) / 100, opt: s.opt }; }
  if (c.task === 'dealer') return M.dealerRun({ ...M.dealerScen(c.dscen), N: c.dN || 200 }, c.seed, (log || []).filter(a => a && a.p && typeof a.r === 'number'));
  if (c.task === 'lob') return M.lobReplay(lobParams(c.lobTask, c.tick, c.sd || 0.15, c.opts), c.seed, (log || []).filter(a => a && typeof a.t === 'number'));
  return M.floorReplay(M.scen(c.scen), c.seed, (log || []).filter(a => a && typeof a.t === 'number'));
}
function verify(c, run) {
  try { const r = rescore(c, run.task, run.task === 'kyle' ? run.xs : run.log); return Math.abs(r.score - run.res.score) < 0.011; } catch { return false; }
}
function cSessionsDraw() {
  if (!cls.teach) return;
  const list = Object.entries(cls.classes).sort((a, b) => (b[1].created || 0) - (a[1].created || 0));
  $('cSessions').innerHTML = '<thead><tr><th>Code</th><th>Title</th><th>Task</th><th>Results</th><th></th></tr></thead><tbody>' + list.map(([code, c]) => `<tr><td><b>${esc(code)}</b></td><td>${esc(c.title)}</td><td>${esc(cls.taskLabel(c))}</td><td>${lbRows(code).length}</td>
    <td><button data-v="${esc(code)}">Leaderboard</button> <button data-k="${esc(code)}">Copy student key</button> <button data-o="${esc(code)}">${c.open ? 'Close' : 'Reopen'}</button> <button data-d="${esc(code)}">Delete</button></td></tr>`).join('') + '</tbody>';
}
$('cSessions').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !cls.db) return;
  if (b.dataset.k) { copyText(cls.keyOf(b.dataset.k, cls.classes[b.dataset.k]), b); return; }
  if (b.dataset.v) { cls.viewing = b.dataset.v; if (!cls.joined) cLbDraw(); else { cls.joined = null; cJoinedDraw(); cLbDraw(); } $('cLb').scrollIntoView({ behavior: 'smooth' }); }
  if (b.dataset.o) { const c = cls.classes[b.dataset.o]; await cls.db.doc('classes/' + b.dataset.o).update({ open: !c.open }); }
  if (b.dataset.d) {
    if (b.textContent !== 'Confirm delete') { b.textContent = 'Confirm delete'; setTimeout(() => b.isConnected && (b.textContent = 'Delete'), 4000); return; }
    await cls.db.doc('classes/' + b.dataset.d).delete();
  }
});
$('cJoin').addEventListener('click', () => {
  const raw = $('cCode').value.trim().replace(/\s+/g, ''); if (!raw) return;
  if (!$('cNick').value.trim()) { $('cJoined').innerHTML = '<div class="msg bad">Enter a name for the leaderboard first.</div>'; return; }
  let code = raw.toUpperCase();
  if (raw.includes('.')) { const k = cls.fromKey(raw); if (!k) { $('cJoined').innerHTML = '<div class="msg bad">That session key is incomplete. Copy the whole key again.</div>'; return; } code = k.code; if (!cls.classes[code]) cls.classes[code] = k.c; }
  store.set('mlab-nick', $('cNick').value.trim());
  cls.joined = code; cls.viewing = null; cJoinedDraw(); cLbDraw();
});
$('cCreate').addEventListener('click', async () => {
  if (!cls.db) return; const t = $('cTask').value;
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 4; i++) code += abc[Math.floor(Math.random() * abc.length)];
  const c = { title: $('cTitle').value.trim().slice(0, 80) || code, task: t.split(':')[0], scen: t.startsWith('floor:') ? t.split(':')[1] : null, lobTask: t.startsWith('lob:') ? t.split(':')[1] : null, dscen: t.startsWith('dealer:') ? t.split(':')[1] : null, dN: t.startsWith('dealer:') ? (+$('dN').value || 200) : null, tick: t.startsWith('lob:') ? +t.split(':')[2] : null, sd: t.startsWith('lob:') ? +$('bVol').value : null, opts: t.startsWith('lob:') ? bOpts() : null, seed: Math.round(num('cSeed')) || 1, once: $('cOnce').checked, open: true, created: Date.now() };
  try { await cls.db.doc('classes/' + code).set(c); $('cCodesMsg').innerHTML = `<div class="msg ok">Session <b>${code}</b> is open. Signed-in students need only this code. Students without a Claude account need the student key:<textarea readonly>${esc(cls.keyOf(code, c))}</textarea></div>`; $('cSeed').value = Math.floor(Math.random() * 1e6); }
  catch (e) { $('cCodesMsg').innerHTML = `<div class="msg bad">Could not create the session (${esc(e?.code || e)}).</div>`; }
});
$('cAddCodes').addEventListener('click', async () => {
  const lines = $('cCodes').value.split(/\s+/).filter(Boolean); let ok = 0; const bad = [];
  for (const ln of lines) {
    try {
      const o = JSON.parse(decodeURIComponent(escape(atob(ln)))); const c = cls.classes[o.c]; if (!c) throw 'unknown session ' + o.c;
      const res = rescore(c, o.t, o.l); const run = { task: o.t, res, at: Date.now(), nick: String(o.n || 'Anonymous').slice(0, 40), attempts: 1 };
      if (o.t === 'kyle') run.xs = o.l; else run.log = o.l;
      const id = 'x-' + M.seedOf(o.c + '|' + run.nick).toString(36);
      await cls.db.doc('scores/' + id).set({ nick: run.nick, manual: true, runs: { [o.c]: run } }); ok++;
    } catch (e) { bad.push(ln.slice(0, 12) + '…'); }
  }
  $('cCodesMsg').innerHTML = `<div class="msg ${bad.length ? 'bad' : 'ok'}">Added ${ok} result${ok === 1 ? '' : 's'}.${bad.length ? ` Could not read ${bad.length}: ${esc(bad.join(', '))}` : ''}</div>`;
  if (ok) $('cCodes').value = '';
});
function resultsCsv() {
  const rows = [];
  for (const [code, c] of Object.entries(cls.classes)) for (const x of lbRows(code)) rows.push({ session: code, title: c.title, task: cls.taskLabel(c), seed: c.seed, name: x.nick, score: x.score, shares: x.r.res.shares ?? '', profit: x.r.res.profit ?? '', attempts: x.r.attempts ?? 1, from_code: x.manual ? 'yes' : 'no', verified: verify(c, x.r) ? 'yes' : 'no', saved: new Date(x.r.at).toISOString() });
  return toCsv(rows);
}
$('cCsv').addEventListener('click', e => saveFile('classroom-results.csv', resultsCsv(), e.currentTarget));
$('cCopyCsv').addEventListener('click', e => copyText(resultsCsv(), e.currentTarget));
$('cNick').value = store.get('mlab-nick', '') || $('cNick').value;

async function cInit() {
  const status = (t, k) => { $('cStatus').className = 'msg ' + (k || ''); $('cStatus').innerHTML = t; };
  const timer = setTimeout(() => status('Shared classroom data cannot be reached yet. Everything else works; results can still be shared with result codes.', 'bad'), 10000);
  let db = null, user = null;
  try { [db, user] = await Promise.all([window.claude?.use?.('db') ?? null, window.claude?.use?.('user') ?? null]); } catch { }
  if (!db) { clearTimeout(timer); status('Not signed in to Claude: you can still join a session by pasting the session key from your instructor. At the end you get a result code to send them.', ''); return; }
  cls.db = db; cls.user = user;
  try { cls.uid = user ? await user.id() : null; } catch { }
  try { cls.teach = user ? !!(await user.canEdit()) : false; } catch { }
  $('cTeach').classList.toggle('hide', !cls.teach);
  db.collection('classes').onSnapshot(s => {
    clearTimeout(timer); const keyed = Object.entries(cls.classes).filter(([, c]) => c.fromKey); cls.classes = {}; s.docs.forEach(d => cls.classes[d.id] = d.data()); keyed.forEach(([k, c]) => { if (!cls.classes[k]) cls.classes[k] = c; });
    status(cls.teach ? 'You are the instructor here: open sessions below, and share the page with students as Contributors so their scores save.' : 'Connected. Enter the session code your instructor gave you.', 'ok');
    cJoinedDraw(); cLbDraw(); cSessionsDraw();
  }, e => status('Classroom data is unavailable right now (' + esc(e.code) + ').', 'bad'));
  db.collection('scores').onSnapshot(s => { cls.scores = {}; s.docs.forEach(d => cls.scores[d.id] = d.data()); cJoinedDraw(); cLbDraw(); cSessionsDraw(); }, () => { });
}

// ================= boot =================
gmDraw(); lDraw(); eMake(); dLabels(); dFillWorld(); dNewWorld(); fSetScen(); fHist(); bReset(); kNew(); cLbDraw();
$('pSim').click(); rGo(); route();
cInit();
}
