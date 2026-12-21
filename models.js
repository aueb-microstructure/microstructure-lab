// Market microstructure models: pure functions, no DOM.
// Shared by the page (window.M) and the Node tests (module.exports).
(function (root) {
  const M = {};

  // ---------- random numbers (seeded, reproducible) ----------
  M.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  M.seedOf = function (x) { // number or string -> uint32
    const s = String(x);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  M.normal = function (r) {
    let u = 0; while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  };
  M.expo = function (r, rate) { return -Math.log(1 - r()) / rate; };
  M.poisson = function (r, lam) {
    let k = 0;
    while (lam > 0) { // Knuth in chunks keeps exp(-lam) away from underflow
      const l = Math.min(lam, 30); lam -= l;
      const L = Math.exp(-l); let p = 1;
      for (;;) { p *= r(); if (p <= L) break; k++; }
    }
    return k;
  };
  M.shuffle = function (a, r) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  // ---------- Glosten–Milgrom (Hasbrouck's event tree) ----------
  // d = Pr(V = VL). Informed fraction mu; uninformed buy or sell with prob 1/2.
  M.gm = function ({ VL, VH, d, mu }) {
    const pB_L = (1 - mu) / 2, pB_H = mu + (1 - mu) / 2;
    const pS_L = mu + (1 - mu) / 2, pS_H = (1 - mu) / 2;
    const pB = d * pB_L + (1 - d) * pB_H, pS = d * pS_L + (1 - d) * pS_H;
    const dB = d * pB_L / pB, dS = d * pS_L / pS; // Pr(V=VL | buy), Pr(V=VL | sell)
    const ask = dB * VL + (1 - dB) * VH, bid = dS * VL + (1 - dS) * VH;
    const EV = d * VL + (1 - d) * VH;
    // dealer's expected profit per arriving trader, split by type (each sums to zero overall)
    const infLoss = mu * ((1 - d) * (VH - ask) + d * (bid - VL));
    const uninfGain = (1 - mu) * (d * 0.5 * (ask - VL) + (1 - d) * 0.5 * (ask - VH) + d * 0.5 * (VL - bid) + (1 - d) * 0.5 * (VH - bid));
    return { pB, pS, dB, dS, ask, bid, spread: ask - bid, EV, infLoss, uninfGain,
      leaves: [ // value, type, side, total probability
        { v: 'L', t: 'I', s: 'B', p: d * mu * 0 }, { v: 'L', t: 'I', s: 'S', p: d * mu },
        { v: 'L', t: 'U', s: 'B', p: d * (1 - mu) / 2 }, { v: 'L', t: 'U', s: 'S', p: d * (1 - mu) / 2 },
        { v: 'H', t: 'I', s: 'B', p: (1 - d) * mu }, { v: 'H', t: 'I', s: 'S', p: 0 },
        { v: 'H', t: 'U', s: 'B', p: (1 - d) * (1 - mu) / 2 }, { v: 'H', t: 'U', s: 'S', p: (1 - d) * (1 - mu) / 2 }] };
  };
  M.gmUpdate = function (p, d, side) { const q = M.gm({ ...p, d }); return side === 'B' ? q.dB : q.dS; };

  // One sequential-trade path. trades: optional fixed array of 'B'/'S'; otherwise drawn from the model.
  M.gmPath = function ({ VL, VH, d0, mu, n, seed, trades, V }) {
    const r = M.rng(seed);
    const low = V != null ? V === VL : r() < d0;
    const Vt = low ? VL : VH;
    let d = d0; const rows = [];
    let pnlI = 0, pnlU = 0;
    for (let i = 0; i < (trades ? trades.length : n); i++) {
      const q = M.gm({ VL, VH, d, mu });
      let type, side;
      if (trades) { side = trades[i]; type = '?'; }
      else {
        type = r() < mu ? 'I' : 'U';
        side = type === 'I' ? (low ? 'S' : 'B') : (r() < 0.5 ? 'B' : 'S');
      }
      const price = side === 'B' ? q.ask : q.bid;
      const dealer = side === 'B' ? price - Vt : Vt - price;
      if (type === 'I') pnlI += dealer; else if (type === 'U') pnlU += dealer;
      d = side === 'B' ? q.dB : q.dS;
      rows.push({ i: i + 1, bid: q.bid, ask: q.ask, spread: q.spread, side, type, price, dAfter: d, EV: d * VL + (1 - d) * VH, pnlI, pnlU });
    }
    return { V: Vt, rows };
  };

  // ---------- Easley–O'Hara sequential model (formulas as in the workbook) ----------
  // th = Pr(information event), d = Pr(bad | event). No event: value V. Good: Vup. Bad: Vdn.
  // Uninformed: buy, sell, no-trade with prob 1/3 each. Informed (fraction mu) trade only after an event.
  M.eoQuotes = function ({ V, Vup, Vdn, mu }, th, d) {
    const ask = (Vup * th * (1 - d) * (1 + 2 * mu) + V * (1 - th) * (1 - mu) + Vdn * th * d * (1 - mu)) / (3 * th * (1 - d) * mu + (1 - mu));
    const bid = (Vup * th * (1 - d) * (1 - mu) + V * (1 - th) * (1 - mu) + Vdn * th * d * (1 + 2 * mu)) / (3 * th * d * mu + 1 - mu);
    const EV = (1 - th) * V + th * ((1 - d) * Vup + d * Vdn);
    return { ask, bid, spread: ask - bid, EV };
  };
  M.eoUpdate = function (mu, th, d, side) {
    if (side === 'B') return [th * (mu * (2 - 3 * d) + 1) / (3 * th * mu * (1 - d) + 1 - mu), d * (1 - mu) / (mu * (2 - 3 * d) + 1)];
    if (side === 'S') return [th * (mu * (3 * d - 1) + 1) / (3 * th * mu * d + 1 - mu), d * (2 * mu + 1) / (mu * (3 * d - 1) + 1)];
    return [th * (1 - mu) / (3 * (1 - th) * mu + 1 - mu), d];
  };
  M.eoPath = function (p, trades) {
    let th = p.th0, d = p.d0; const rows = [{ i: 0, th, d, ...M.eoQuotes(p, th, d) }];
    trades.forEach((s, k) => { [th, d] = M.eoUpdate(p.mu, th, d, s); rows.push({ i: k + 1, side: s, th, d, ...M.eoQuotes(p, th, d) }); });
    return rows;
  };
  M.eoDraw = function (p, n, r) { // draw a hidden state and n trades from the model
    const ev = r() < p.th0, bad = ev && r() < p.d0;
    const state = !ev ? 'none' : bad ? 'bad' : 'good';
    const trades = [];
    for (let i = 0; i < n; i++) {
      if (r() < p.mu) trades.push(state === 'none' ? 'N' : state === 'bad' ? 'S' : 'B');
      else { const u = r(); trades.push(u < 1 / 3 ? 'B' : u < 2 / 3 ? 'S' : 'N'); }
    }
    return { state, trades };
  };

  // ---------- PIN: EKOP daily Poisson model and maximum likelihood ----------
  M.pinSim = function ({ alpha, delta, mu, eb, es, days, seed }) {
    const r = M.rng(seed), out = [];
    for (let i = 0; i < days; i++) {
      const ev = r() < alpha, bad = ev && r() < delta;
      out.push({ B: M.poisson(r, eb + (ev && !bad ? mu : 0)), S: M.poisson(r, es + (bad ? mu : 0)), type: !ev ? 'none' : bad ? 'bad' : 'good' });
    }
    return out;
  };
  M.pinLL = function (th, data) { // th = {alpha, delta, mu, eb, es}; log-likelihood without the factorial constants
    const { alpha: a, delta: d, mu, eb, es } = th; let ll = 0;
    const lb = Math.log(eb), ls = Math.log(es), lbm = Math.log(eb + mu), lsm = Math.log(es + mu);
    for (const { B, S } of data) {
      const x0 = Math.log(1 - a) - eb - es + B * lb + S * ls;
      const xb = Math.log(a * d) - eb - es - mu + B * lb + S * lsm;
      const xg = Math.log(a * (1 - d)) - eb - mu - es + B * lbm + S * ls;
      const m = Math.max(x0, xb, xg);
      ll += m + Math.log(Math.exp(x0 - m) + Math.exp(xb - m) + Math.exp(xg - m));
    }
    return ll;
  };
  M.nelderMead = function (f, x0, { iters = 600, step = 0.5 } = {}) {
    const n = x0.length; let s = [x0.slice()];
    for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += step; s.push(x); }
    let fs = s.map(f);
    for (let k = 0; k < iters; k++) {
      const idx = fs.map((v, i) => i).sort((a, b) => fs[a] - fs[b]); s = idx.map(i => s[i]); fs = idx.map(i => fs[i]);
      if (Math.abs(fs[n] - fs[0]) < 1e-9) break;
      const c = new Array(n).fill(0);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += s[i][j] / n;
      const pt = t => c.map((v, j) => v + t * (s[n][j] - v));
      const xr = pt(-1), fr = f(xr);
      if (fr < fs[0]) { const xe = pt(-2), fe = f(xe); if (fe < fr) { s[n] = xe; fs[n] = fe; } else { s[n] = xr; fs[n] = fr; } }
      else if (fr < fs[n - 1]) { s[n] = xr; fs[n] = fr; }
      else {
        const xc = fr < fs[n] ? pt(-0.5) : pt(0.5), fc = f(xc);
        if (fc < Math.min(fr, fs[n])) { s[n] = xc; fs[n] = fc; }
        else { for (let i = 1; i <= n; i++) { s[i] = s[i].map((v, j) => s[0][j] + 0.5 * (v - s[0][j])); fs[i] = f(s[i]); } }
      }
    }
    const b = fs.indexOf(Math.min(...fs)); return { x: s[b], f: fs[b] };
  };
  M.pinFit = function (data) {
    const sig = z => 1 / (1 + Math.exp(-z)), lg = p => Math.log(p / (1 - p));
    const unpack = x => ({ alpha: sig(x[0]), delta: sig(x[1]), mu: Math.exp(x[2]), eb: Math.exp(x[3]), es: Math.exp(x[4]) });
    const mB = data.reduce((s, d) => s + d.B, 0) / data.length, mS = data.reduce((s, d) => s + d.S, 0) / data.length;
    const f = x => { const v = -M.pinLL(unpack(x), data); return Number.isFinite(v) ? v : 1e300; };
    let best = null;
    for (const a of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const d of [0.1, 0.5, 0.9]) for (const g of [0.1, 0.3, 0.5]) {
      // Yan–Zhang style starting grid: share g of the average flow is attributed to informed trading
      const eb = Math.max(mB * (1 - g), 0.5), es = Math.max(mS * (1 - g), 0.5);
      const mu = Math.max(((mB + mS) * g) / (2 * a), 0.5);
      const res = M.nelderMead(f, [lg(a), lg(d), Math.log(mu), Math.log(eb), Math.log(es)], { iters: 400 });
      if (!best || res.f < best.f) best = res;
    }
    const fin = M.nelderMead(f, best.x, { iters: 800, step: 0.1 });
    const th = unpack(fin.x);
    th.pin = M.pinOf(th); th.ll = -fin.f;
    return th;
  };
  M.pinOf = ({ alpha, mu, eb, es }) => alpha * mu / (alpha * mu + eb + es);

  // ---------- Roll (1984) ----------
  M.rollSim = function ({ c, su, n, seed }) {
    const r = M.rng(seed); let m = 20; const p = [];
    for (let i = 0; i < n; i++) { m += su * M.normal(r); p.push(m + c * (r() < 0.5 ? 1 : -1)); }
    return p;
  };
  M.rollEstimate = function (p) {
    const dp = []; for (let i = 1; i < p.length; i++) dp.push(p[i] - p[i - 1]);
    const n = dp.length - 1; if (n < 2) return { cov: NaN, c: NaN, n: 0 };
    const mean = dp.reduce((a, b) => a + b, 0) / dp.length; let cov = 0, v = 0;
    for (let i = 1; i < dp.length; i++) cov += (dp[i] - mean) * (dp[i - 1] - mean);
    for (const x of dp) v += (x - mean) ** 2;
    cov /= n; v /= dp.length;
    return { cov, var: v, c: cov < 0 ? Math.sqrt(-cov) : NaN, n: dp.length };
  };

  // ---------- Kyle (1985), one auction ----------
  M.kyleEq = ({ S0, su }) => ({ beta: su / Math.sqrt(S0), lambda: Math.sqrt(S0) / (2 * su) });
  M.kyleRounds = function ({ p0, S0, su, rounds, seed }) {
    const r = M.rng(seed), out = [];
    for (let i = 0; i < rounds; i++) out.push({ v: p0 + Math.sqrt(S0) * M.normal(r), u: su * M.normal(r) });
    return out;
  };
  M.kyleScore = function (game, xs) {
    const { lambda, beta } = M.kyleEq(game); const rs = M.kyleRounds(game);
    let me = 0, opt = 0; const rows = [];
    rs.forEach((q, i) => {
      if (i >= xs.length) return;
      const x = xs[i], p = game.p0 + lambda * (x + q.u), pi = x * (q.v - p);
      const xo = beta * (q.v - game.p0), po = game.p0 + lambda * (xo + q.u), pio = xo * (q.v - po);
      me += pi; opt += pio; rows.push({ i: i + 1, v: q.v, x, u: q.u, p, pi, xo, pio });
    });
    return { rows, me, opt };
  };

  // ---------- Trading floor (rebuild of Hasbrouck's 7EX) ----------
  const D = { T: 60, hs: 0.05, seed: 123, sd: 0.5, drift: 0, mI: 10, kL: 12, kP: 0, kI: 0, lam: 0, gam: 0, task: 'profit' };
  M.SCEN = [
    { id: 'Demo', desc: 'Short demonstration: 30 s, no trend, no informed traders.', sugg: 'Watch the market without placing orders, then try market orders and pegged limit orders.', T: 30, seed: 100, sd: 0.3, kL: 20 },
    { id: 'DemoLong', desc: 'Longer demo: 2 min, no trend, no informed traders.', sugg: 'Watch the market evolve, then try market and pegged limit orders.', T: 120, seed: 200, kL: 20 },
    { id: 'PriceP', desc: 'Price pressure: 2 min, value never changes, no crowd orders.', sugg: 'Look at the effect of your own market orders on the bid and the offer, and how it decays.', T: 120, sd: 0, mI: 0, kL: 0, lam: 0.2, gam: 0.1 },
    { id: 'Uptrend', desc: 'Upward trend, 1 min.', sugg: 'You can profit by buying early. Compare market and limit orders.', sd: 0.1, drift: 1, kL: 15, lam: 0.2, gam: 0.1 },
    { id: 'DownTrend', desc: 'Downward trend, 1 min.', sugg: 'Sell (short) early, and try to go home flat.', sd: 0.1, drift: -1, kL: 15, lam: 0.2, gam: 0.1 },
    { id: 'Split1', desc: 'Buy 1,000 shares in 2 min, with temporary price impact.', sugg: 'Buy 1,000 shares (10 orders of 100) by the close. Mix market and limit orders. Scored by implementation shortfall against the opening value.', T: 120, kL: 8, kP: 8, lam: 0.2, gam: 0.1, task: 'buy1000' },
    { id: 'Dealer1', desc: 'Act as a dealer, 1 min.', sugg: 'Make trading profits with limit orders and go home flat.', sd: 0.1, kL: 16 },
    { id: 'Dealer2', desc: 'Act as a dealer, 1 min, with price-sensitive liquidity traders.', sugg: 'Price-sensitive traders only trade with you if you improve the crowd quote by at least 2 cents. Go home flat.', sd: 0.1, kL: 5, kP: 10 },
    { id: 'InfTrd1', desc: 'Informed trader, no liquidity traders, 30 s.', sugg: 'An informed trader knows the closing value. Watch who trades and trade along.', T: 30, kL: 0, kI: 30 },
    { id: 'InfTrd2', desc: 'Informed and liquidity traders, 2 min.', sugg: 'Some trades come from a trader who knows the closing value. Try to tell them apart and trade along.', T: 120, kL: 10, kI: 30 },
    { id: 'InfTrd3', desc: 'Informed and liquidity traders with price impact, 2 min (new).', sugg: 'As InfTrd2, but every trade moves the crowd quotes. Watch the order flow imbalance.', T: 120, kL: 10, kI: 20, lam: 0.1, gam: 0.04 }
  ].map(s => ({ ...D, ...s }));
  M.scen = id => M.SCEN.find(s => s.id === id) || M.SCEN[0];

  M.floor = function (p, seed) {
    const T = p.T, m0 = 20, E = [];
    // value path, exactly as 7EX: Poisson revision times, normal increments scaled to the day
    const rv = M.rng(M.seedOf('v' + seed)); let t = 0, m = m0, mClose = m0;
    if (p.mI > 0) while (t < T) {
      const dt = 60 * M.expo(rv, p.mI); t += dt;
      if (p.sd > 0) m += p.drift * dt / T + Math.sqrt(dt / T) * p.sd * M.normal(rv);
      if (t < T) { E.push({ t, k: 'v', m }); mClose = m; }
    }
    const arr = (key, rate, k) => { if (!(rate > 0)) return; const r = M.rng(M.seedOf(key + seed)); let t = 0; for (;;) { t += 60 * M.expo(r, rate); if (t >= T) break; E.push({ t, k, dir: r() < 0.5 ? 1 : -1 }); } };
    arr('L', p.kL, 'L'); arr('P', p.kP, 'P'); arr('I', p.kI, 'I');
    for (let s = 1; s < T; s++) E.push({ t: s, k: 'tick' });
    const ord = { v: 0, tick: 1, L: 2, P: 2, I: 2 };
    E.sort((a, b) => a.t - b.t || ord[a.k] - ord[b.k]);
    return { p, seed, E, mClose, m0, T };
  };

  const r2 = x => Math.round(x * 100) / 100;
  const floor2 = x => Math.floor(x * 100 + 1e-7) / 100, ceil2 = x => Math.ceil(x * 100 - 1e-7) / 100;

  M.Engine = function (mk) {
    const p = mk.p, st = {
      t: 0, m: mk.m0, maB: 0, maS: 0, maT: 0, bp: 0, op: 0, lastBp: 0, lastOp: 0,
      shares: 0, cash: 0, buys: 0, sells: 0, act: 0, pas: 0, wash: 0, ei: 0, done: false,
      tape: [], quotes: [], log: [], lastMO: -1
    };
    st.CBB = floor2(mk.m0 - p.hs); st.CBO = ceil2(mk.m0 + p.hs);
    const nbb = () => r2(st.CBB + (st.bp > 0 ? st.bp : 0)), nbo = () => r2(st.CBO - (st.op > 0 ? st.op : 0));
    const snap = () => st.quotes.push({ t: st.t, cbb: st.CBB, cbo: st.CBO, mb: st.bp > 0 ? nbb() : null, mo: st.op > 0 ? nbo() : null, m: st.m });
    const mStep = dir => {
      const w = Math.exp(-p.lam * (st.t - st.maT));
      st.maB = w * st.maB + (dir === 1 ? 1 : 0); st.maS = w * st.maS + (dir === -1 ? 1 : 0); st.maT = st.t;
      st.CBB = floor2(st.m - p.hs - p.gam * st.maS); st.CBO = ceil2(st.m + p.hs + p.gam * st.maB);
      if (st.bp > 0 && st.op > 0 && nbb() >= nbo()) { st.bp = 0; st.op = 0; } // crossed pegs are cancelled
      snap();
    };
    const trade = (dir, price, me, passive, who) => {
      // dir: +1 buyer-initiated, -1 seller-initiated
      if (me && passive) st.wash++;
      else if (me) { st.shares += dir * 100; st.cash -= dir * 100 * price; dir === 1 ? st.buys++ : st.sells++; st.act++; }
      else if (passive) { st.shares -= dir * 100; st.cash += dir * 100 * price; dir === -1 ? st.buys++ : st.sells++; st.pas++; }
      st.tape.push({ t: st.t, price, dir, who, mine: me || passive, side: me ? 'active' : passive ? 'passive' : '' });
      if (passive) { if (dir === -1) st.bp = 0; else st.op = 0; }
      mStep(dir);
    };
    const handle = e => {
      st.t = e.t;
      if (e.k === 'v') { st.m = e.m; mStep(0); }
      else if (e.k === 'tick') mStep(0);
      else if (e.k === 'L' || e.k === 'P') {
        const min = e.k === 'P' ? 0.02 : 0;
        if (e.dir === 1 && st.op >= min) trade(1, nbo(), false, st.op > 0, e.k);
        if (e.dir === -1 && st.bp >= min) trade(-1, nbb(), false, st.bp > 0, e.k);
      } else if (e.k === 'I') { // the 7EX bug (event never queued) is fixed here
        if (nbb() > mk.mClose + 0.01) trade(-1, nbb(), false, st.bp > 0, 'I');
        else if (nbo() < mk.mClose - 0.01) trade(1, nbo(), false, st.op > 0, 'I');
      }
    };
    const api = {
      st, mk, nbb, nbo,
      advance(T) {
        T = Math.min(T, mk.T);
        while (st.ei < mk.E.length && mk.E[st.ei].t <= T) handle(mk.E[st.ei++]);
        st.t = T; if (T >= mk.T) st.done = true;
      },
      act(a) { // a = {t, a: 'B'|'S'|'bp'|'op', v}
        if (st.done) return false;
        api.advance(a.t);
        if (a.a === 'B' || a.a === 'S') {
          if (st.lastMO >= 0 && a.t - st.lastMO < 0.25) return false;
          st.lastMO = a.t; st.log.push(a);
          if (a.a === 'B') trade(1, nbo(), true, st.op > 0, 'me'); else trade(-1, nbb(), true, st.bp > 0, 'me');
          return true;
        }
        let v = r2(Math.max(0, a.v));
        const room = r2(st.CBO - st.CBB - 0.01 - (a.a === 'bp' ? (st.op > 0 ? st.op : 0) : (st.bp > 0 ? st.bp : 0)));
        if (v > room) v = Math.max(0, room);
        st.log.push({ ...a, v });
        if (a.a === 'bp') { st.bp = v; if (v > 0) st.lastBp = v; } else { st.op = v; if (v > 0) st.lastOp = v; }
        snap(); return true;
      },
      mid: () => (st.CBB + st.CBO) / 2,
      result() { return M.floorScore(mk, st); }
    };
    snap();
    return api;
  };

  M.floorScore = function (mk, st) {
    const p = mk.p, mc = mk.mClose;
    const value = st.cash + st.shares * (st.done ? mc : (st.CBB + st.CBO) / 2);
    const liq = value - p.hs * Math.abs(st.shares);
    let pv = 0, q = 0, mpv = 0, mq = 0;
    for (const x of st.tape) { pv += x.price; q++; if (x.mine) { mpv += x.price; mq++; } }
    const res = {
      shares: st.shares, cash: r2(st.cash), mClose: r2(mc), profit: r2(value), score: r2(liq),
      buys: st.buys, sells: st.sells, active: st.act, passive: st.pas, wash: st.wash,
      vwap: q ? pv / q : null, myAvg: mq ? mpv / mq : null, metric: 'Profit after closing out at the half-spread ($)'
    };
    if (p.task === 'buy1000') {
      const rem = 1000 - st.shares;
      const cost = -st.cash + rem * (rem > 0 ? mc + p.hs : mc - p.hs);
      res.shortfall = r2((cost / 1000 - mk.m0) * 100) / 100; // $ per share over the 20.00 arrival value
      res.score = -Math.round((cost / 1000 - mk.m0) * 10000) / 100; // cents per share, negated so higher is better
      res.metric = 'Implementation shortfall, cents per share (closer to 0 or positive is better)';
    }
    return res;
  };
  M.floorReplay = function (p, seed, log) {
    const e = M.Engine(M.floor(p, seed));
    for (const a of log) e.act(a);
    e.advance(p.T); return e.result();
  };

  // ---------- Limit order book: continuous double auction, price-time priority ----------
  // Crowd order flow is generated from the seed alone, independent of the student's actions,
  // so every student faces the same stream; prices are interpreted against the book at arrival.
  M.LOB_TASKS = [
    { id: 'free', name: 'Free play', desc: 'Trade however you like. Watch where your orders sit in the queue and how fast they fill.' },
    { id: 'earn', name: 'Earn the spread', desc: 'Make money by providing liquidity. At the close your position is unwound by walking the book, so end close to flat.' },
    { id: 'buy20', name: 'Buy 20 lots', desc: 'Buy 2,000 shares (20 lots) before the close. Scored by implementation shortfall against the opening value; anything left is bought by walking the book at the close.' }
  ];
  M.LOB_DEF = { T: 120, tick: 0.01, sd: 0.15, lim: 5, mkt: 1.2, cxl: 6, d0: 0.02, dm: 0.06, target: 30, task: 'earn',
    ins: 0, mm: false, val: false, ann: false, news: false, // optional trader types
    tA: 0.6, insRate: 0.5, valRate: 0.8, valSd: 0.15, newsRate: 3, newsDur: 8, mmH: 0.03, mmSize: 5, mmLam: 0.02, mmGam: 0.01, crowdLam: 0.005, tau: 10 };
  M.LOB_WHO = { you: 'You', ins: 'Kyle insiders', news: 'News traders', val: 'Value traders', mm: 'Market maker', noise: 'Noise traders (market orders)', lim: 'Limit order crowd' };
  M.lobJump = function (seed) { const r = M.rng(M.seedOf('J' + seed)); return (r() < 0.5 ? -1 : 1) * (0.15 + 0.15 * r()); };
  M.lobFlow = function (p, seed) {
    const r = M.rng(M.seedOf('lob' + seed)), E = [];
    let v = 20; const V = [];
    for (let t = 0.5; t < p.T; t += 0.5) { v += p.sd * Math.sqrt(0.5 / 60) * M.normal(r); V.push({ t, v }); E.push({ t, k: 'v', v }); }
    for (let i = 0; i < 24; i++) E.push({ t: 0, k: 'lim', u: [i % 2 ? 0.9 : 0.1, r(), r()] });
    const arr = (k, rate, n) => { let t = 0; for (;;) { t += M.expo(r, rate); if (t >= p.T) break; const u = []; for (let j = 0; j < n; j++) u.push(r()); E.push({ t, k, u }); } };
    arr('lim', p.lim, 3); arr('mkt', p.mkt, 2); arr('cxl', p.cxl, 2);
    // optional traders: each type has its own random stream, so switching one on never changes the others
    const J = M.lobJump(seed), tA = p.tA * p.T, ann = !!(p.ann || p.ins > 0);
    const arr2 = (key, k, rate, n, t0, t1, extra) => { const rr = M.rng(M.seedOf(key + seed)); let t = t0; for (;;) { t += M.expo(rr, rate); if (t >= t1) break; const u = []; for (let j = 0; j < n; j++) u.push(rr()); E.push({ t, k, u, ...extra }); } };
    for (let i = 0; i < (p.ins | 0); i++) arr2('ins' + i, 'ins', p.insRate, 1, 0, tA, { i });
    if (p.val) arr2('val', 'val', p.valRate, 3, 0, p.T);
    if (ann) E.push({ t: tA, k: 'ann', J });
    if (ann && p.news) arr2('news', 'news', p.newsRate, 1, tA, Math.min(p.T, tA + p.newsDur));
    if (p.mm) for (let t = 0.25; t < p.T; t += 0.5) E.push({ t, k: 'mm' });
    const ord = { v: 0, ann: 0, mm: 1, lim: 1, val: 2, cxl: 2, mkt: 3, ins: 3, news: 3 };
    E.sort((a, b) => a.t - b.t || ord[a.k] - ord[b.k]);
    return { p, seed, E, J: ann ? J : 0, tA: ann ? tA : null, vClose: (V.length ? V[V.length - 1].v : 20) + (ann ? J : 0) };
  };
  M.LobEngine = function (flow) {
    const p = flow.p, tk = p.tick;
    const st = { t: 0, v: 20, bids: new Map(), asks: new Map(), nid: 1, shares: 0, cash: 0, fills: [], tape: [], quotes: [], log: [], mine: new Map(), ei: 0, done: false, lastMO: -1, probes: [], J: 0, annDone: false, I: 0, tI: 0, ag: {} };
    const fund = () => st.v + (st.annDone ? 0 : flow.J); // true value, known to insiders before the announcement
    const imb = () => st.I * Math.exp(-(st.t - st.tI) / p.tau);
    const acct = (who, dpos, dcash) => { const a = st.ag[who] || (st.ag[who] = { pos: 0, cash: 0, vol: 0 }); a.pos += dpos; a.cash += dcash; a.vol += Math.abs(dpos); };
    const book = side => side > 0 ? st.bids : st.asks;
    const best = side => { const b = book(side); let x = null; for (const k of b.keys()) if (x === null || (side > 0 ? k > x : k < x)) x = k; return x; };
    const bb = () => best(1), ba = () => best(-1);
    const snap = () => { const b = bb(), a = ba(); st.quotes.push({ t: st.t, b: b == null ? null : b * tk, a: a == null ? null : a * tk, v: st.v }); };
    // execute an incoming order of `size` lots on side (+1 buy) against the opposite book, up to limit price (ticks) or any price
    const take = (side, size, lim, who, own) => {
      const opp = book(-side);
      while (size > 0) {
        const px = best(-side); if (px == null) break;
        if (lim != null && (side > 0 ? px > lim : px < lim)) break;
        const q = opp.get(px), o = q[0], n = Math.min(size, o.size);
        o.size -= n; size -= n;
        const price = px * tk;
        st.tape.push({ t: st.t, price, size: n, dir: side, who, pwho: o.who || 'lim', mineActive: !!own, minePassive: !!o.own });
        if (!(own && o.own)) { acct(who, side * n * 100, -side * n * price * 100); acct(o.own ? 'you' : (o.who || 'lim'), -side * n * 100, side * n * price * 100); }
        st.I = imb() + side * n; st.tI = st.t;
        if (own && o.own) { /* self-trade: no change in position */ }
        else {
          if (own) { st.shares += side * n * 100; st.cash -= side * n * price * 100; st.fills.push({ t: st.t, side, n, price, passive: false }); }
          if (o.own) { st.shares -= side * n * 100; st.cash += side * n * price * 100; st.fills.push({ t: st.t, side: -side, n, price, passive: true, id: o.id }); }
        }
        if (o.probe && o.size === 0) o.probe.filled = st.t;
        if (o.size === 0) { q.shift(); if (o.own) st.mine.delete(o.id); }
        if (q.length === 0) opp.delete(px);
      }
      return size;
    };
    const rest = (side, px, size, own, probe, who) => {
      const b = book(side); if (!b.has(px)) b.set(px, []);
      const o = { id: st.nid++, side, px, size, own: !!own, t: st.t, probe, who: own ? 'you' : (who || 'lim') }; b.get(px).push(o);
      if (own) st.mine.set(o.id, o);
      return o;
    };
    const limit = (side, px, size, own, who, probe) => { const left = take(side, size, px, who, own); return left > 0 ? rest(side, px, left, own, probe, who) : null; };
    const crowdOrders = () => { const out = []; for (const b of [st.bids, st.asks]) for (const k of [...b.keys()].sort((x, y) => x - y)) for (const o of b.get(k)) if (!o.own && !o.probe && o.who !== 'mm') out.push(o); return out; };
    const remove = o => { const b = book(o.side), q = b.get(o.px); if (!q) return; const i = q.indexOf(o); if (i >= 0) q.splice(i, 1); if (!q.length) b.delete(o.px); if (o.own) st.mine.delete(o.id); };
    const handle = e => {
      st.t = e.t;
      if (e.k === 'v') st.v = e.v + (st.annDone ? flow.J : 0);
      else if (e.k === 'ann') { st.annDone = true; st.v += e.J; st.annAt = e.t; }
      else if (e.k === 'lim') {
        // limit order crowd: prices around the public value, nudged by recent order flow
        const c0 = st.v + p.crowdLam * imb();
        const side = e.u[0] < 0.5 ? 1 : -1, d = p.d0 + -Math.log(1 - e.u[1]) * p.dm, size = 1 + Math.floor(e.u[2] * 4);
        const px = side > 0 ? Math.floor((c0 - d) / tk + 1e-9) : Math.ceil((c0 + d) / tk - 1e-9);
        limit(side, px, size, false, 'lim');
      } else if (e.k === 'mkt') take(e.u[0] < 0.5 ? 1 : -1, 1 + Math.floor(e.u[1] * 3), null, 'noise', false);
      else if (e.k === 'ins') { // Kyle insider: knows the coming announcement, trades only while the price is still wrong
        const F = fund(), a = ba(), b = bb();
        if (a != null && F - a * tk > tk) take(1, Math.min(3, 1 + Math.floor((F - a * tk) / 0.1)), null, 'ins', false);
        else if (b != null && b * tk - F > tk) take(-1, Math.min(3, 1 + Math.floor((b * tk - F) / 0.1)), null, 'ins', false);
      } else if (e.k === 'val') { // value trader: noisy estimate of the true value; takes if the price is far off, otherwise posts a limit order
        const F = fund() + p.valSd * Math.sqrt(-2 * Math.log(1 - e.u[0] * 0.999999)) * Math.cos(2 * Math.PI * e.u[1]), a = ba(), b = bb();
        if (a != null && a * tk < F - 0.05) take(1, 2, null, 'val', false);
        else if (b != null && b * tk > F + 0.05) take(-1, 2, null, 'val', false);
        else if (e.u[2] < 0.5) limit(1, Math.floor((F - 0.04) / tk + 1e-9), 2, false, 'val');
        else limit(-1, Math.ceil((F + 0.04) / tk - 1e-9), 2, false, 'val');
      } else if (e.k === 'news') { // news trader: right after the announcement, picks off stale quotes
        const F = st.v, a = ba(), b = bb();
        if (a != null && a * tk < F - tk) take(1, 1 + Math.floor(e.u[0] * 3), Math.floor((F - tk) / tk + 1e-9), 'news', false);
        else if (b != null && b * tk > F + tk) take(-1, 1 + Math.floor(e.u[0] * 3), Math.ceil((F + tk) / tk - 1e-9), 'news', false);
      } else if (e.k === 'mm') { // market maker: requotes around the public value, learns from order flow, shades for inventory
        for (const bk of [st.bids, st.asks]) for (const [k, q] of [...bk]) { const keep = q.filter(o => o.who !== 'mm'); if (keep.length) bk.set(k, keep); else bk.delete(k); }
        const inv = (st.ag.mm?.pos || 0) / 100, fair = st.v + p.mmLam * imb() - p.mmGam * inv;
        let bp = Math.floor((fair - p.mmH) / tk + 1e-9), ap = Math.ceil((fair + p.mmH) / tk - 1e-9);
        const a = ba(), b = bb(); if (a != null) bp = Math.min(bp, a - 1); if (b != null) ap = Math.max(ap, b + 1); if (ap <= bp) ap = bp + 1;
        rest(1, bp, p.mmSize, false, null, 'mm'); rest(-1, ap, p.mmSize, false, null, 'mm');
        st.mmQ = { b: bp * tk, a: ap * tk, inv };
      }
      else if (e.k === 'cxl') {
        const c = crowdOrders(); if (!c.length || e.u[1] > c.length / p.target) { snap(); return; }
        remove(c[Math.floor(e.u[0] * c.length)]);
      }
      snap();
    };
    const api = {
      st, flow, tk, bb, ba,
      advance(T) { T = Math.min(T, p.T); while (st.ei < flow.E.length && flow.E[st.ei].t <= T) handle(flow.E[st.ei++]); st.t = T; if (T >= p.T) st.done = true; },
      act(a) { // {t, a:'L'|'M'|'X', side, px (ticks), size, id}
        if (st.done) return false; api.advance(a.t);
        const size = Math.max(1, Math.min(20, a.size | 0 || 1));
        if (a.a === 'M') { if (st.lastMO >= 0 && a.t - st.lastMO < 0.25) return false; st.lastMO = a.t; st.log.push({ ...a, size }); take(a.side, size, null, 'you', true); }
        else if (a.a === 'L') { if (!Number.isInteger(a.px)) return false; st.log.push({ ...a, size }); limit(a.side, a.px, size, true, 'you'); }
        else if (a.a === 'X') { const o = st.mine.get(a.id); if (!o) return false; st.log.push(a); remove(o); }
        snap(); return true;
      },
      // lots ahead of my order in its queue (time priority)
      ahead(o) { const q = book(o.side).get(o.px) || []; let n = 0; for (const x of q) { if (x === o) break; n += x.size; } return n; },
      depth(side, n) { const b = book(side); return [...b.keys()].sort((x, y) => side > 0 ? y - x : x - y).slice(0, n).map(k => ({ px: k, orders: b.get(k) })); },
      // value of unwinding `shares` against the current book (walk the book); unfilled remainder at the closing value +/- 10 ticks
      unwind() {
        let lots = Math.round(st.shares / 100), cash = 0; const side = lots > 0 ? 1 : -1; lots = Math.abs(lots);
        const b = book(side), keys = [...b.keys()].sort((x, y) => side > 0 ? y - x : x - y);
        for (const k of keys) for (const o of b.get(k)) { if (!lots) break; if (o.own) continue; const n = Math.min(lots, o.size); cash += side * n * k * tk * 100; lots -= n; }
        if (lots) cash += side * lots * (st.v - side * 10 * tk) * 100;
        return cash;
      },
      result() { return M.lobScore(api); },
      // profit of each trader group, marked at the closing value
      groups() { const v = st.v; return Object.entries(st.ag).map(([w, a]) => ({ who: w, name: M.LOB_WHO[w] || w, pos: a.pos, vol: a.vol, pnl: a.cash + a.pos * v })).sort((x, y) => y.pnl - x.pnl); }
    };
    snap();
    return api;
  };
  M.lobScore = function (e) {
    const st = e.st, p = e.flow.p, r2 = x => Math.round(x * 100) / 100;
    const mid = (e.bb() != null && e.ba() != null) ? (e.bb() + e.ba()) / 2 * e.tk : st.v;
    const markClose = st.cash + st.shares * st.v;
    const res = { shares: st.shares, cash: r2(st.cash), vClose: r2(st.v), profit: r2(st.cash + st.shares * (st.done ? st.v : mid)),
      fills: st.fills.length, passive: st.fills.filter(f => f.passive).length, active: st.fills.filter(f => !f.passive).length };
    if (p.task === 'buy20') {
      const need = 2000 - st.shares; let cost = -st.cash;
      if (need !== 0) { const save = st.shares; st.shares = -need; cost += -e.unwind(); st.shares = save; }
      res.shortfall = (cost / 2000 - 20) * 100; // cents per share
      res.score = r2(-res.shortfall);
      res.metric = 'Implementation shortfall, cents per share (higher is better)';
    } else {
      res.score = r2(st.cash + e.unwind());
      res.metric = 'Profit after unwinding your position against the book ($)';
    }
    res.markClose = r2(markClose);
    return res;
  };
  M.lobReplay = function (p, seed, log) { const e = M.LobEngine(M.lobFlow(p, seed)); for (const a of log) e.act(a); e.advance(p.T); return e.result(); };
  // Market quality without the student: average spread, depth and the fate of probe orders that join the best bid
  M.lobStats = function (p, seed) {
    const e = M.LobEngine(M.lobFlow(p, seed)); const st = e.st; let n = 0, spr = 0, dep = 0, lv = 0; const probes = [];
    for (let t = 1; t < p.T; t += 1) {
      e.advance(t); const b = e.bb(), a = e.ba();
      if (b != null && a != null) { n++; spr += (a - b) * e.tk; dep += st.bids.get(b).reduce((s, o) => s + o.size, 0); lv += st.bids.get(b).length; }
      if (t % 4 === 0 && b != null && t + 15 < p.T) { const pr = { t0: t, filled: null }; const o = (st.bids.get(b).push({ id: st.nid++, side: 1, px: b, size: 1, own: false, t, probe: pr }), st.bids.get(b).slice(-1)[0]); pr.o = o; pr.ahead = e.ahead(o); probes.push(pr); }
      for (const pr of probes) if (!pr.done && pr.filled == null && t - pr.t0 >= 15) { pr.done = true; const q = st.bids.get(pr.o.px); if (q) { const i = q.indexOf(pr.o); if (i >= 0) { q.splice(i, 1); if (!q.length) st.bids.delete(pr.o.px); } } }
    }
    const filled = probes.filter(x => x.filled != null);
    return { spread: spr / n, depth: dep / n, orders: lv / n, ahead: probes.reduce((s, x) => s + x.ahead, 0) / probes.length,
      fillRate: filled.length / probes.length, wait: filled.length ? filled.reduce((s, x) => s + x.filled - x.t0, 0) / filled.length : NaN, trades: st.tape.length };
  };

  // ---------- Dealer lab: tune a GM or Easley–O'Hara quoting model before an announcement ----------
  // World: K analysts publish forecasts; exactly one is right and the true value is announced at the end.
  // Each arriving trader is noise (random side, mildly price-sensitive) or informed and believes one analyst
  // (highly price-sensitive: trades only when the quote leaves a gain, and the more gain the more likely).
  // Informed traders whose analyst is far from the current price arrive more often.
  M.DEALER_SCEN = [
    { id: 'consensus', name: 'Close consensus', desc: 'Five analysts who mostly agree. Few informed traders.', K: 5, sdF: 0.6, sI: 0.2 },
    { id: 'divided', name: 'Divided analysts', desc: 'Six analysts far apart. Informed traders disagree with each other as much as with you.', K: 6, sdF: 2.5, sI: 0.35 },
    { id: 'heavy', name: 'Heavy informed flow', desc: 'Four analysts and many informed traders hunting for mispricing. The right analyst has a large following.', K: 4, sdF: 1.5, sI: 0.55, edge: 3 },
    { id: 'quiet', name: 'Quiet market', desc: 'Mostly noise traders. They care little about price, but a very wide spread still drives some away.', K: 5, sdF: 1.2, sI: 0.12 },
    { id: 'outlier', name: 'One bold analyst', desc: 'Most analysts cluster, one is far away. Sometimes the outlier is right.', K: 6, sdF: 0.5, sI: 0.35, outlier: 3 }
  ].map(s => ({ N: 200, center: 50, kappa: 1.5, lamI: 0.05, lamN: 0.25, edge: 2, rival: true, ...s }));
  M.DEALER_RIVAL = { model: 'GM', states: 'analysts', mu: 0.3, eps: 0.7, theta: 0.9, c: 0.08, gam: 0.02 };
  M.dealerScen = id => M.DEALER_SCEN.find(s => s.id === id) || M.DEALER_SCEN[0];
  M.DEALER_DEF = { model: 'GM', states: 'analysts', mu: 0.3, eps: 0.7, theta: 0.9, c: 0.05, gam: 0.02, delta: 0.5 };
  M.dealerWorld = function (sc, seed) {
    const r = M.rng(M.seedOf('dw' + sc.id + '|' + seed));
    const F = [];
    for (let k = 0; k < sc.K; k++) F.push(Math.round((sc.center + sc.sdF * M.normal(r)) * 100) / 100);
    if (sc.outlier) F[sc.K - 1] = Math.round((sc.center + (r() < 0.5 ? -1 : 1) * sc.outlier) * 100) / 100;
    const right = Math.floor(r() * sc.K);
    const U = []; for (let i = 0; i < sc.N; i++) U.push([r(), r(), r(), r()]);
    return { sc, seed, F, right, V: F[right], U };
  };
  // Dealer's model: candidate values are the analysts' forecasts (plus a "no news" state at the consensus in EO)
  M.dealerStats = w => { const F = w.F, mean = F.reduce((a, b) => a + b, 0) / F.length; return { mean, sd: Math.sqrt(F.reduce((a, b) => a + (b - mean) ** 2, 0) / F.length) }; };
  // The dealer's candidate values. 'two': textbook V_down / V_up (plus V0 for "no news" in EO). 'analysts': every forecast.
  M.dealerStates = function (w, par) {
    const F = w.F, { mean } = M.dealerStats(w), eo = par.model === 'EO';
    if (par.states === 'analysts') return { vals: eo ? F.concat([mean]) : F.slice(), none: eo ? F.length : -1, names: F.map((f, j) => 'A' + (j + 1)).concat(eo ? ['no news'] : []) };
    return eo ? { vals: [par.vd, par.vu, par.v0], none: 2, names: ['V down', 'V up', 'V0'] } : { vals: [par.vd, par.vu], none: -1, names: ['V down', 'V up'] };
  };
  M.dealerResolve = function (w, par) { // relative settings (in analyst standard deviations) become values for this world
    if (!par.rel) return par; const { mean, sd } = M.dealerStats(w), r2 = x => Math.round(x * 100) / 100;
    const out = { ...par, vd: r2(mean - par.rel.kd * sd), vu: r2(mean + par.rel.ku * sd), v0: r2(mean + par.rel.k0 * sd) }; delete out.rel; return out;
  };
  M.dealerQuote = function (w, pi, par, inv) {
    const S = M.dealerStates(w, par), vals = S.vals;
    const m = vals.reduce((s, v, j) => s + pi[j] * v, 0);
    const pr = j => { // P(buy), P(sell), P(none) given state j under the dealer's model
      const ev = j !== S.none, v = vals[j];
      const dI = ev ? Math.sign(v - m) : 0;
      if (par.model === 'GM') return [par.mu * (dI > 0 ? 1 : dI === 0 ? 0.5 : 0) + (1 - par.mu) / 2, par.mu * (dI < 0 ? 1 : dI === 0 ? 0.5 : 0) + (1 - par.mu) / 2, 0];
      const u = (1 - par.mu) * par.eps / 2;
      return [par.mu * (dI > 0 ? 1 : 0) + u, par.mu * (dI < 0 ? 1 : 0) + u, (1 - par.mu) * (1 - par.eps) + par.mu * (dI === 0 ? 1 : 0)];
    };
    let nb = 0, db = 0, ns = 0, ds = 0;
    const P = vals.map((v, j) => pr(j));
    vals.forEach((v, j) => { nb += pi[j] * P[j][0] * v; db += pi[j] * P[j][0]; ns += pi[j] * P[j][1] * v; ds += pi[j] * P[j][1]; });
    const shade = par.gam * inv;
    const ask = (db > 0 ? nb / db : m) + par.c - shade, bid = (ds > 0 ? ns / ds : m) - par.c - shade;
    return { m, ask: Math.round(ask * 100) / 100, bid: Math.round(Math.min(bid, ask - 0.01) * 100) / 100, P, vals, names: S.names, none: S.none };
  };
  M.dealerPrior = (w, par) => {
    const K = w.F.length, d = par.delta ?? 0.5;
    if (par.states === 'analysts') return par.model === 'EO' ? w.F.map(() => par.theta / K).concat([1 - par.theta]) : w.F.map(() => 1 / K);
    return par.model === 'EO' ? [par.theta * d, par.theta * (1 - d), 1 - par.theta] : [d, 1 - d];
  };
  M.DealerEngine = function (w, par0) {
    par0 = M.dealerResolve(w, par0);
    const sc = w.sc, K = w.F.length, st = { i: 0, par: { ...par0 }, pi: M.dealerPrior(w, par0), inv: 0, cash: 0, rpi: M.dealerPrior(w, M.DEALER_RIVAL), rinv: 0, rcash: 0, share: 0, rows: [], log: [{ r: 0, p: { ...par0 } }], done: false, grp: { noise: { n: 0, pnl: 0 }, right: { n: 0, pnl: 0 }, wrong: { n: 0, pnl: 0 } }, lostNoise: 0, arrN: 0 };
    const api = {
      st, w,
      setPar(p) { // retune mid-run; a change of model restarts the beliefs from the prior
        if (st.done) return;
        p = M.dealerResolve(w, p);
        const modelChanged = (p.model && p.model !== st.par.model) || (p.states && p.states !== st.par.states);
        st.par = { ...st.par, ...p };
        if (modelChanged) st.pi = M.dealerPrior(w, st.par);
        else if (st.i === 0) st.pi = M.dealerPrior(w, st.par);
        const last = st.log[st.log.length - 1]; // several changes before the same trader count as one
        if (last && last.r === st.i && st.i > 0) last.p = { ...st.par }; else st.log.push({ r: st.i, p: { ...st.par } });
      },
      quote() { return M.dealerQuote(w, st.pi, st.par, st.inv / 100); },
      rquote() { return w.sc.rival ? M.dealerQuote(w, st.rpi, M.DEALER_RIVAL, st.rinv / 100) : null; },
      step() {
        if (st.done) return null;
        const q = api.quote(), u = w.U[st.i];
        const qr = sc.rival ? M.dealerQuote(w, st.rpi, M.DEALER_RIVAL, st.rinv / 100) : null;
        // traders see the best quote across dealers; ties are split at random
        const meA = !qr || q.ask < qr.ask || (q.ask === qr.ask && u[3] < 0.5), meB = !qr || q.bid > qr.bid || (q.bid === qr.bid && u[3] < 0.5);
        const ask = meA ? q.ask : qr.ask, bid = meB ? q.bid : qr.bid, mid = (bid + ask) / 2;
        // who arrives: informed weight grows with the gap between their analyst and the current price
        const fol = w.F.map((f, j) => j === w.right ? sc.edge : 1), fs = fol.reduce((a, b) => a + b, 0);
        const wN = 1 - sc.sI, ws = w.F.map((f, j) => sc.sI * fol[j] / fs * (1 + sc.kappa * Math.abs(f - mid) / Math.max(0.2, sc.sdF)));
        const tot = wN + ws.reduce((a, b) => a + b, 0);
        let x = u[0] * tot, type = 'noise', k = -1;
        if (x >= wN) { x -= wN; type = 'inf'; for (k = 0; k < K - 1 && x >= ws[k]; k++) x -= ws[k]; }
        let side = 0;
        if (type === 'noise') {
          st.arrN++;
          const s = u[1] < 0.5 ? 1 : -1, cost = s > 0 ? ask - mid : mid - bid;
          if (u[2] < Math.exp(-Math.max(0, cost) / sc.lamN)) side = s; else st.lostNoise++;
        } else {
          const f = w.F[k], gb = f - ask, gs = bid - f;
          if (gb > 0 && u[2] < 1 - Math.exp(-gb / sc.lamI)) side = 1;
          else if (gs > 0 && u[2] < 1 - Math.exp(-gs / sc.lamI)) side = -1;
        }
        const price = side > 0 ? ask : side < 0 ? bid : null, mine = side > 0 ? meA : side < 0 ? meB : false;
        const g = type === 'noise' ? 'noise' : k === w.right ? 'right' : 'wrong';
        if (side && mine) { st.inv -= side * 100; st.cash += side * 100 * price; st.grp[g].n++; st.grp[g].pnl += side * 100 * (price - w.V); st.share++; }
        else if (side) { st.rinv -= side * 100; st.rcash += side * 100 * price; }
        // Bayesian update under the dealer's (possibly wrong) model
        const obs = side > 0 ? 0 : side < 0 ? 1 : 2;
        if (!(st.par.model === 'GM' && obs === 2)) {
          const post = st.pi.map((p, j) => p * q.P[j][obs]); const s = post.reduce((a, b) => a + b, 0);
          if (s > 0) st.pi = post.map(p => p / s);
        }
        if (qr && obs !== 2) { const post = st.rpi.map((p, j) => p * qr.P[j][obs]); const s = post.reduce((a, b) => a + b, 0); if (s > 0) st.rpi = post.map(p => p / s); }
        const row = { i: st.i + 1, bid: q.bid, ask: q.ask, rbid: qr ? qr.bid : null, rask: qr ? qr.ask : null, m: q.m, side, price, mine, type, k, g, inv: st.inv, cash: st.cash };
        st.rows.push(row); st.i++;
        if (st.i >= sc.N) st.done = true;
        return row;
      },
      result() {
        const pnl = st.cash + st.inv * w.V, r2 = x => Math.round(x * 100) / 100;
        const spreads = st.rows.map(r => r.ask - r.bid);
        return { score: r2(pnl), pnl: r2(pnl), inv: st.inv, V: w.V, trades: st.rows.filter(r => r.side).length,
          avgSpread: spreads.length ? spreads.reduce((a, b) => a + b, 0) / spreads.length : null,
          lostNoise: st.lostNoise, arrNoise: st.arrN, myTrades: st.share, rival: w.sc.rival ? r2(st.rcash + st.rinv * w.V) : null, grp: JSON.parse(JSON.stringify(st.grp)), beliefRight: st.par.states === 'analysts' ? st.pi[w.right] : null, finalValue: M.dealerQuote(w, st.pi, st.par, 0).m };
      }
    };
    return api;
  };
  M.dealerRun = function (sc, seed, log) { // replay: log = [{r, p}], p applied before round r
    const w = M.dealerWorld(sc, seed), e = M.DealerEngine(w, log[0].p); let li = 1;
    while (!e.st.done) { while (li < log.length && log[li].r <= e.st.i) e.setPar(log[li++].p); e.step(); }
    return e.result();
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.M = M;
})(this);
