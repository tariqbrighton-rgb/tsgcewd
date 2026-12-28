/* Charts and diagrams of the study. Each one is drawn into an element with data-chart="name", if it is on the page.
 *   data.js      curves and results of the 94 participants, simulated benchmark, reprocessed recordings
 *   front.js     the spectra of the front page only, copied from data.js
 *   evidence.js  summaries for the comparison charts (built from the same result files)
 *   flagship.js  one public recording processed by the live decoder of this site
 */
(function () {
  "use strict";
  const { $, $$, C, KIND, n1, minus, signed, median, average, scale, range, line, text, dot, rect, tip, curve, area, block, wrap, arrow, chart, paint, hzAxis, evidencePlot } = window.TSG, D = window.TSG_DATA, E = window.TSG_EV, F = window.TSG_DEMO;
  const view = {}, own = n => /^TS-GC-EWD/.test(n);
  const marker = { China: (x, y, m) => dot(x, y, 5, C.ink, m), Austria: (x, y, m) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="4.5" style="fill:none;stroke:var(--cyan);stroke-width:2" ${m}/>`, Germany: (x, y, m) => `<rect x="${n1(x - 4.5)}" y="${n1(y - 4.5)}" width="9" height="9" style="fill:none;stroke:var(--violet);stroke-width:2" ${m}/>`, Netherlands: (x, y, m) => `<path d="M${n1(x)} ${n1(y - 5)}l5 9h-10z" style="fill:var(--grey);opacity:.8" ${m}/>` };
  const cross = (x, y, col, m) => `<path d="M${n1(x - 4)} ${n1(y - 4)}l8 8m0 -8l-8 8" style="stroke:${col};stroke-width:2.6" ${m || ""}/>`;
  const g = (x, y, s, cls) => `<g transform="translate(${n1(x)} ${n1(y)})" class="${cls || ""}">${s}</g>`;

  /* ---------- the instrument on the front page ---------- */
  const STAGE = {
    eeg: ["Recorded EEG", "Seven electrodes over and near the motor areas. The person imagines closing the right fist. The shaded three seconds are used for the decision."],
    evidence: ["Spectral evidence", "Power, agreement across electrodes and stability across trials are combined into one curve. Two peaks persist, at 10.3 and 14.7 Hz."],
    bands: ["Shared bands", "One boundary, 13.05 Hz, divides the signal into two bands. The same filters are applied to every electrode, so the bands correspond across the head."],
    decision: ["Decision", "Fifteen attempts from a later run, which the decoder had not seen. Fourteen were decoded correctly."]
  };
  const short = { eeg: "Recorded EEG", evidence: "Evidence and boundary", bands: "The same bands in every electrode", decision: "Decoded attempts" };
  const panels = {
    eeg(w, h) {
      const L = 40, T = 26, rh = (h - T - 24) / 7, N = F.eeg[0].length, X = scale(0, 4, L, w), big = F.eeg.map(v => v.map(Math.abs).sort((a, b) => a - b)[Math.floor(N * .985)]), k = rh * .62 / Math.max(...big); let s = text(0, 14, short.eeg, "start", "t b") + rect(X(.5), T - 4, X(3.5) - X(.5), h - T - 18, C.faint);
      F.eeg.forEach((v, c) => { const y = T + rh * (c + .5); s += text(0, y + 5, F.names[c]) + `<path d="${v.map((q, i) => (i ? "L" : "M") + n1(X(i * F.step / F.fs)) + " " + n1(y - Math.max(-rh * .8, Math.min(rh * .8, q * k)))).join("")}" style="fill:none;stroke:${C.ink};stroke-width:1.2;opacity:.92"/>`; });
      return s + text(X(0), h - 2, "0 s", "start") + text(X(.5) + 4, h - 2, "3 s used", "start") + text(w, h - 2, "4 s", "end");
    },
    evidence(w, h) {
      const p = evidencePlot({ f: F.f, q: F.consensus, parts: F, bounds: F.bounds.slice(1, -2), centres: F.centres, h: h - 4, top: 62, digits: 2 })(w); return text(0, 14, short.evidence, "start", "t b") + g(0, 4, p.svg);
    },
    bands(w, h) {
      const L = 40, T = 24, rows = [["C3", 0, 0], ["C4", 0, 1], ["C3", 1, 0], ["C4", 1, 1]], rh = (h - T - 42) / 4, N = F.modes[0][0].length, X = scale(0, N - 1, L, w), big = Math.max(...F.modes.map(m => Math.max(...m.map(v => Math.max(...v.map(Math.abs)))))), b = F.bounds[1].toFixed(1), name = [`4 to ${b} Hz`, `${b} to 40 Hz`]; let s = text(0, 14, w < 330 ? "Shared bands" : short.bands, "start", "t b");
      rows.forEach((r, i) => { const y = T + rh * (i + .5) + (i > 1 ? 40 : 20), v = F.modes[r[1]][r[2]]; if (r[2] === 0) s += text(0, y - rh / 2 - 3, name[r[1]], "start", "", `style="fill:${r[1] ? C.cyan : C.blue}"`); s += text(0, y + 5, r[0]) + `<path d="${v.map((q, j) => (j ? "L" : "M") + n1(X(j)) + " " + n1(y - q / big * rh * .55)).join("")}" style="fill:none;stroke:${r[1] ? C.cyan : C.blue};stroke-width:1.4"/>`; });
      return s;
    },
    decision(w, h) {
      const n = F.scores.length, m = Math.max(...F.scores.map(Math.abs)), X = scale(0, n - 1, 14, w - 14), y0 = (h + 12) / 2, Y = scale(-m, m, h - 34, 40), ok = F.said.filter((v, i) => v === F.truth[i]).length; let s = text(0, 14, short.decision, "start", "t b") + text(w, 14, `${ok} of ${n} correct`, "end", "t b") + line(0, Y(0), w, Y(0), C.ink3, 1) + text(0, 34, "right fist") + text(0, h - 6, "left fist");
      F.scores.forEach((v, i) => { const good = F.said[i] === F.truth[i], t = tip(`Attempt ${i + 1}: asked for the ${F.classes[F.truth[i] - 1]}, decoded as the ${F.classes[F.said[i] - 1]}`); s += line(X(i), Y(0), X(i), Y(v), good ? C.blue : C.grey, 3) + (good ? dot(X(i), Y(v), 5.5, C.blue, t) : `<circle cx="${n1(X(i))}" cy="${n1(Y(v))}" r="5.5" style="fill:var(--panel);stroke:${C.ink2};stroke-width:2.4" ${t}/>`); });
      return s + text(w, h - 6, "ring: wrong", "end");
    }
  };

  /* small pictures of the four steps, for the one-row diagram of the front page */
  const mini = {
    eeg(w, h) { const N = F.eeg[0].length, X = scale(0, N - 1, 0, w), rows = [0, 2, 4, 6], rh = h / 4, big = Math.max(...rows.map(c => F.eeg[c].map(Math.abs).sort((a, b) => a - b)[Math.floor(N * .985)])); return rows.map((c, i) => `<path d="${F.eeg[c].map((q, j) => (j ? "L" : "M") + n1(X(j)) + " " + n1(rh * (i + .5) - Math.max(-rh * .7, Math.min(rh * .7, q / big * rh * .6)))).join("")}" style="fill:none;stroke:${C.ink};stroke-width:1.1"/>`).join(""); },
    evidence(w, h) { const X = scale(4, 40, 0, w), Y = scale(0, 1, h - 2, 12), b = F.bounds[1]; return area(F.f, F.consensus, X, Y, h - 2, C.blue, .16) + curve(F.f, F.consensus, X, Y, C.ink, 2.2) + line(0, h - 2, w, h - 2, C.ink3, 1) + line(X(b), 0, X(b), h - 2, C.blue, 3) + F.centres.map(c => { let j = 0; F.f.forEach((v, i) => { if (Math.abs(v - c) < Math.abs(F.f[j] - c)) j = i; }); return dot(X(c), Y(F.consensus[j]), 5, C.blue); }).join(""); },
    bands(w, h) { const N = F.modes[0][0].length, X = scale(0, N - 1, 0, w), big = Math.max(...F.modes.map(m => Math.max(...m[0].map(Math.abs)))); return F.modes.slice(0, 2).map((m, i) => `<path d="${m[0].map((q, j) => (j ? "L" : "M") + n1(X(j)) + " " + n1(h * (i ? .76 : .26) - q / big * h * .22)).join("")}" style="fill:none;stroke:${i ? C.cyan : C.blue};stroke-width:1.5"/>`).join(""); },
    decision(w, h) { const n = F.scores.length, m = Math.max(...F.scores.map(Math.abs)), X = scale(0, n - 1, 6, w - 6), Y = scale(-m, m, h - 8, 8); return line(0, Y(0), w, Y(0), C.ink3, 1) + F.scores.map((v, i) => { const good = F.said[i] === F.truth[i]; return line(X(i), Y(0), X(i), Y(v), good ? C.blue : C.grey, 2.6) + (good ? dot(X(i), Y(v), 4.6, C.blue) : `<circle cx="${n1(X(i))}" cy="${n1(Y(v))}" r="4.6" style="fill:var(--panel);stroke:${C.ink2};stroke-width:2.2"/>`); }).join(""); }
  };

  const draw = {
    /* the first picture of the site: medians of 28 people, moved from one processing order to the other */
    correction(w) {
      const Q = D.x19, nar = w < 520, H = nar ? 262 : Math.max(380, Math.min(480, w * .64)), L = nar ? 30 : 40, X = scale(5, 31, L, w - 6), Y = scale(-5, 20, H - 34, 26), s = view.fix || 0, mix = (a, b) => a.map((v, i) => v + (b[i] - v) * s), K = Object.keys(Q.before), md = view.med || (view.med = ["before", "after"].map(k => Q.hz.map((_, i) => median(K.map(p => Q[k][p][i]))))), at = Q.hz.indexOf(24); let o = "";
      [0, 5, 10, 15].forEach(q => { o += line(L, Y(q), w - 6, Y(q), q ? C.line : C.ink3, 1) + text(L - 7, Y(q) + 5, q, "end"); });
      o += text(0, 13, nar ? "dB" : "dB above background") + line(X(24), 22, X(24), H - 34, C.ink3, 1, 'stroke-dasharray="3 4"') + text(X(24), 14, "24 Hz", "middle", "t b");
      const two = (v, wd, a) => (s < 1 ? curve(Q.hz, v, X, Y, C.orange, wd, `opacity="${n1(a * (1 - s))}"`) : "") + (s > 0 ? curve(Q.hz, v, X, Y, C.blue, wd, `opacity="${n1(a * s)}"`) : "");
      if (!nar) K.forEach(p => { o += two(mix(Q.before[p], Q.after[p]), 1, .22); });
      if (s > 0) o += curve(Q.hz, md[0], X, Y, C.orange, 2, `opacity="${n1(.8 * s)}" stroke-dasharray="5 5"`);
      const v = mix(md[0], md[1]); o += two(v, 4, 1) + dot(X(24), Y(v[at]), 6, s < .5 ? C.orange : C.blue);
      o += text(X(24) - 13, Y(md[0][at]) + (nar ? 3 : 6), s < .5 ? "resampled first" : "before", "end", "t b") + (s >= .5 ? text(X(24) - 13, Y(3.6), "offset removed first", "end", "t b") : "");
      [5, 10, 15, 20, 25, 30].forEach(q => { o += text(X(q), H - 12, q + (q === 30 ? " Hz" : ""), q === 5 ? "start" : q === 30 ? "end" : "middle"); });
      return { h: H, svg: o, read: x => { const j = Math.round((x - L) / (w - 6 - L) * (Q.hz.length - 1)); return j < 0 || j >= Q.hz.length ? "" : `${Q.hz[j]} Hz: resampled first ${minus(md[0][j].toFixed(1))} dB, offset removed first ${minus(md[1][j].toFixed(1))} dB`; } };
    },
    /* one row: recording, evidence, bands, decision, and what is kept for inspection */
    method(w) {
      const R = [["eeg", "1. Recording", "EEG from several electrodes"], ["evidence", "2. Evidence", "Peaks and the boundary between them"], ["bands", "3. Shared bands", "Same filters for every electrode"], ["decision", "4. Decision", "Left or right fist, attempt by attempt"]], one = w >= 760, two = w >= 420, cols = one ? 4 : two ? 2 : 1, gap = one ? 44 : 30, W = (w - gap * (cols - 1)) / cols, ph = one ? 150 : two ? 120 : 92, h = ph + 78, vg = 34; let s = "";
      R.forEach((r, i) => { const x = (i % cols) * (W + gap), y = Math.floor(i / cols) * (h + vg); s += rect(x, y, W, ph, C.panel, `rx="3" stroke="${C.line}"`) + g(x + 12, y + 12, mini[r[0]](W - 24, ph - 24)) + text(x, y + ph + 26, r[1], "start", "t b", 'style="font-size:18px"') + block(x, y + ph + 48, r[2], Math.floor(W / 7.1), "start", "", 19); if (i % cols < cols - 1) s += arrow(x + W + 7, y + ph / 2, x + W + gap - 7, y + ph / 2, C.ink3, 2); });
      const y = Math.ceil(4 / cols) * (h + vg) - 12; if (one) { const a = W + gap, b = 2 * (W + gap) + W; s += `<path d="M${n1(a)} ${n1(y - 14)}v10H${n1(b)}v-10" style="fill:none;stroke:${C.cyan};stroke-width:2"/>` + text((a + b) / 2, y + 20, "Kept for inspection: the curve, the boundary, and whether the data or a default rule set it", "middle", "t"); return { h: y + 28, svg: s }; }
      return { h: y + 44, svg: s + line(0, y, w, y, C.cyan, 2) + block(0, y + 22, "Kept for inspection: the curve, the boundary, and whether the data or a default rule set it", Math.floor(w / 7.2), "start", "t", 19) };
    },
    /* two rows of 80 dots, one for each simulated run */
    dots80(w) {
      const R = [["TS-GC-EWD", 73, C.blue], ["MVMD search", 42, C.grey]], nc = w < 560 ? 20 : 40, st = w / nc, r = Math.min(8, st * .36), rows = 80 / nc, bh = 34 + rows * st + 22; let s = "";
      R.forEach((q, j) => { const y = j * bh; s += text(0, y + 17, q[0], "start", "t b", 'style="font-size:18px"') + text(w, y + 17, `${q[1]} of 80`, "end", "t b", 'style="font-size:18px"'); range(0, 79, 1).forEach(i => { const cx = (i % nc + .5) * st, cy = y + 34 + (Math.floor(i / nc) + .5) * st; s += i < q[1] ? dot(cx, cy, n1(r), q[2]) : `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r - 1)}" style="fill:none;stroke:${C.ink3};stroke-width:1.6"/>`; }); });
      return { h: 2 * bh - 16, svg: s };
    },
    /* the route that would follow: recording, checked decision, live use, therapy */
    path(w) {
      const R = [["Recording", "Public EEG recordings, analysed and replayed", "Done", 1], ["Checked decision", "The decoder says when its signal is good enough", "Proposed", 0], ["Live volunteers", "Healthy volunteers at two sites", "Proposed", 0], ["Hand therapy", "Only with approval and a clinical partner", "Later", 0]], nar = w < 700, gap = 34, W = nar ? w : (w - 3 * gap) / 4, h = nar ? 104 : 138; let s = "";
      R.forEach((q, i) => { const x = nar ? 0 : i * (W + gap), y = nar ? i * (h + 28) : 2, n = Math.floor((W - 28) / 7.4); s += rect(x + 1, y + 1, W - 2, h, q[3] ? C.raise : "transparent", `rx="3" stroke="${q[3] ? C.blue : C.ink3}" stroke-width="2"${q[3] ? "" : ' stroke-dasharray="6 5"'}`) + text(x + 15, y + 27, q[2], "start", "") + text(x + 15, y + 52, q[0], "start", "t b", 'style="font-size:18px"') + block(x + 15, y + 75, q[1], n, "start", "", 19); if (i < 3) s += nar ? arrow(24, y + h + 4, 24, y + h + 26, C.ink3, 2) : arrow(x + W + 5, y + h / 2, x + W + gap - 5, y + h / 2, C.ink3, 2); });
      return { h: nar ? 4 * h + 3 * 28 + 4 : h + 6, svg: s };
    },
    hero(w) {
      const v = view.hero, keys = Object.keys(panels); if (w < 560) return { h: 330, svg: panels[v || "eeg"](w, 326) };
      const gap = 32, W = (w - gap) / 2, H = [262, 236], at = { eeg: [0, 0, 0], evidence: [W + gap, 0, 0], bands: [0, H[0] + 24, 1], decision: [W + gap, H[0] + 24, 1] };
      return { h: H[0] + H[1] + 30, svg: keys.map(k => g(at[k][0], at[k][1] + 2, panels[k](W, H[at[k][2]]), "st" + (v && v !== k ? " dim" : ""))).join("") };
    },

    /* ---------- comparison charts ---------- */
    recovery(w) {
      const v = view.recovery || "trials", S = E.synth;
      if (v === "scenario") {
        const pick = [0, 1, 2, 5], rh = w < 520 ? 58 : 42, L = w < 520 ? 0 : 316, cw = (w - L) / 4, head = ["TS-GC-EWD", "MEWT", "MVMD search", "MEMD"], top = 50; let s = pick.map((m, c) => wrap(head[c], cw < 84 ? 8 : 14).map((q, i, a) => text(L + cw * (c + .5), 34 - (a.length - 1 - i) * 17, q, "middle", c ? "" : "t b")).join("")).join("");
        E.scenarios.forEach((n, i) => { const y = top + i * rh, by = w < 520 ? 24 : 4; s += line(0, y - 3, w, y - 3, C.line, 1) + text(0, y + (w < 520 ? 16 : rh / 2 + 5), n.replace("Coherent weak source plus strong incoherent nuisance", "Weak source, strong local nuisance"), "start", "t"); pick.forEach((m, c) => { const q = S[m].byscen[i]; s += rect(L + cw * c + 3, y + by, cw - 6, w < 520 ? 28 : rh - 10, c ? C.grey : C.blue, `rx="2" opacity="${.12 + .5 * q / 100}" ${tip(`${head[c]}: ${q}% of 30 test trials`)}`) + text(L + cw * (c + .5), y + by + (w < 520 ? 20 : rh / 2 + 1), Math.round(q) + "%", "middle", "t b", 'pointer-events="none"'); }); });
        return { h: top + E.scenarios.length * rh, svg: s };
      }
      const val = q => v === "runs" ? q.all3 : q.exact, hi = v === "runs" ? 80 : 100, R = S.slice().sort((a, b) => val(b) - val(a) || own(b.name) - own(a.name)), rh = 58, X = scale(0, hi, 0, w - 74);
      return { h: R.length * rh, svg: R.map((q, i) => { const y = i * rh; return text(0, y + 17, q.name + (/true|our/.test(q.name) ? " (count supplied)" : ""), "start", own(q.name) ? "t b" : "t") + rect(0, y + 25, X(hi), 16, C.faint) + rect(0, y + 25, X(val(q)), 16, own(q.name) ? C.blue : C.grey, /true|our/.test(q.name) ? 'opacity=".55"' : "") + text(X(hi) + 10, y + 39, v === "runs" ? `${q.all3}/80` : q.exact.toFixed(2).replace(/\.?0+$/, "") + "%", "start", "t b"); }).join("") };
    },
    speed(w) {
      const R = E.synth.slice().sort((a, b) => a.sec - b.sec), rh = 58, hi = 42, X = scale(0, hi, 0, w - 84);
      return { h: R.length * rh + 18, svg: R.map((q, i) => { const y = i * rh; return text(0, y + 17, q.name, "start", own(q.name) ? "t b" : "t") + rect(0, y + 25, X(hi), 16, C.faint) + rect(0, y + 25, Math.max(3, X(q.sec)), 16, own(q.name) ? C.blue : C.grey) + line(X(q.secmin), y + 33, X(q.secmax), y + 33, C.ink, 1.5, tip(`${q.name}: from ${q.secmin.toFixed(2)} to ${q.secmax.toFixed(2)} s per run`)) + text(X(hi) + 10, y + 39, q.sec < 1 ? q.sec.toFixed(3) + " s" : q.sec.toFixed(1) + " s", "start", "t b"); }).join("") + text(0, R.length * rh + 12, "mean seconds per run; thin line: fastest to slowest run") };
    },
    iferr(w) {
      const k = +(view.iferr || 4), H = Math.min(500, Math.max(330, w * .82)), L = 46, lg = v => Math.log10(v), X0 = scale(lg(.06), lg(30), L, w - 8), Y0 = scale(lg(.06), lg(30), H - 52, 28), X = v => X0(lg(v)), Y = v => Y0(lg(v)), name = ["", "", "", "MEWT", "MVMD search", "MVMD, our count", "MVMD, true count", "MEMD"][k]; let s = "", win = 0;
      s += `<path d="M${n1(X(.06))} ${n1(Y(.06))}L${n1(X(30))} ${n1(Y(30))}L${n1(X(30))} ${n1(Y(.06))}Z" style="fill:${C.blue};opacity:.09"/>`;
      [.1, 1, 10].forEach(v => { s += line(L, Y(v), w - 8, Y(v), C.line, 1) + line(X(v), 28, X(v), H - 52, C.line, 1) + text(L - 7, Y(v) + 5, v, "end") + text(X(v), H - 32, v, "middle"); });
      s += line(X(.06), Y(.06), X(30), Y(30), C.ink3, 1.5); E.pairs.forEach(p => { const a = p[2], b = p[k], hard = a > 5, t = tip(`${E.scenarios[p[0]]}, seed ${p[1]}: TS-GC-EWD ${a.toFixed(2)} Hz, ${name} ${b.toFixed(2)} Hz`); win += a < b; s += hard ? `<circle cx="${n1(X(b))}" cy="${n1(Y(a))}" r="6" style="fill:none;stroke:${C.ink};stroke-width:2" ${t}/>` : dot(X(b), Y(a), 4.5, a < b ? C.blue : C.grey, t); });
      const E5 = E.pairs.filter(p => p[2] > 5), ex = Math.max(...E5.map(p => X(p[k]))), ey = median(E5.map(p => Y(p[2]))); s += ex + 130 < w ? text(ex + 13, ey + 5, "five exceptions", "start", "t") : text(Math.min(...E5.map(p => X(p[k]))) - 13, ey + 5, "five exceptions", "end", "t");
      return { h: H, svg: s + text(0, 13, "TS-GC-EWD error (Hz)") + text(w - 8, H - 8, name + " error (Hz)", "end") + text(w - 16, H - 66, `TS-GC-EWD closer: ${win} of 80 runs`, "end", "t b") };
    },
    bench(w) {
      const v = view.bench || "diff", nar = w < 520, L = nar ? 0 : 236, rh = nar ? 58 : 42, nm = q => q.name.replace("TS-GC-EWD, automatic count", "TS-GC-EWD, automatic").replace("Filter-bank CSP, nine bands", "Filter-bank CSP");
      if (v === "diff") {
        const R = E.bench.filter(b => b.diff).sort((a, b) => b.diff[0] - a.diff[0]), top = 34, H = top + rh * R.length + 46, X = scale(-3, 8, L + 6, w - 64); let s = "";
        range(-2, 8, 2).forEach(q => { s += line(X(q), top - 6, X(q), H - 40, q ? C.line : C.ink3, q ? 1 : 1.5) + text(X(q), H - 22, signed(q, 0), "middle"); });
        s += text(X(0) - 10, 14, "other better", "end") + text(X(0) + 10, 14, "TS-GC-EWD better") + text(w, H - 3, "difference in balanced accuracy (points)", "end");
        R.forEach((b, i) => { const d = b.diff, sure = d[1] > 0 || d[2] < 0, y = top + rh * i + (nar ? 40 : rh / 2), col = sure ? (d[0] > 0 ? C.blue : C.ink) : C.grey, t = `${b.name}: ${signed(d[0], 2)} points, 95% interval ${minus(d[1].toFixed(2))} to ${minus(d[2].toFixed(2))}. Better in ${b.win}, equal in ${b.tie}, worse in ${b.loss} of 94 people.`; s += text(0, nar ? y - 20 : y + 5, nm(b), "start", "t") + line(X(d[1]), y, X(d[2]), y, col, 3) + dot(X(d[0]), y, 6.5, col) + text(w, y + 5, signed(d[0], 1), "end", "t b") + rect(0, y - rh / 2, w, rh, "transparent", tip(t)); });
        return { h: H, svg: s };
      }
      const val = b => v === "all" ? b.mean : b.cohort[v], R = E.bench.slice(), H = rh * R.length + 46, lo = 40, X = scale(lo, 100, L + 6, w - 64); let s = "";
      [40, 50, 60, 70, 80, 90, 100].forEach(q => { s += line(X(q), 0, X(q), H - 42, q === 50 ? C.ink3 : C.line, 1, q === 50 ? 'stroke-dasharray="4 4"' : "") + text(X(q), H - 24, q, "middle"); });
      R.forEach((b, i) => { const d = val(b), y = rh * i + (nar ? 40 : rh / 2), col = own(b.name) ? C.blue : C.grey; s += text(0, nar ? y - 20 : y + 5, nm(b), "start", own(b.name) ? "t b" : "t") + line(X(Math.max(lo, d[1])), y, X(Math.min(100, d[2])), y, col, 3) + dot(X(d[0]), y, 6.5, col, tip(`${b.name}: ${d[0].toFixed(1)}%, 95% interval ${d[1].toFixed(1)} to ${d[2].toFixed(1)}`)) + text(w, y + 5, d[0].toFixed(1) + "%", "end", "t b"); });
      return { h: H, svg: s + text(w, H - 4, "mean balanced accuracy (%), 50 is chance", "end") };
    },
    learning(w) {
      const lg = v => Math.log10(v), H = 214, L = 0, X0 = scale(-2, 2, L + 14, w - 22), X = v => X0(lg(v)), R = [["TS-GC-EWD", 1, C.blue], ["EEGNet", 2, C.grey], ["ShallowConvNet", 3, C.grey]]; let s = "";
      [.01, .1, 1, 10, 100].forEach(v => { s += line(X(v), 4, X(v), H - 44, C.line, 1) + text(X(v), H - 24, v, "middle"); });
      R.forEach((r, i) => { const y = 34 + i * 54, q = E.learning.map(p => p[r[1]]), a = Math.min(...q), b = Math.max(...q), left = i > 0; s += line(X(a), y, X(b), y, r[2], 3); E.learning.forEach(p => { s += dot(X(p[r[1]]), y, 6, r[2], tip(`${r[0]}: ${p[r[1]] < 1 ? p[r[1]].toFixed(3) : p[r[1]].toFixed(1)} s for ${p[0]} trials`)); }); s += left ? text(X(a) - 14, y - 3, r[0], "end", "t b") + text(X(a) - 14, y + 16, `${a.toFixed(0)} to ${b.toFixed(0)} s`, "end") : text(X(b) + 14, y - 3, r[0], "start", "t b") + text(X(b) + 14, y + 16, "0.019 to 0.138 s", "start"); });
      return { h: H, svg: s + text(w, H - 4, "seconds to train for one person (each step is ten times longer)", "end") };
    },
    ablation(w) {
      const R = [["All three kinds of evidence", 78], ["Without trial stability", 70], ["Without cross-channel concentration", 69]], rh = 62, X = scale(0, 80, 0, w - 84);
      return { h: R.length * rh, svg: R.map((q, i) => text(0, i * rh + 17, q[0], "start", i ? "t" : "t b") + rect(0, i * rh + 26, X(80), 18, C.faint) + rect(0, i * rh + 26, X(q[1]), 18, i ? C.grey : C.blue) + text(X(80) + 10, i * rh + 41, (q[1] / .8).toFixed(2) + "%", "start", "t b") + (w > 300 ? text(X(q[1]) - 8, i * rh + 41, `${q[1]} of 80`, "end", "", 'style="fill:var(--paper);font-weight:600"') : "")).join("") };
    },
    ablationreal(w) {
      const nar = w < 460, rh = nar ? 54 : 38, L = nar ? 0 : 188, top = 30, H = top + rh * E.ablation.length + 44, X = scale(-1.5, 1.5, L + 6, w - 58); let s = "";
      [-1, 0, 1].forEach(v => { s += line(X(v), top - 6, X(v), H - 40, v ? C.line : C.ink3, v ? 1 : 1.5) + text(X(v), H - 22, signed(v, 0), "middle"); });
      E.ablation.forEach((a, i) => { const y = top + rh * i + (nar ? 38 : rh / 2), d = a.diff; s += text(0, nar ? y - 18 : y + 5, a.name, "start", "t") + line(X(d[1]), y, X(d[2]), y, C.grey, 3) + dot(X(d[0]), y, 6, C.grey, tip(`${a.name}: ${signed(d[0], 2)} points, 95% interval ${minus(d[1].toFixed(2))} to ${minus(d[2].toFixed(2))}`)) + text(w, y + 5, signed(Math.abs(d[0]) < .005 ? 0 : d[0], 1), "end", "t b"); });
      return { h: H, svg: s + text(X(0) - 10, 14, "variant better", "end") + text(X(0) + 10, 14, "full method better") + text(w, H - 4, "difference on recorded EEG (points)", "end") };
    },

    /* ---------- recorded EEG ---------- */
    blind(w) {
      const H = 400, L = 46, X = scale(0, 1, L + 14, w - 14), Y = scale(40, 100, H - 48, 24); let s = "";
      range(40, 100, 10).forEach(v => { s += line(L, Y(v), w, Y(v), v === 50 ? C.ink3 : C.line, 1, v === 50 ? 'stroke-dasharray="4 4"' : "") + text(L - 8, Y(v) + 5, v, "end"); });
      s += text(w - 2, Y(50) + 17, "chance", "end"); [0, .25, .5, .75, 1].forEach(v => { s += text(X(v), H - 26, v * 100 + "%", v === 1 ? "end" : "middle"); });
      s += text(w, H - 4, "folds that used the default partition", "end") + text(0, 12, "balanced accuracy (%)");
      const seen = {}; D.participants.forEach(p => { const k = p.fb.toFixed(2) + "|" + Math.round(p.autok / 2), i = (seen[k] = (seen[k] || 0) + 1) - 1, off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 7; s += marker[p.ds](Math.max(L + 6, Math.min(w - 6, X(p.fb) + off)), Y(p.autok), tip(`${p.id}, ${p.ds}: default in ${Math.round(100 * p.fb)}% of folds, accuracy ${p.autok.toFixed(1)}%`)); });
      return { h: H, svg: s };
    },
    physio(w) {
      const P = D.physiology, H = Math.min(460, w * .8), L = 46, all = [].concat(...P.map(p => [p.raw, p.mode])), lo = Math.floor(Math.min(...all)), hi = Math.ceil(Math.max(...all)), X = scale(lo, hi, L, w - 10), Y = scale(lo, hi, H - 50, 24); let s = "";
      range(lo, hi, 1).forEach(v => { s += line(L, Y(v), w - 10, Y(v), C.line, 1) + text(L - 8, Y(v) + 5, minus(v), "end") + text(X(v), H - 30, minus(v), "middle"); });
      s += line(X(lo), Y(lo), X(hi), Y(hi), C.ink3, 1.5) + text(w - 10, H - 6, "original recording (dB)", "end") + text(0, 12, "inside the assigned band (dB)");
      P.slice().reverse().forEach(p => { const t = tip(`${p.id}, ${p.ds}: ${minus(p.raw.toFixed(2))} dB before, ${minus(p.mode.toFixed(2))} dB after`); s += p.ds === "Austria" ? dot(X(p.raw), Y(p.mode), 5.5, C.blue, t) : `<circle cx="${n1(X(p.raw))}" cy="${n1(Y(p.mode))}" r="4.5" style="fill:transparent;stroke:var(--grey);stroke-width:1.8" ${t}/>`; });
      return { h: H, svg: s };
    },
    reliance(w) {
      const sets = ["China", "Austria", "Germany", "Netherlands"], L = 122, rh = 74, top = 6, X = scale(-10, 45, L, w - 10), H = top + rh * 4 + 44; let s = "";
      range(0, 40, 10).forEach(v => { s += line(X(v), top, X(v), H - 42, v ? C.line : C.ink3, 1) + text(X(v), H - 24, v, "middle"); });
      sets.forEach((k, i) => { const R = E.reliance.filter(r => r[0] === k); s += text(0, top + rh * i + 30, k, "start", "t b") + text(0, top + rh * i + 50, `${R.length} people`); [2, 3].forEach((c, j) => { const y = top + rh * i + 22 + j * 28, col = j ? C.cyan : C.blue; R.forEach((r, n) => { s += dot(X(r[c]), y + ((n * 5) % 9 - 4) * 1.3, 3.6, col, `opacity=".6" ${tip(`${k} ${r[1]}: ${minus(r[c].toFixed(1))} points lost without the ${j ? "upper" : "lower"} band`)}`); }); const m = average(R.map(r => r[c])); s += line(X(m), y - 12, X(m), y + 12, C.ink, 3.5); }); });
      return { h: H, svg: s + text(w, H - 4, w < 330 ? "accuracy lost (points)" : "accuracy lost when one band is scrambled (points)", "end") };
    },
    general(w) {
      const v = view.general || "same", nar = w < 460, L = nar ? 0 : 196, rh = nar ? 48 : 32, nm = { Adaptive: "TS-GC-EWD", Fixed13: "Fixed 13 Hz split", Fixed18: "Fixed 18 Hz split", CSP_8_30: "CSP" };
      const G = v === "same" ? [[nar ? "Austria: tested on day two (9)" : "Austria: train on day one, test on day two (9 people)", E.session], [nar ? "Netherlands: tested on a new run (55)" : "Netherlands: test on a run that was left out (55 people)", E.run]].map(q => [q[0], Object.keys(q[1]).map(k => [k, q[1][k]])]) : [["CHINA_TO_IV2A", "China to Austria"], ["IV2A_TO_CHINA", "Austria to China"], ["CHINA_TO_NETHERLANDS", "China to Netherlands"], ["NETHERLANDS_TO_CHINA", "Netherlands to China"]].map(q => { const R = E.transfer.filter(t => t.direction === q[0]); return [`${q[1]} (${R[0].n} people)`, R.map(t => [t.method, t.ba])]; });
      let y = 6, s = ""; const X = scale(40, 95, L + 6, w - 60), H = G.reduce((a, q) => a + 34 + q[1].length * rh, 0) + 48;
      [40, 50, 60, 70, 80, 90].forEach(q => { s += line(X(q), 30, X(q), H - 44, q === 50 ? C.ink3 : C.line, 1, q === 50 ? 'stroke-dasharray="4 4"' : "") + text(X(q), H - 26, q, "middle"); });
      G.forEach(q => { s += rect(0, y, w, 24, C.panel) + block(0, y + 17, nar ? q[0].replace(/ \(.*/, "").replace(/: .*/, v === "same" ? "$&" : "") : q[0], nar ? 40 : 90, "start", "t b", 18); y += 34; q[1].forEach(m => { const c = y + (nar ? 32 : rh / 2 - 2), d = m[1], col = m[0] === "Adaptive" ? C.blue : C.grey; s += text(0, nar ? c - 16 : c + 5, nm[m[0]], "start", "t") + line(X(d[1]), c, X(Math.min(95, d[2])), c, col, 3) + dot(X(d[0]), c, 6, col, tip(`${nm[m[0]]}: ${d[0].toFixed(1)}%, 95% interval ${d[1].toFixed(1)} to ${d[2].toFixed(1)}`)) + text(w, c + 5, d[0].toFixed(1) + "%", "end", "t b"); y += rh; }); });
      return { h: H, svg: s + text(w, H - 5, "mean balanced accuracy (%), 50 is chance", "end") };
    },

    /* ---------- the 24 Hz investigation ---------- */
    cohortfb(w) {
      const n = {}; D.participants.forEach(p => { (n[p.ds] = n[p.ds] || []).push(p.fb); }); const R = Object.keys(n).map(k => [k, 100 * average(n[k])]).sort((a, b) => b[1] - a[1]), L = 104, X = scale(0, 100, L, w - 60);
      return { h: R.length * 52, svg: R.map((r, i) => text(0, i * 52 + 31, r[0], "start", "t") + rect(L, i * 52 + 12, X(100) - L, 28, C.faint) + rect(L, i * 52 + 12, X(r[1]) - L, 28, C.orange) + text(X(100) + 9, i * 52 + 31, r[1].toFixed(1) + "%", "start", "t b")).join("") };
    },
    origin(w) {
      const O = D.x19.origin, Q = [20, 22, 24, 26, 28], H = 330, L = 44, X = scale(0, 5, L, w), Y = scale(-1, 1, H - 52, 26); let s = "";
      [-1, -.5, 0, .5, 1].forEach(v => { s += line(L, Y(v), w, Y(v), v ? C.line : C.ink3, 1) + text(L - 8, Y(v) + 5, minus(v), "end"); });
      Q.forEach((hz, i) => { const R = O.filter(o => o.hz === hz), col = hz === 24 ? C.orange : C.grey, x = X(i + .5); R.forEach((o, j) => { s += dot(x + (((j * 7) % 11) - 5) * Math.min(3.4, w / 170), Y(o.rho), 4, col, tip(`${o.id} at ${hz} Hz: correlation ${minus(o.rho.toFixed(2))}`)); }); const m = median(R.map(o => o.rho)), k = Math.min(34, w / 13); s += line(x - k, Y(m), x + k, Y(m), C.ink, 3.5) + text(x, H - 30, hz + " Hz", "middle", hz === 24 ? "t b" : ""); if (hz === 24) s += text(x + k + 5, Y(m) + 5, m.toFixed(2), "start", "t b"); });
      return { h: H, svg: s + text(0, 12, "rank correlation with the constant voltage") + text(w, H - 5, "frequency examined", "end") };
    },
    spectra(w) {
      const Q = D.x19, H = Math.max(330, Math.min(420, w * .62)), L = 40, X = scale(5, 31, L, w - 6), all = [].concat(...Object.values(Q.before), ...Object.values(Q.after)), hi = Math.ceil(Math.max(...all) / 5) * 5, lo = Math.floor(Math.min(...all) / 5) * 5, Y = scale(lo, hi, H - 48, 28), v = view.spectra || "both", id = view.person; let s = "";
      range(lo, hi, 5).forEach(q => { s += line(L, Y(q), w - 6, Y(q), q ? C.line : C.ink3, 1) + text(L - 7, Y(q) + 5, minus(q), "end"); });
      s += line(X(24), 22, X(24), H - 48, C.ink3, 1, 'stroke-dasharray="3 4"') + text(X(24), 14, "24 Hz", "middle", "t b");
      const med = k => id ? Q[k][id] : Q.hz.map((_, i) => median(Object.values(Q[k]).map(a => a[i]))), KS = [["before", C.orange, "resampled first"], ["after", C.blue, "offset removed first"]].filter(k => v === "both" || v === k[0]);
      if (!id) KS.forEach(k => Object.values(Q[k[0]]).forEach(a => { s += curve(Q.hz, a, X, Y, k[1], 1, 'opacity=".25"'); }));
      KS.forEach((k, i) => { s += curve(Q.hz, med(k[0]), X, Y, k[1], 3.2) + line(L + 8, 42 + i * 22, L + 32, 42 + i * 22, k[1], 4) + text(L + 40, 47 + i * 22, k[2], "start", "t"); });
      return { h: H, svg: s + text(0, 12, w < 400 ? "dB" : "dB above background") + hzAxis(X, H - 44, 5, 31, 5), read: x => { const j = Math.round((x - L) / (w - 6 - L) * (Q.hz.length - 1)); return j < 0 || j >= Q.hz.length ? "" : `${Q.hz[j]} Hz: ` + KS.map(k => `${k[2]} ${minus(med(k[0])[j].toFixed(1))} dB`).join(", "); } };
    },
    slope(w) {
      const R = D.x19.fallback.slice().sort((a, b) => (b.before - b.after) - (a.before - a.after) || b.before - a.before), rh = 14, X = scale(0, 100, 10, w - 14), H = R.length * rh + 58; let s = "";
      [0, 25, 50, 75, 100].forEach(v => { s += line(X(v), 4, X(v), H - 46, C.line, 1) + text(X(v), H - 26, v + "%", v === 100 ? "end" : v ? "middle" : "start"); });
      R.forEach((r, i) => { const y = 14 + i * rh; s += line(X(r.before), y, X(r.after), y, C.grey, 2) + dot(X(r.before), y, 4.8, C.orange) + dot(X(r.after), y, 4.8, C.blue) + rect(0, y - rh / 2, w, rh, "transparent", tip(`${r.id}: default in ${r.before.toFixed(0)}% of folds before, ${r.after.toFixed(0)}% after. Accuracy ${r.ba0.toFixed(1)}% before, ${r.ba1.toFixed(1)}% after.`)); });
      return { h: H, svg: s + text(w, H - 4, "folds that used the default partition", "end") };
    },

    /* ---------- engineering ---------- */
    latency(w) {
      const X = scale(0, 4, 0, w), nar = w < 560, y = 40, P = [[0, .5, C.raise, "settling", "0.5 s"], [.5, 3.5, C.strong || "var(--strong)", "evidence window", "3.0 s"], [3.5, 4, C.grey, "filter delay", "0.5 s"]]; let s = "";
      P.forEach((p, i) => { s += rect(X(p[0]), y, X(p[1]) - X(p[0]) - 2, 54, i === 1 ? "var(--strong)" : i ? C.grey : "var(--ink3)"); const c = (X(p[0]) + X(p[1])) / 2; if (i === 1) s += text(c, y + 33, `${nar ? "" : "Evidence window, "}${p[4]}`, "middle", "t b"); else if (nar) s += text(i ? w : 0, y - 12, p[4], i ? "end" : "start", "t b"); else s += text(i ? w : 0, y - 12, `${i ? "Filter delay" : "Initial delay"}, ${p[4]}`, i ? "end" : "start", "t"); });
      s += [0, 1, 2, 3, 4].map(v => text(X(v), y + 78, v + " s", v === 0 ? "start" : v === 4 ? "end" : "middle")).join("") + text(0, y + 106, "cue", "start", "t b") + text(w, y + 106, "decision", "end", "t b");
      const y2 = y + 172, Z = scale(0, 100, 0, w); s += text(0, y2 - 14, nar ? "One update, every 100 ms" : "Within that time, the decoder updates every 100 ms. Computation fills a small part of the interval.", "start", "t") + rect(0, y2, w, 26, C.faint) + rect(0, y2, Z(3.1), 26, C.blue, 'opacity=".45"') + rect(0, y2, Z(1.3), 26, C.blue) + text(Z(3.1) + 10, y2 + 19, nar ? "1.3 ms median" : "1.3 ms median, 3.1 ms at the 99th percentile", "start", "t b") + text(w - 8, y2 + 19, nar ? "" : "waiting for new samples", "end") + text(0, y2 + 46, "0 ms") + text(w, y2 + 46, "100 ms", "end");
      return { h: y2 + 54, svg: s };
    },
    work(w) {
      const R = [["Electrode weights", 168000], ["Mode filters", 141400], ["Variance", 24000], ["Band-pass filter", 7000], ["Decoder", 80]], rh = 50, X = scale(0, 168000, 0, w - 86);
      return { h: R.length * rh, svg: R.map((r, i) => text(0, i * rh + 16, r[0], "start", "t") + rect(0, i * rh + 23, Math.max(2, X(r[1])), 14, C.blue) + text(w, i * rh + 36, r[1].toLocaleString("en-GB"), "end", "t b")).join("") };
    },
    bits(w) {
      const B = E.bits.slice().reverse(), nar = w < 620, W = nar ? w : (w - 56) / 2, H = 262, P = [["Decisions identical to the 64-bit reference", b => 100 * b.same / b.of, 60, 100, 10, 2, "%"], ["Mean balanced accuracy", b => b.ba, 50, 70, 5, 2, "%"]];
      const one = (p, W) => { const L = 44, X = scale(0, B.length - 1, L + 22, W - 22), Y = scale(p[2], p[3], H - 50, 40); let s = text(0, 15, p[0], "start", "t b"); range(p[2], p[3], p[4]).forEach(v => { s += line(L, Y(v), W, Y(v), C.line, 1) + text(L - 7, Y(v) + 5, v, "end"); }); const wp = B.findIndex(b => b.bits === 16); s += rect(X(wp) - 21, 30, 42, H - 80, C.faint, 'rx="3"') + text(X(wp), H - 56, "working point", "middle", "t"); s += curve(B.map((_, i) => i), B.map(p[1]), X, Y, C.blue, 2.5); B.forEach((b, i) => { const v = p[1](b); s += dot(X(i), Y(v), 5.5, C.blue, tip(`${b.bits} bits: ${v.toFixed(2)}%`)) + text(X(i) - (i === 4 && p[2] === 60 ? 14 : 0), Y(v) + (p[2] === 50 ? -14 : 24), v.toFixed(v === 100 ? 0 : W < 420 ? 1 : 2), "middle", "t") + text(X(i), H - 30, b.bits, "middle"); }); return s + text(W, H - 8, "bits per stored value", "end"); };
      return nar ? { h: H * 2 + 20, svg: one(P[0], W) + g(0, H + 20, one(P[1], W)) } : { h: H, svg: one(P[0], W) + g(W + 56, 0, one(P[1], W)) };
    },

    /* ---------- diagrams ---------- */
    evidence3(w) {
      const Q = [["power", "Power", "Does the frequency stand out from the rest of the spectrum?"], ["concentration", "Cross-channel concentration", "Do the electrodes share one dominant spatial pattern?"], ["stability", "Trial stability", "Does the frequency behave consistently from trial to trial?"]], nar = w < 640, L = nar ? 0 : 330, rh = nar ? 132 : 84, X = scale(4, 40, L, w); let s = "";
      Q.forEach((q, i) => { const y = i * rh, y0 = y + rh - 10, Y = scale(0, 1, y0, y + (nar ? 62 : 10)); s += text(0, y + (nar ? 18 : 30), q[1], "start", "t b", `style="font-size:18px"`) + block(0, y + (nar ? 40 : 54), q[2], nar ? Math.floor(w / 7.4) : 42, "start", "", 19) + area(F.f, F[q[0]], X, Y, y0, KIND[i][1], .14) + curve(F.f, F[q[0]], X, Y, KIND[i][1], 2.4, `stroke-dasharray="${KIND[i][2]}"`) + line(L, y0, w, y0, C.line, 1); });
      const y = rh * 3 + 14, h = nar ? 250 : 176, p = evidencePlot({ f: F.f, q: F.consensus, bounds: F.bounds.slice(1, -2), centres: F.centres, h: nar ? 200 : h, top: 52, digits: 2 })(w - L + 16);
      s += line(0, y - 6, w, y - 6, C.ink3, 1) + text(0, y + 26, "Combined evidence", "start", "t b", 'style="font-size:18px"') + block(0, y + 50, nar ? "" : "Persistent peaks set the number of bands. The boundary is placed in the valley between them.", 42, "start", "", 19) + g(L - 8, y + (nar ? 44 : 0), p.svg);
      return { h: y + h, svg: s };
    },
    adaptive(w) {
      const P = [["Austria", "A04"], ["Netherlands", "17"], ["Austria", "A08"], ["Germany", "al"]].map(q => D.participants.find(p => p.ds === q[0] && p.id === q[1])), nar = w < 600, W = nar ? w : (w - 40) / 2, h = 176; let s = "";
      P.forEach((p, i) => { const x = nar ? 0 : (i % 2) * (W + 40), y = nar ? i * (h + 26) : Math.floor(i / 2) * (h + 26), X = scale(4, 40, 2, W - 2), y0 = h - 24, Y = scale(0, 100, y0, 56); let q = text(0, 15, `Person ${i + 1}`, "start", "t b") + text(W, 15, p.ds, "end") + area(D.evidenceHz, p.q, X, Y, y0, C.ink, .08) + curve(D.evidenceHz, p.q, X, Y, C.ink, 2) + line(X(13), 30, X(13), y0, C.grey, 2.2, 'stroke-dasharray="4 4"') + line(X(p.b), 30, X(p.b), y0, C.blue, 3.2) + (X(p.b) < 34 ? text(X(p.b) + 8, 42, p.b.toFixed(1) + " Hz", "start", "t b") : text(X(p.b) - 6, 42, p.b.toFixed(1) + " Hz", "end", "t b")) + text(X(13) + 8, 42, "13 Hz") + line(2, y0, W - 2, y0, C.ink3, 1); [4, 10, 20, 30, 40].forEach(v => { q += text(X(v), h - 5, v + (v === 40 ? " Hz" : ""), v === 4 ? "start" : v === 40 ? "end" : "middle"); }); s += g(x, y, q); });
      return { h: (nar ? 4 : 2) * (h + 26) - 14, svg: s };
    },
    pipeline(w) {
      const A = [["Training EEG", "trials without labels"], ["Three evidence curves", "power, concentration, stability"], ["Persistent peaks", "number of bands and centres"], ["Boundaries", "valley between peaks"], ["Shared filter bank", "stored and reused"]], B = [["New EEG", "one trial or live window"], ["Same filters", "identical in every electrode"], ["Spatial filters", "CSP in each band"], ["Log-variance", "a few features per band"], ["Decision", "linear classifier"]], nar = w < 760;
      const box = (x, y, W, H, q, col, last) => rect(x, y, W, H, C.raise, `rx="3" stroke="${col}" stroke-width="${last ? 2.4 : 1}"`) + block(x + 14, y + 25, q[0], Math.floor((W - 24) / 8), "start", "t b", 19) + block(x + 14, y + 25 + 19 * wrap(q[0], Math.floor((W - 24) / 8)).length + 3, q[1], Math.floor((W - 24) / 7.2), "start", "", 19);
      if (nar) { const W = w, h = 66, st = 86, col = (Q, y, c) => Q.map((q, i) => box(0, y + i * st, W, h, q, c, i === 4) + (i < 4 ? arrow(28, y + i * st + h, 28, y + (i + 1) * st - 2, C.ink3) : "")).join(""), y2 = 34 + 5 * st + 40; return { h: y2 + 34 + 5 * st, svg: text(0, 17, "Calibration, once per person", "start", "t b") + col(A, 34, C.blue) + text(0, y2 + 17, "Use, for every new trial", "start", "t b") + col(B, y2 + 34, C.ink3) }; }
      const gap = 30, W = (w - gap * 4) / 5, h = 98, y1 = 34, y2 = y1 + h + 84, X = i => i * (W + gap), row = (Q, y, c) => Q.map((q, i) => box(X(i), y, W, h, q, c, c === C.blue && i === 4) + (i < 4 ? arrow(X(i) + W + 3, y + h / 2, X(i + 1) - 3, y + h / 2, C.ink3) : "")).join("");
      const a = X(4) + W / 2, b = X(1) + W / 2, m = y1 + h + 26;
      return { h: y2 + h + 34, svg: text(0, 17, "Calibration, once for each person", "start", "t b") + row(A, y1, C.blue) + line(a, y1 + h, a, m, C.blue, 2.2) + line(a, m, b, m, C.blue, 2.2) + arrow(b, m, b, y2 - 3, C.blue, 2.2) + text(b + 14, m + 22, "fixed before any test data are seen", "start") + text(0, y2 - 12, "Use, for every new trial", "start", "t b") + row(B, y2, C.ink3) + text(w, y2 + h + 26, "Labels are used only to train the spatial filters and the classifier.", "end") };
    },
    fpga(w) {
      const R = [["Amplifier", "existing instrument"], ["Conditioning", "offset removal, 4 to 40 Hz"], ["Band filters", "fixed, one for each band"], ["Weights and rule", "weighted sums, variance, linear rule"], ["Decision and record", "with the origin of the bands"]], nar = w < 760, gap = 34, W = nar ? w : (w - 4 * gap) / 5, h = nar ? 78 : 104;
      const box = (x, y, W, q, kind) => rect(x + 1, y, W - 2, h, kind === "chip" ? C.raise : "transparent", `rx="3" stroke="${kind === "soft" ? C.blue : kind === "sig" ? C.cyan : C.ink3}" stroke-width="1.8"${kind === "real" ? "" : ' stroke-dasharray="6 4"'}`) + block(x + 14, y + 28, q[0], Math.floor((W - 20) / 8), "start", "t b", 20) + block(x + 14, y + 28 + 20 * wrap(q[0], Math.floor((W - 20) / 8)).length + 2, q[1], Math.floor((W - 22) / 7.2), "start", "", 19), kind = i => i === 0 ? "real" : i === 4 ? "sig" : "chip";
      if (nar) { const st = h + 24; return { h: 6 * st - 20, svg: box(0, 2, w, ["Calibration in software", "bands, weights and rule, learned once"], "soft") + arrow(28, h + 4, 28, st, C.blue, 2) + R.map((q, i) => box(0, (i + 1) * st + 2, w, q, kind(i)) + (i < 4 ? arrow(28, (i + 1) * st + h + 4, 28, (i + 2) * st, C.ink3, 2) : "")).join("") }; }
      const X = i => i * (W + gap), y = 158, c = X(2), cw = X(3) + W - X(2); let s = rect(X(1) - 14, y - 16, X(4) + W - X(1) + 13, h + 32, "transparent", `rx="4" stroke="${C.line}" stroke-width="1.5"`) + text(X(1) - 14, y + h + 38, "Proposed device: a microcontroller or an FPGA, chosen by measurement");
      R.forEach((q, i) => { s += box(X(i), y, W, q, kind(i)) + (i < 4 ? arrow(X(i) + W + 4, y + h / 2, X(i + 1) - 4, y + h / 2, C.ink3, 2) : ""); });
      s += box(c, 2, cw, ["Calibration in software", "bands, weights and rule, learned once for each person"], "soft") + [2, 3].map(i => arrow(X(i) + W / 2, h + 4, X(i) + W / 2, y - 3, C.blue, 2)).join(""); return { h: y + h + 46, svg: s };
    },
    repro(w) {
      const N = [["MATLAB", "produced the results in the article"], ["Python", "analysis, live decoder, statistics"], ["Browser", "demonstrations on this site"]], T = [["4,700 of 4,700", "benchmark partitions reproduced, with equal bands and boundaries"], ["60 of 60", "test predictions identical on the reference signals"]], nar = w < 760, W = nar ? w : Math.min(210, w * .2), box = (x, y, q) => rect(x, y, W, 92, C.raise, `rx="3" stroke="${C.blue}" stroke-width="1.4"`) + text(x + 16, y + 32, q[0], "start", "t b", 'style="font-size:19px"') + block(x + 16, y + 55, q[1], Math.floor((W - 28) / 7.2), "start", "", 19);
      if (nar) return { h: 3 * 92 + 2 * 104, svg: N.map((q, i) => box(0, i * 196, q)).join("") + T.map((q, i) => arrow(20, i * 196 + 94, 20, i * 196 + 194, C.blue, 2) + text(40, i * 196 + 122, q[0], "start", "t b") + block(40, i * 196 + 143, q[1], Math.floor((w - 40) / 7.2), "start", "", 19)).join("") };
      const g2 = (w - 3 * W) / 2, X = i => i * (W + g2); return { h: 150, svg: N.map((q, i) => box(X(i), 28, q)).join("") + T.map((q, i) => { const a = X(i) + W + 6, b = X(i + 1) - 6; return arrow(a, 74, b, 74, C.blue, 2) + text((a + b) / 2, 58, q[0], "middle", "t b", 'style="font-size:19px"') + block((a + b) / 2, 98, q[1], Math.floor((b - a - 10) / 7.2), "middle", "", 18); }).join("") };
    },
    collab(w) {
      const A = ["University of Essex", "Dr Muhammad Tariq Sadiq", ["method and algorithms", "MATLAB, Python and browser software", "analysis and validation"]], B = ["Lanzhou Jiaotong University", "Dr Wenwen Chang", ["brain–computer interface research", "published EEG dataset with raw files", "review of the work"]], O = ["One decomposition method", "Benchmark on 94 people, four datasets", "Origin of the 24 Hz component", "Tested research software"], nar = w < 760;
      const side = (x, y, W, q, end) => text(x, y + 20, q[0], end, "t b", 'style="font-size:20px"') + text(x, y + 44, q[1], end, "t") + q[2].map((t, i) => text(x, y + 74 + i * 24, t, end)).join("");
      if (nar) return { h: 480, svg: side(0, 0, w, A, "start") + arrow(8, 142, 8, 176, C.blue, 2) + rect(0, 180, w, 128, C.raise, `rx="3" stroke="${C.blue}" stroke-width="1.6"`) + O.map((t, i) => text(16, 208 + i * 26, t, "start", "t")).join("") + arrow(8, 346, 8, 312, C.blue, 2) + side(0, 350, w, B, "start") };
      const m = Math.min(340, w * .32), x = (w - m) / 2, e = Math.max(286, x - 210); return { h: 164, svg: side(0, 6, x, A, "start") + side(w, 6, x, B, "end") + rect(x, 4, m, 142, C.raise, `rx="3" stroke="${C.blue}" stroke-width="1.6"`) + O.map((t, i) => text(w / 2, 38 + i * 28, t, "middle", "t")).join("") + (x > 330 ? arrow(292, 76, x - 6, 76, C.blue, 2) + arrow(w - 292, 76, x + m + 6, 76, C.blue, 2) : "") };
    }
  };
  /* on the front page the text is shown first and the charts are drawn directly after it */
  const later = [], front = $(".hero .fault") && !location.hash && !document.hidden;
  $$("[data-chart]").forEach(el => { const f = draw[el.dataset.chart]; if (f) front ? later.push(() => chart(el, f)) : chart(el, f); });
  if (front) requestAnimationFrame(() => later.forEach(f => setTimeout(f, 0)));

  /* a row of buttons or a list with data-for="chart" changes what that chart shows */
  $$(".seg[data-for]").forEach(s => s.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; view[s.dataset.for] = b.dataset.v; $$("button", s).forEach(o => o.setAttribute("aria-pressed", o === b)); paint($(`[data-chart="${s.dataset.for}"]`)); }));
  const who = $("#x19-id"); if (who) { who.innerHTML = '<option value="">All 28 people</option>' + Object.keys(D.x19.before).map(k => `<option>${k}</option>`).join(""); const note = $("#x19-note"), tell = () => { view.person = who.value; paint($('[data-chart="spectra"]')); const f = D.x19.fallback.find(o => o.id === who.value); note.textContent = f ? `${f.id}: the default partition was used in ${f.before.toFixed(0)}% of folds before the correction and ${f.after.toFixed(0)}% after. Balanced accuracy ${f.ba0.toFixed(1)}% before, ${f.ba1.toFixed(1)}% after.` : "Thin lines are people and thick lines are medians, at electrodes C3 and C4. The axes are the same for every view."; }; who.addEventListener("change", tell); tell(); }

  /* the first screen: one action, "Correct the order" */
  const fixit = $("#correct"); if (fixit) {
    const el = $('[data-chart="correction"]'), msg = $("#fault-msg"), flow = $("#order-flow"), say = [msg.textContent, "Offset removed first: the peak at 24 Hz is almost gone."], order = [["Resample", "Remove offset"], ["Remove offset", "Resample"]]; let on = 0, run = 0;
    const put = v => { view.fix = v; paint(el); }, still = matchMedia("(prefers-reduced-motion:reduce)").matches;
    fixit.addEventListener("click", () => { on = 1 - on; const me = ++run, a = view.fix || 0, t0 = performance.now(); fixit.textContent = on ? "Show the fault again" : "Correct the order"; msg.textContent = say[on]; $$("li", flow).forEach((li, i) => { li.textContent = order[on][i]; });
      if (still || document.hidden) return put(on); const step = t => { if (me !== run) return; const q = Math.min(1, Math.max(0, (t - t0) / 900)), e = q * q * (3 - 2 * q); put(a + (on - a) * e); if (q < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
  }

  const stages = $("#hero-stages"); if (stages) {
    const words = $("#hero-text"), first = words.textContent, small = matchMedia("(max-width:640px)"), set = v => { view.hero = v; $$("button", stages).forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v)); words.textContent = v ? STAGE[v][1] : first; paint($('[data-chart="hero"]')); };
    $$("button", stages).forEach(b => b.addEventListener("click", () => set(view.hero === b.dataset.v && !small.matches ? "" : b.dataset.v))); if (small.matches) set("eeg");
  }
  const key = $("#cohort-key"); if (key) key.innerHTML = Object.keys(marker).map(k => `<li><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">${marker[k](7, 7, "")}</svg>${k}</li>`).join("");

  /* six measures on the simulated signals, including those on which MVMD was better */
  const multi = $("#synthetic"); if (multi) [["exact", "Correct number of bands", "% of test trials, higher is better", 2], ["corr", "Match with the true source", "correlation, higher is better", 3], ["ifmed", "Median frequency error", "Hz, lower is better", 3], ["ifmean", "Mean frequency error", "Hz, lower is better", 3], ["mix", "Mode mixing", "index, lower is better", 3], ["bound", "Boundary error", "Hz, lower is better", 3]].forEach(m => {
    const box = document.createElement("div"), R = E.synth, hi = Math.max(...R.map(r => r[m[0]])), best = (/higher/.test(m[2]) ? Math.max : Math.min)(...R.map(r => r[m[0]]));
    box.innerHTML = `<h3 class="h4">${m[1]}<span>${m[2]}</span></h3><div class="chart" role="img" aria-label="${m[1]}: ${R.map(r => r.name + " " + r[m[0]]).join("; ")}"></div>`; multi.appendChild(box);
    chart($(".chart", box), w => ({ h: R.length * 30 + 4, svg: R.map((r, i) => { const v = r[m[0]], L = 150, W = Math.max(2, (w - L - 62) * v / hi); return text(0, i * 30 + 20, r.name.replace("Adapted ", "").replace(" mode", ""), "start", own(r.name) ? "t b" : "") + rect(L, i * 30 + 7, W, 16, own(r.name) ? C.blue : C.grey) + text(L + W + 8, i * 30 + 20, m[0] === "exact" ? v.toFixed(1) : v.toFixed(m[3]), "start", v === best ? "t b" : ""); }).join("") }));
  });

  /* the two measured times, played at true speed */
  const go = $("#go"); if (go) {
    const sec = n => E.synth.find(r => r.name === n).sec, ta = sec("TS-GC-EWD"), tb = sec("MVMD, own search"), la = $("#lane-a"), lb = $("#lane-b"), put = t => { la.style.width = 100 * Math.min(t, ta) / tb + "%"; lb.style.width = Math.min(100, 100 * t / tb) + "%"; $("#time-a").textContent = Math.min(t, ta).toFixed(2) + " s"; $("#time-b").textContent = Math.min(t, tb).toFixed(1) + " s"; };
    put(tb); go.addEventListener("click", () => { go.disabled = true; go.textContent = "Running"; const s = performance.now(), end = () => { put(tb); go.disabled = false; go.textContent = "Play again"; }, step = () => { const t = (performance.now() - s) / 1000; if (t >= tb) return end(); put(t); (document.hidden ? f => setTimeout(f, 200) : requestAnimationFrame)(step); }; step(); });
  }
  window.TSG.draw = draw; window.TSG.view = view;
})();
