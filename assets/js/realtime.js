/* TS-GC-EWD on a live stream, in the browser.
 *
 * A direct translation of python/tsgcewd/live.py; see docs/WEBSITE.md for the comparison of the two.
 * Every filter uses past samples only. It needs algorithm.js.
 *
 *   calibrate({ data, fs, cues, labels })  data: channels > samples. Returns a plain object, so it can run in a worker.
 *   stream(model, first)                   push(chunk) returns [{ t, score, power }], one entry every 0.1 s
 */
(function build(root) {
  "use strict";
  const G = root.TSGCEWD, EPS = Math.pow(2, -52), START = 0.5, LONG = 3, STEP = 0.1, LOW = 4, HIGH = 40;

  /* causal Butterworth band-pass, order 4, as two sections b = [1, 0, -1] with one common gain */
  function bandpass(fs) {
    const w1 = 4 * Math.tan(Math.PI * LOW / fs), w2 = 4 * Math.tan(Math.PI * HIGH / fs), bw = w2 - w1, r = Math.SQRT1_2 * bw / 2, poles = [];
    const re = r * r - r * r - w1 * w2, im = -2 * r * r, m = Math.hypot(re, im), a = Math.sqrt((m + re) / 2), b = (im < 0 ? -1 : 1) * Math.sqrt((m - re) / 2);   /* square root of (p bw / 2)^2 - w0^2 */
    poles.push([-r + a, r + b], [-r - a, r - b]); let gain = bw * bw * 16;
    const sec = poles.map(p => { const d = (4 - p[0]) * (4 - p[0]) + p[1] * p[1], x = ((4 + p[0]) * (4 - p[0]) - p[1] * p[1]) / d, y = 8 * p[1] / d; gain /= d; return [-2 * x, x * x + y * y]; });
    return { sec, gain };
  }
  function iir(f, x, z) {   /* z: two values for each section, changed in place */
    const y = new Float64Array(x.length);
    for (let i = 0; i < x.length; i++) { let v = x[i] * f.gain; for (let s = 0; s < 2; s++) { const o = v + z[2 * s]; z[2 * s] = z[2 * s + 1] - f.sec[s][0] * o; z[2 * s + 1] = -v - f.sec[s][1] * o; v = o; } y[i] = v; }
    return y;
  }
  /* one linear-phase FIR filter for each signal mode, with the gains of the published filter bank */
  function modeFilters(bounds, fs, seconds) {
    const half = Math.floor(Math.round(seconds * fs) / 2), n = 2 * half + 1, N = 8 * n, f = Array.from({ length: N }, (_, i) => Math.min(i * fs / N, fs - i * fs / N)), H = G.filterBank(f, bounds, fs).slice(0, -1);
    const cos = Float64Array.from({ length: N }, (_, i) => Math.cos(2 * Math.PI * i / N));
    return H.map(h => Float64Array.from({ length: n }, (_, i) => { const d = Math.abs(i - half); let s = 0; for (let k = 0; k < N; k++) s += h[k] * cos[(k * d) % N]; return s / N * (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (n - 1))); }));
  }
  const fir = (h, x, at) => { let s = 0; for (let k = 0; k < h.length; k++) if (at - k >= 0) s += h[k] * x[at - k]; return s; };

  function calibrate(p) {
    const fs = p.fs, n = Math.round(LONG * fs), a = Math.round(START * fs), f = bandpass(fs), z = p.data.map(d => iir(f, Float64Array.from(d, v => v - d[0]), new Float64Array(4)));
    const E = p.cues.map(c => z.map(x => { const v = Array.from(x.subarray(c + a, c + a + n)), m = v.reduce((s, q) => s + q, 0) / n; return v.map(q => q - m); }));
    const fit = G.fit(E, fs, 10), h = modeFilters(fit.boundaries, fs, p.filterSeconds || 1), d = (h[0].length - 1) / 2;
    const M = h.map(g => p.cues.map(c => z.map(x => Array.from({ length: n }, (_, i) => fir(g, x, c + a + d + i))))), clf = G.train(M, p.labels);
    let on = 0, seed = 11; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, sets = [];
    for (let r = 0; r < 10; r++) { const o = E.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } const m = G.fit(o.slice(0, Math.round(0.8 * E.length)).map(i => E[i]), fs, 10); on += m.fallback; sets.push(m.centres); }
    return { fs, delay: d, h, f, clf, centres: fit.centres, bounds: fit.boundaries, fallback: fit.fallback, on, sets, freq: fit.evidence.f, evidence: fit.evidence.consensus, trials: p.cues.length };
  }

  function stream(m, first) {
    const C = first.length, x0 = Array.from(first), L = m.h[0].length - 1, n = Math.round(LONG * m.fs), step = Math.round(STEP * m.fs), z = x0.map(() => new Float64Array(4)), tail = x0.map(() => new Float64Array(L + step)), buf = m.h.map(() => x0.map(() => new Float64Array(n)));
    let t = 0;
    function part(chunk, i, k) {
      for (let c = 0; c < C; c++) {
        const w = tail[c]; w.copyWithin(0, k); w.set(iir(m.f, chunk[c].subarray(i, i + k).map(v => v - x0[c]), z[c]), L + step - k);
        m.h.forEach((h, j) => { const b = buf[j][c]; b.copyWithin(0, k); for (let q = 0; q < k; q++) { const at = L + step - k + q; let s = 0; for (let u = 0; u <= L; u++) s += h[u] * w[at - u]; b[n - k + q] = s; } });
      }
    }
    function score() {   /* log-variance of the spatially filtered modes, then the linear decoder */
      let s = m.clf.w[m.clf.w.length - 1], at = 0;
      m.clf.W.forEach((W, j) => {
        const v = W.map(w => { let a = 0, b = 0; for (let i = 0; i < n; i++) { let q = 0; for (let c = 0; c < C; c++) q += w[c] * buf[j][c][i]; a += q; b += q * q; } return (b - a * a / n) / (n - 1); }), S = v.reduce((x, y) => x + y, 0) + EPS;
        v.forEach(q => { s += m.clf.w[at] * (Math.log(q / S + EPS) - m.clf.mu[at]) / m.clf.sd[at]; at++; });
      });
      return s;
    }
    return {
      get t() { return t; },
      push(chunk) {   /* chunk: channels > Float64Array */
        const out = []; let i = 0;
        while (i < chunk[0].length) { const k = Math.min(step - t % step, chunk[0].length - i); part(chunk, i, k); t += k; i += k; if (t % step === 0) out.push({ t, score: score() }); }
        return out;
      }
    };
  }
  root.TSGLive = { calibrate, stream, bandpass, iir, modeFilters, START, LONG, STEP };
  root.TSGLive.source = "(" + build + ")(self)";
})(typeof window !== "undefined" ? window : globalThis);
