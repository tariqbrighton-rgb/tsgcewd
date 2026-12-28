/* TS-GC-EWD in the browser.
 *
 * A direct translation of python/tsgcewd (learner.py and model.py). It learns the partition, applies the
 * filter bank, trains the CSP decoder and measures mode reliance. Checked against the Python version;
 * see docs/WEBSITE.md. No library is needed. X is an array: trials > channels > samples.
 */
(function build(root) {
  "use strict";
  const EPS = Math.pow(2, -52), RESIDUAL_HZ = 40, TAU = 1.5;
  const max = a => a.reduce((m, v) => (v > m ? v : m), -Infinity), min = a => a.reduce((m, v) => (v < m ? v : m), Infinity);
  const sum = a => a.reduce((x, y) => x + y, 0), mean = a => sum(a) / a.length;
  const n01 = x => { const lo = min(x), d = max(x) - lo; return d > EPS ? x.map(v => (v - lo) / d) : x.map(() => 0); };
  const rel = x => { const m = max(x); return m > EPS ? x.map(v => v / m) : x.map(() => 0); };   /* version 1.1: relative to the best candidate */
  const rnd = x => Math.floor(x + 0.5);
  function sm(x, w) {
    w = Math.max(1, Math.round(w)); const n = x.length;
    if (w <= 1 || n <= 2) return x.slice();
    if (w % 2 === 0) w++;
    w = Math.min(w, n); if (w % 2 === 0) w--;
    const h = Math.floor(w / 2), c = [0]; for (let i = 0; i < n; i++) c.push(c[i] + x[i]);
    return x.map((_, i) => { const a = Math.max(0, i - h), b = Math.min(n, i + h + 1); return (c[b] - c[a]) / (b - a); });
  }
  const consensus = (P, K, S) => n01(sm(P.map((p, i) => Math.pow(p, 0.65) * Math.pow(0.05 + K[i], 2.5) * Math.pow(0.05 + S[i], 1.5)), 3));

  /* ---------- Fourier transform for any length with small prime factors ---------- */
  const PLAN = {};
  function plan(n) {
    if (!PLAN[n]) {
      const c = new Float64Array(n), s = new Float64Array(n), fac = []; let m = n;
      for (let i = 0; i < n; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); }
      for (let p = 2; m > 1; p++) while (m % p === 0) { fac.push(p); m /= p; }
      PLAN[n] = { c, s, fac, tr: new Float64Array(64), ti: new Float64Array(64) };
    }
    return PLAN[n];
  }
  function step(P, N, xr, xi, xo, stride, yr, yi, yo, n, level) {
    if (n === 1) { yr[yo] = xr[xo]; yi[yo] = xi[xo]; return; }
    const p = P.fac[level], m = n / p, C = P.c, S = P.s, TR = P.tr, TI = P.ti, u = N / n;
    for (let q = 0; q < p; q++) step(P, N, xr, xi, xo + q * stride, stride * p, yr, yi, yo + q * m, m, level + 1);
    if (p === 2) {
      for (let k = 0; k < m; k++) { const a = yo + k, b = a + m, c = C[k * u], s = S[k * u], x = yr[b] * c - yi[b] * s, y = yr[b] * s + yi[b] * c; yr[b] = yr[a] - x; yi[b] = yi[a] - y; yr[a] += x; yi[a] += y; }
      return;
    }
    for (let k = 0; k < m; k++) {
      for (let q = 0; q < p; q++) { const a = yo + k + q * m, c = C[q * k * u], s = S[q * k * u]; TR[q] = yr[a] * c - yi[a] * s; TI[q] = yr[a] * s + yi[a] * c; }
      for (let l = 0; l < p; l++) { let x = 0, y = 0; for (let q = 0; q < p; q++) { const w = ((q * l) % p) * (N / p), c = C[w], s = S[w]; x += TR[q] * c - TI[q] * s; y += TR[q] * s + TI[q] * c; } yr[yo + k + l * m] = x; yi[yo + k + l * m] = y; }
    }
  }
  function fft(re, im) { const n = re.length, A = new Float64Array(n), B = new Float64Array(n); step(plan(n), n, re, im, 0, 1, A, B, 0, n, 0); return [A, B]; }
  /* ---------- eigenvalues of a symmetric matrix (Jacobi) ---------- */
  function jacobi(M, vectors) {
    const n = M.length, A = M.map(r => Array.from(r)), V = vectors ? A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0))) : null;
    for (let sweep = 0; sweep < 60; sweep++) {
      let off = 0, dia = 0; for (let i = 0; i < n; i++) { dia += A[i][i] * A[i][i]; for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j]; }
      if (off <= 1e-26 * (dia + 1e-300)) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (A[p][q] === 0) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - s * b; A[k][q] = s * a + c * b; }
        for (let k = 0; k < n; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - s * b; A[q][k] = s * a + c * b; }
        if (V) for (let k = 0; k < n; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
      }
    }
    return { values: A.map((r, i) => r[i]), vectors: V };
  }

  /* ---------- evidence: power, cross-spectral concentration, trial stability ---------- */
  function evidence(X, fs) {
    const R = X.length, C = X[0].length, N = X[0][0].length, nfft = Math.max(512, Math.pow(2, Math.ceil(Math.log2(N)))), idx = [], f = [];
    for (let i = 0; i <= nfft / 2; i++) { const v = i * fs / nfft; if (v >= 4 && v <= 40) { idx.push(i); f.push(v); } }
    const J = idx.length, power = new Array(J).fill(0), trial = [], re = [], im = [];
    for (let r = 0; r < R; r++) {
      const tr = new Array(J).fill(0), a = [], b = [];
      for (let c = 0; c < C; c += 2) {   /* two real channels in one complex transform */
        const x = new Float64Array(nfft), z = new Float64Array(nfft); x.set(X[r][c]); if (c + 1 < C) z.set(X[r][c + 1]);
        const [g, h] = fft(x, z);
        a.push(idx.map(i => (g[i] + g[nfft - i]) / 2)); b.push(idx.map(i => (h[i] - h[nfft - i]) / 2));
        if (c + 1 < C) { a.push(idx.map(i => (h[i] + h[nfft - i]) / 2)); b.push(idx.map(i => (g[nfft - i] - g[i]) / 2)); }
      }
      for (let c = 0; c < C; c++) {
        const u = a[c], v = b[c]; let s = 0; for (let j = 0; j < J; j++) s += u[j] * u[j] + v[j] * v[j];
        for (let j = 0; j < J; j++) { const p = (u[j] * u[j] + v[j] * v[j]) / (s + EPS); tr[j] += p / C; power[j] += p / (R * C + EPS); }
      }
      trial.push(tr); re.push(a); im.push(b);
    }
    const kappa = [], stab = [];
    for (let j = 0; j < J; j++) {
      const M = Array.from({ length: 2 * C }, () => new Array(2 * C).fill(0)); let tr = 0;
      for (let c = 0; c < C; c++) for (let d = 0; d < C; d++) {
        let x = 0, y = 0;
        for (let r = 0; r < R; r++) { const a = re[r][c][j], b = im[r][c][j], g = re[r][d][j], h = im[r][d][j]; x += a * g + b * h; y += a * h - b * g; }
        x /= R; y /= R; M[c][d] = x; M[c + C][d + C] = x; M[c][d + C] = -y; M[c + C][d] = y; if (c === d) tr += x;
      }
      kappa.push(tr > EPS ? max(jacobi(M).values) / (tr + EPS) : 0);
      const m = mean(trial.map(t => t[j])), sd = Math.sqrt(sum(trial.map(t => (t[j] - m) * (t[j] - m))) / (R - 1)); stab.push(1 / (1 + sd / (m + EPS)));
    }
    const p = n01(sm(power, 3)), k = n01(sm(kappa, 3)), s = n01(sm(stab, 3));
    return { f, power: p, concentration: k, stability: s, consensus: consensus(p, k, s) };
  }

  /* ---------- from evidence to modes ---------- */
  function cluster(f, score, K) {
    const s = n01(score); let w = s.map(v => (v < 0.05 ? 0 : v * v)), W = sum(w);
    const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
    if (W <= EPS) return lin(min(f) + 1, max(f) - 1, K);
    w = w.map(v => v / W); const cw = []; w.reduce((a, v, i) => (cw[i] = a + v), 0);
    let c = lin(0.15, 0.85, K).map(p => { const i = cw.findIndex(v => v >= p); return i >= 0 ? f[i] : f[f.length - 1]; });
    const label = cc => f.map(v => { let b = 0; cc.forEach((x, k) => { if (Math.abs(v - x) < Math.abs(v - cc[b])) b = k; }); return b; });
    for (let it = 0; it < 60; it++) {
      const L = label(c), m = c.map((x, k) => { let a = 0, b = 0; L.forEach((l, i) => { if (l === k) { a += w[i]; b += f[i] * w[i]; } }); return a > EPS ? b / a : x; }).sort((a, b) => a - b);
      if (max(m.map((v, i) => Math.abs(v - c[i]))) < 1e-4) break; c = m;
    }
    const L = label(c); return c.map((x, k) => { let b = -1; L.forEach((l, i) => { if (l === k && (b < 0 || s[i] > s[b])) b = i; }); return b < 0 ? x : f[b]; }).sort((a, b) => a - b);
  }
  const isPeak = y => y.map((v, i) => i > 0 && i < y.length - 1 && v > y[i - 1] && v >= y[i + 1]);
  function discover(f, q, p, c, s, minK, maxK, scaling) {   /* scaling 'minmax': version 1.0, as in the paper. The weakest candidate is then always removed. */
    const scale = scaling === "minmax" ? n01 : rel;
    q = n01(q); p = n01(p); c = n01(c); s = n01(s); const n = f.length, df = (f[n - 1] - f[0]) / (n - 1);
    const rs = n01(n01(q.map((v, i) => 0.5 * v + 0.18 * p[i] + 0.18 * c[i] + 0.14 * s[i])).map((v, i) => v * (0.35 + 0.35 * c[i] + 0.30 * s[i])));
    const W = [1, 2, 3, 4, 5, 6].map(k => Math.max(3, rnd(3 * k))).map(v => (v % 2 === 0 ? v + 1 : v)), CV = W.map(w => n01(sm(rs, w))), PK = CV.map(isPeak), fine = CV[0], r = rnd(1.5 / df);
    const prom = j => { let m = Infinity; for (let i = Math.max(0, j - r); i < Math.min(n, j + r + 1); i++) m = Math.min(m, fine[i]); return fine[j] - m; };
    const fl0 = Math.max(0.03, 0.05 * max(fine)); let loc = []; PK[0].forEach((v, i) => { if (v && fine[i] >= fl0 && prom(i) >= 0.010) loc.push(i); });
    const back = why => ({ centres: cluster(f, rs, minK), fallback: true, source: why, support: rs });
    if (!loc.length) return back("weighted-cluster-fallback");
    const pers = loc.map(j => { let h = 0; const v = CV.map((y, m) => { let b = -Infinity; for (let i = 0; i < n; i++) if (PK[m][i] && Math.abs(f[i] - f[j]) <= 2) b = Math.max(b, y[i]); if (b > -Infinity) { h++; return b; } return y[j]; }); return 0.6 * h / W.length + 0.4 * mean(v); });
    const pr = scale(loc.map(prom)); let Q = scale(loc.map((j, i) => fine[j] * (0.35 + 0.25 * c[j] + 0.25 * s[j] + 0.15 * p[j]) * (0.5 + 0.5 * pers[i]) * (0.5 + 0.5 * pr[i])));
    const fl = Math.max(0.05, 0.2 * max(Q)); let keep = loc.map((_, i) => i).filter(i => pers[i] >= 0.2 && Q[i] >= fl);
    if (keep.length < minK) keep = loc.map((_, i) => i).filter(i => Q[i] >= fl);
    if (keep.length < minK) return back("coverage-repair");
    const sel = [], sq = [];
    for (const i of keep.slice().sort((a, b) => Q[b] - Q[a])) { const x = f[loc[i]]; if (sel.every(z => Math.abs(x - z) >= 1.5)) { sel.push(x); sq.push(Q[i]); } if (sel.length >= maxK) break; }
    if (sel.length < minK) return back("cluster-repair");
    const M = Math.min(sel.length, maxK), T = sum(sq.slice(0, M)) + EPS; let acc = 0, Kc = M;
    for (let i = 0; i < M; i++) { acc += sq[i] / T; if (acc >= 0.98) { Kc = i + 1; break; } }
    Kc = Math.max(minK, Math.min(Kc, M)); let best = -9e9, bK = Kc;
    for (let K = minK; K <= M; K++) {
      const g = sel.slice(0, K).sort((a, b) => a - b); let pen = 0; for (let i = 1; i < K; i++) pen += Math.max(0, 1.5 - (g[i] - g[i - 1]));
      const sc = sum(sq.slice(0, K)) / T - 0.04 * K - 0.08 * pen / 1.5 + (K === Kc ? 0.04 : 0); if (sc > best) { best = sc; bK = K; }
    }
    const o = sel.slice(0, bK).map((x, i) => [x, sq[i]]).sort((a, b) => a[0] - b[0]); let pk = o.map(v => v[0]), pq = o.map(v => v[1]);
    while (pk.length > minK) {
      let rem = -1; const K = pk.length;
      for (let i = 1; i < K - 1; i++) if (pq[i] < 0.18 * Math.max(pq[i - 1], pq[i + 1])) { rem = i; break; }
      if (rem < 0) { let i = 0; for (let j = 1; j < K - 1; j++) if (pk[j + 1] - pk[j] < pk[i + 1] - pk[i]) i = j; if (pk[i + 1] - pk[i] < 1.5) rem = pq[i] <= pq[i + 1] ? i : i + 1; }
      if (rem < 0) for (let i = 0; i < K - 1; i++) { let v = Infinity; f.forEach((x, j) => { if (x >= pk[i] && x <= pk[i + 1]) v = Math.min(v, rs[j]); }); if (v < Infinity && Math.min(pq[i], pq[i + 1]) - v < 0.04 * max(pq)) { rem = pq[i] <= pq[i + 1] ? i : i + 1; break; } }
      if (rem < 0) break; pk.splice(rem, 1); pq.splice(rem, 1);
    }
    return { centres: pk, fallback: false, source: "persistent", support: rs };
  }
  function valley(f, q, p, c, s, l, r) {
    const L = l + 0.75, R = r - 0.75, mid = (l + r) / 2, i = f.map((_, j) => j).filter(j => f[j] >= L && f[j] <= R);
    if (R <= L || !i.length) return mid;
    const g = v => n01(i.map(j => v[j])), a = g(q), b = g(p), d = g(c), e = g(s), V = n01(a.map((v, j) => 0.55 * v + 0.2 * b[j] + 0.15 * d[j] + 0.1 * e[j])), lo = min(V), cut = lo + 0.3 * (max(V) - lo + EPS);
    const x = [], y = []; V.forEach((v, j) => { if (v <= cut) { x.push(f[i[j]]); y.push(v); } });
    const h = 0.5 * Math.max(r - l, EPS), top = max(y), m = x.map((v, j) => (top - y[j] + EPS) * Math.exp(-1.2 * Math.pow((v - mid) / h, 2)) / (1 + 0.35 * Math.abs(v - mid) / h)), W = sum(m);
    const med = x.slice().sort((u, v) => u - v), B = W <= EPS ? (med.length % 2 ? med[(med.length - 1) / 2] : (med[med.length / 2 - 1] + med[med.length / 2]) / 2) : sum(x.map((v, j) => v * m[j])) / W;
    return Math.max(L, Math.min(R, B));
  }
  function fit(X, fs, maxModes, scaling) {
    if (X.some(tr => tr.some(x => x.some(v => !Number.isFinite(v))))) throw Error("The signals contain missing values.");
    if (!Number.isFinite(fs) || fs < 2 * RESIDUAL_HZ + 0.5) throw Error("The sampling rate must be at least 80.5 Hz, because the last signal mode ends at 40 Hz.");
    if (X.length < 2) throw Error("At least two trials are needed to measure the trial stability.");
    if (X.every(tr => tr.every(x => x.every(v => v === x[0])))) throw Error("The signals are constant, so there is no spectrum to learn from.");
    const e = evidence(X, fs), d = discover(e.f, e.consensus, e.power, e.concentration, e.stability, 2, maxModes || 10, scaling), b = [0];
    for (let i = 0; i < d.centres.length - 1; i++) b.push(valley(e.f, e.consensus, e.power, e.concentration, e.stability, d.centres[i], d.centres[i + 1]));
    b.push(RESIDUAL_HZ, fs / 2); for (let i = 1; i < b.length; i++) if (b[i] <= b[i - 1] + 0.25) b[i] = b[i - 1] + 0.25;
    return { fs, centres: d.centres, boundaries: b, fallback: d.fallback, source: d.source, evidence: e, support: d.support };
  }

  /* ---------- the frozen filter bank ---------- */
  function filterBank(freq, b, fs) {
    const rise = (v, c) => (v >= c + TAU ? 1 : v <= c - TAU ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * (v - c + TAU) / (2 * TAU))), K = b.length - 1;
    const U = Array.from({ length: K }, (_, k) => freq.map(v => (k === 0 ? 1 : rise(v, b[k])) * (k === K - 1 ? 1 : 1 - rise(v, b[k + 1]))));
    return U.map(u => u.map((v, i) => (freq[i] < 0 || freq[i] > fs / 2 ? 0 : v / Math.sqrt(sum(U.map(w => w[i] * w[i])) + EPS))));
  }
  function decompose(X, fs, b) {   /* signal modes only: modes > trials > channels > samples */
    const N = X[0][0].length, freq = Array.from({ length: N }, (_, i) => Math.min(i * fs / N, fs - i * fs / N)), H = filterBank(freq, b, fs).slice(0, -1), out = H.map(() => []);
    for (const tr of X) {
      const m = H.map(() => []);
      for (let c = 0; c < tr.length; c += 2) {   /* the filters are real, so two channels can share one transform */
        const two = c + 1 < tr.length, F = fft(tr[c], two ? tr[c + 1] : new Float64Array(N));
        H.forEach((h, k) => { const a = new Float64Array(N), b = new Float64Array(N); for (let i = 0; i < N; i++) { a[i] = F[1][i] * h[i] / N; b[i] = F[0][i] * h[i] / N; } const g = fft(a, b); m[k].push(g[1]); if (two) m[k].push(g[0]); });
      }
      m.forEach((v, k) => out[k].push(v));
    }
    return out;
  }

  /* ---------- decoder: CSP in each mode, log-variance, ridge logistic regression ---------- */
  function cov(X) {
    const C = X[0].length, S = Array.from({ length: C }, () => new Array(C).fill(0));
    for (const tr of X) { const M = tr.map(() => new Array(C)); for (let i = 0; i < C; i++) for (let j = 0; j <= i; j++) { const a = tr[i], b = tr[j]; let s = 0; for (let k = 0; k < a.length; k++) s += a[k] * b[k]; M[i][j] = M[j][i] = s; } const t = sum(M.map((r, i) => r[i])) + EPS; for (let i = 0; i < C; i++) for (let j = 0; j < C; j++) S[i][j] += M[i][j] / t / X.length; }
    return S;
  }
  function csp(X, y, pairs, reg) {
    const cls = Array.from(new Set(y)).sort((a, b) => a - b), n = X[0].length, I = reg / n;
    const [A, D] = cls.map(k => cov(X.filter((_, i) => y[i] === k)).map((r, i) => r.map((v, j) => (1 - reg) * v + (i === j ? I : 0)))), B = A.map((r, i) => r.map((v, j) => v + D[i][j] + (i === j ? I : 0)));
    const L = B.map(() => new Array(n).fill(0)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = B[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j]; }
    const solve = M => { const Z = M.map(r => r.slice()); for (let c = 0; c < M[0].length; c++) for (let i = 0; i < n; i++) { let s = M[i][c]; for (let k = 0; k < i; k++) s -= L[i][k] * Z[k][c]; Z[i][c] = s / L[i][i]; } return Z; }, tp = M => M[0].map((_, j) => M.map(r => r[j]));
    const E = jacobi(solve(tp(solve(A))), true), o = E.values.map((v, i) => i).sort((a, b) => E.values[b] - E.values[a]), m = Math.min(pairs, Math.floor(n / 2));
    return o.slice(0, m).concat(o.slice(-m)).map(k => { const v = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = E.vectors[i][k]; for (let j = i + 1; j < n; j++) s -= L[j][i] * v[j]; v[i] = s / L[i][i]; } return v; });
  }
  function logvar(tr, W) {
    const N = tr[0].length, v = W.map(w => { let a = 0, b = 0; for (let i = 0; i < N; i++) { let z = 0; for (let c = 0; c < w.length; c++) z += w[c] * tr[c][i]; a += z; b += z * z; } return (b - a * a / N) / (N - 1); }), S = sum(v) + EPS;
    return v.map(x => Math.log(x / S + EPS));
  }
  function solveLinear(A, b) { const n = b.length, M = A.map((r, i) => r.concat(b[i])); for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = i + 1; j < n; j++) { const t = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= t * M[i][k]; } } const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k]; x[i] = s / M[i][i]; } return x; }
  function logistic(F, t, ridge) {   /* same objective as scikit-learn: C * loss + |w|^2 / 2, free intercept */
    const n = F.length, d = F[0].length + 1, C = 1 / (ridge * n); let w = new Array(d).fill(0); const Z = F.map(r => r.concat(1));
    for (let it = 0; it < 100; it++) {
      const g = w.map((v, i) => (i < d - 1 ? v : 0)), H = w.map((_, i) => w.map((__, j) => (i === j ? (i < d - 1 ? 1 : 1e-12) : 0)));
      Z.forEach((z, r) => { const p = 1 / (1 + Math.exp(-sum(z.map((v, i) => v * w[i])))), h = C * Math.max(p * (1 - p), 1e-12); for (let i = 0; i < d; i++) { g[i] += C * (p - t[r]) * z[i]; for (let j = 0; j < d; j++) H[i][j] += h * z[i] * z[j]; } });
      const st = solveLinear(H, g), big = max(st.map(Math.abs)), a = big > 5 ? 5 / big : 1; w = w.map((v, i) => v - a * st[i]); if (big < 1e-9) break;
    }
    return w;
  }
  /* the features with the largest class difference (Welch t), at most 50 and at most half the number of trials, as in MATLAB */
  function chosen(F, y, cls) {
    const g = cls.map(k => F.filter((_, i) => y[i] === k)), t = F[0].map((_, j) => { const q = g.map(G => { const m = mean(G.map(r => r[j])); return [m, sum(G.map(r => (r[j] - m) * (r[j] - m))) / (G.length - 1) / G.length]; }); return Math.abs(q[0][0] - q[1][0]) / Math.sqrt(q[0][1] + q[1][1] + EPS); });
    return t.map((_, j) => j).sort((a, b) => t[b] - t[a]).slice(0, Math.min(50, t.length, Math.max(1, Math.floor(F.length / 2)))).sort((a, b) => a - b);
  }
  function train(modes, y) {
    const cls = Array.from(new Set(y)).sort((a, b) => a - b); if (cls.length !== 2) throw Error("Exactly two classes are needed."); const W = modes.map(M => csp(M, y, 2, 1e-3)), raw = features(modes, W), d = raw[0].length;
    /* as in MATLAB, features that are constant or not finite in the training trials are left out */
    const m0 = Array.from({ length: d }, (_, j) => mean(raw.map(r => r[j]))), s0 = m0.map((m, j) => Math.sqrt(sum(raw.map(r => (r[j] - m) * (r[j] - m))) / (raw.length - 1))), use = s0.map((s, j) => j).filter(j => s0[j] > 1e-10 && raw.every(r => Number.isFinite(r[j])));
    if (!use.length) throw Error("No feature varies between the training trials.");
    const mu = m0.map((m, j) => (use.includes(j) ? m : 0)), sd = s0.map((s, j) => (use.includes(j) ? s : 1));
    const F = raw.map(r => r.map((v, j) => (v - mu[j]) / sd[j])); const keep = chosen(F.map(r => use.map(j => r[j])), y, cls).map(i => use[i]), v = logistic(F.map(r => keep.map(j => r[j])), y.map(q => (q === cls[1] ? 1 : 0)), 1e-3), w = new Array(d + 1).fill(0); keep.forEach((j, i) => { w[j] = v[i]; }); w[d] = v[keep.length];
    return { cls, W, mu, sd, keep, w };
  }
  const features = (modes, W) => modes[0].map((_, r) => [].concat(...modes.map((M, k) => logvar(M[r], W[k]))));
  const standard = (m, modes) => features(modes, m.W).map(r => r.map((v, j) => (Number.isFinite(v) ? (v - m.mu[j]) / m.sd[j] : 0)));
  const scores = (m, F) => F.map(r => sum(r.map((v, j) => v * m.w[j])) + m.w[r.length]);
  const predict = (m, F) => scores(m, F).map(s => (s > 0 ? m.cls[1] : m.cls[0]));
  function balancedAccuracy(y, h) { const cls = Array.from(new Set(y)); return mean(cls.map(k => { const i = y.map((_, j) => j).filter(j => y[j] === k); return i.filter(j => h[j] === k).length / i.length; })); }
  function reliance(m, F, y, repeats, rand) {
    const base = balancedAccuracy(y, predict(m, F)), out = []; let a = 0;
    for (const W of m.W) { let d = 0; for (let t = 0; t < repeats; t++) { const o = F.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } d += base - balancedAccuracy(y, predict(m, F.map((r, i) => r.map((v, j) => (j >= a && j < a + W.length ? F[o[i]][j] : v))))); } a += W.length; out.push(100 * d / repeats); }
    return out;
  }
  root.TSGCEWD = { fit, evidence, decompose, filterBank, train, standard, scores, predict, balancedAccuracy, reliance, fft };
  root.TSGCEWD.source = "(" + build + ")(self)";   /* lets the page run the same code in a background worker */
})(typeof window !== "undefined" ? window : globalThis);