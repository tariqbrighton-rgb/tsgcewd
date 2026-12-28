/* Interactive parts. Each block runs only if its section is on the page.
 *   demonstration  simulated signals, analysed by algorithm.js in a background worker (#lab-form, #step-list)
 *   participants   stored results of the 94 people (#pk-id)
 *   24 Hz          the 25 people of one dataset (#crowd), the exercise (#duel), the calculator (#fs1)
 *   artefact       an added 24 Hz component at six strengths (#mix)
 */
(function () {
  "use strict";
  const { $, $$, C, minus, scale, line, text, dot, rect, tip, curve, range, chart, hzAxis, evidencePlot } = window.TSG, D = window.TSG_DATA, T = window.TSGCEWD;
  function flag(el, fb, head, body) { el.style.setProperty("--c", fb ? "var(--orange)" : "var(--blue)"); $("strong", el).textContent = head; $("span", el).textContent = body; }
  const cross = (x, y, m) => `<path d="M${x - 4} ${y - 4}l8 8m0 -8l-8 8" style="stroke:var(--orange);stroke-width:2.6" ${m || ""}/>`;

  /* ============ demonstration ============ */
  /* Runs inside the worker. It may use only its argument and TSGCEWD. */
  function experiment(p) {
    let a = p.seed >>> 0; const rand = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
    const fs = 100, N = 300, R = 160, side = [[.5, .1, 1, .4, .1, .6, .1], [.1, .5, .1, .4, 1, .1, .6]], off = [.9, -.7, 1.2, .5, -1.1, .8, -.6], X = [], y = [];
    for (let r = 0; r < R; r++) {
      const cls = 1 + r % 2, tr = [];
      for (let c = 0; c < 7; c++) { const v = new Float64Array(N); let z = 0; for (let i = -200; i < N; i++) { z = .9 * z + gauss(); if (i >= 0) v[i] = .55 * z; } tr.push(v); }
      [[p.mu, 1.3], [p.beta, .75]].forEach(s => { for (let k = 0; k < 2; k++) { const amp = p.strength * s[1] * (cls === k + 1 ? .72 : 1) * (.75 + .5 * rand()), hz = s[0] + .25 * gauss(), ph = 2 * Math.PI * rand(); for (let i = 0; i < N; i++) { const q = amp * Math.sin(2 * Math.PI * hz * i / fs + ph); for (let c = 0; c < 7; c++) tr[c][i] += side[k][c] * q; } } });
      const ph = 2 * Math.PI * rand(); if (p.line) for (let i = 0; i < N; i++) { const q = p.line * Math.sin(2 * Math.PI * 24 * i / fs + ph); for (let c = 0; c < 7; c++) tr[c][i] += off[c] * q; }
      X.push(tr); y.push(cls);
    }
    const A = X.slice(0, 100), B = X.slice(100), ya = y.slice(0, 100), yb = y.slice(100), G = TSGCEWD, m = G.fit(A, fs, 10);
    const run = b => { const tr = G.decompose(A, fs, b), te = G.decompose(B, fs, b), d = G.train(tr, ya), F = G.standard(d, te); return { te, d, F, ba: G.balancedAccuracy(yb, G.predict(d, F)) }; };
    const own = run(m.boundaries), fixed = run([0, 13, 40, 50]), cut = v => Array.from(v.slice(0, 200)), s = G.scores(own.d, own.F);
    return { f: m.evidence.f, evidence: m.evidence, centres: m.centres, bounds: m.boundaries.slice(1, -2), fallback: m.fallback, source: m.source, accuracy: 100 * own.ba, fixed: 100 * fixed.ba, scores: s, truth: yb, reliance: G.reliance(own.d, own.F, yb, 10, rand), trial: B[0].map(cut), modes: own.te.map(k => [cut(k[0][2]), cut(k[0][4])]), set: p };
  }
  function laboratory() {
    let worker = null, guard = 0, busy = false, waiting = null, first = null, latest = null, seed = 7, timer;
    try {
      worker = new Worker(URL.createObjectURL(new Blob([T.source + ";const experiment=" + experiment.toString() + ";onmessage=e=>postMessage(experiment(e.data));"], { type: "text/javascript" })));
      worker.onmessage = e => finished(e.data); worker.onerror = () => { clearTimeout(guard); worker = null; busy = false; ask(); };
    } catch (e) { worker = null; }
    const form = { mu: $("#s-mu"), be: $("#s-be"), am: $("#s-am"), ar: $("#s-ar") };
    const setting = () => ({ mu: +form.mu.value, beta: +form.be.value, strength: form.am.value / 100, line: form.ar.value / 100, seed });
    function ask() {
      $("#o-mu").textContent = (+form.mu.value).toFixed(1) + " Hz"; $("#o-be").textContent = (+form.be.value).toFixed(1) + " Hz"; $("#o-am").textContent = form.am.value + "%"; $("#o-ar").textContent = +form.ar.value ? form.ar.value + "%" : "off";
      $$("[data-set]").forEach(b => b.setAttribute("aria-pressed", b.dataset.set === [form.mu, form.be, form.am, form.ar].map(i => +i.value).join(","))); waiting = setting(); next();
    }
    function next() { if (busy || !waiting) return; const p = waiting; waiting = null; busy = true; $("#lab-out").classList.add("busy"); if (worker) { worker.postMessage(p); guard = setTimeout(() => { worker.terminate(); worker = null; busy = false; waiting = waiting || p; next(); }, 12000); } else setTimeout(() => finished(experiment(p)), 30); }   /* no answer from the worker: compute in the page */
    function finished(r) { clearTimeout(guard); busy = false; if (!first) { first = r; if ($("#step-list")) showStep(0); } if (!waiting) { latest = r; $("#lab-out").classList.remove("busy"); showLab(r); } next(); }

    const band = (r, i) => { const b = [0].concat(r.bounds, 40); return i === 0 ? `below ${b[1].toFixed(1)} Hz` : `${b[i].toFixed(1)}–${i === b.length - 2 ? 40 : b[i + 1].toFixed(1)} Hz`; };
    const WHY = { "coverage-repair": "Fewer than two peaks were strong and stable enough.", "weighted-cluster-fallback": "No peak was strong enough.", "cluster-repair": "The peaks lie too close together." };
    const traces = (rows, unit) => w => {
      const L = 116, rh = 44, H = rows.length * rh + 26, X = scale(0, rows[0].v.length - 1, L, w - 4), big = Math.max(...rows.map(r => Math.max(...r.v.map(Math.abs)))) || 1; let s = "";
      rows.forEach((r, i) => { const y = rh * (i + .5), k = rh * .62 / big; s += text(0, y + 5, r.name, "start", "t") + `<path d="${r.v.map((v, j) => (j ? "L" : "M") + X(j).toFixed(1) + " " + (y - v * k).toFixed(1)).join("")}" style="fill:none;stroke:${r.col || C.ink};stroke-width:1.5"/>`; });
      return { h: H, svg: s + line(X(0), H - 20, X(100), H - 20, C.ink2, 2) + text(X(100) + 8, H - 15, unit || "1 second") };
    };
    const predictions = r => w => {
      const nar = w < 340, H = 158, L = nar ? 48 : 122, m = Math.max(...r.scores.map(Math.abs)) || 1, X = scale(-m, m, L + 8, w - 12); let s = line(X(0), 18, X(0), 126, C.ink3, 1.5) + text(X(0) - 9, 13, nar ? "said left" : "decided left", "end") + text(X(0) + 9, 13, nar ? "said right" : "decided right"), ok = 0;
      r.scores.forEach((v, i) => { const t = r.truth[i], good = (v > 0) === (t === 2), y = (t === 1 ? 48 : 98) + ((i * 5) % 13 - 6) * 1.7; ok += good; s += good ? dot(X(v), y, 4.5, C.ink, tip("Correct")) : cross(X(v), y, tip("Wrong")); });
      return { h: H, svg: s + text(0, 53, nar ? "left" : "imagined left", "start", "t") + text(0, 103, nar ? "right" : "imagined right", "start", "t") + dot(L + 14, 148, 4.5, C.ink) + text(L + 25, 153, `${ok} correct`) + cross(L + 118, 148) + text(L + 129, 153, `${r.scores.length - ok} wrong`) };
    };
    const labEvidence = r => evidencePlot({ f: r.f, q: r.evidence.consensus, parts: r.evidence, bounds: r.bounds, centres: r.centres, fallback: r.fallback, fill: false, h: 270, truth: [{ hz: r.set.mu, name: `Lower rhythm in the signal: ${r.set.mu} Hz` }, { hz: r.set.beta, name: `Upper rhythm in the signal: ${r.set.beta} Hz` }].concat(r.set.line ? [{ hz: 24, name: "Artefact in the signal: 24 Hz", bad: true }] : []) });
    const modeRows = r => [].concat(...r.modes.map((m, i) => [{ name: "C3 " + band(r, i).replace("below ", "< "), v: m[0], col: i % 2 ? C.cyan : C.blue }, { name: "C4 " + band(r, i).replace("below ", "< "), v: m[1], col: i % 2 ? C.cyan : C.blue }]));

    function showLab(r) {
      const e = r.evidence.consensus, peak = r.f[e.indexOf(Math.max(...e))], hz = r.centres.map(c => c.toFixed(1)), list = hz.slice(0, -1).join(", ") + " and " + hz[hz.length - 1];
      const missed = !r.fallback && r.set.line > 0 && Math.abs(r.set.beta - 24) > 1.5 && r.centres.some(c => Math.abs(c - 24) < 1);
      const head = missed ? "Data-driven partition, but the artefact was accepted as a peak" : r.fallback ? "Default partition" : "Data-driven partition";
      const body = r.fallback ? `${WHY[r.source] || ""} The strongest evidence is at ${peak.toFixed(1)} Hz. The default rule placed the boundary, and accuracy is ${r.accuracy.toFixed(0)}%.` : `Peaks were found at ${list} Hz.` + (missed ? " The one near 24 Hz is the artefact. The record of defaults does not reveal every fault, so the frequencies need inspection too." : "");
      flag($("#lab-flag"), r.fallback || missed, head, body);
      chart($("#lab-ev"), labEvidence(r)); chart($("#lab-sig"), traces([{ name: "C3 original", v: r.trial[2], col: C.grey }, { name: "C4 original", v: r.trial[4], col: C.grey }].concat(modeRows(r)))); chart($("#lab-pred"), predictions(r));
      const top = r.reliance.indexOf(Math.max(...r.reliance)), cells = [["Accuracy on test trials", r.accuracy.toFixed(0) + "%"], ["With a fixed split at 13 Hz", r.fixed.toFixed(0) + "%"], ["Band the decoder depended on most", Math.max(...r.reliance) > 1 ? band(r, top) : "none clearly"], ["Accuracy lost without it", Math.max(0, r.reliance[top]).toFixed(0) + " points"]];
      $("#lab-read").innerHTML = cells.map(c => `<div><dt>${c[0]}</dt><dd>${c[1]}</dd></div>`).join("");
      $("#lab-say").textContent = `${head}. ${body} Accuracy ${r.accuracy.toFixed(0)}%.`; $("#lab-ev").setAttribute("aria-label", `Evidence curves. Boundary at ${r.bounds.map(b => b.toFixed(1)).join(", ")} hertz. Centres at ${list} hertz.`);
    }
    Object.values(form).forEach(i => i.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(ask, 90); $("#o-" + i.id.slice(2)).textContent = i.id === "s-am" || i.id === "s-ar" ? i.value + "%" : (+i.value).toFixed(1) + " Hz"; }));
    $$("[data-set]").forEach(b => b.addEventListener("click", () => { const v = b.dataset.set.split(","); [form.mu, form.be, form.am, form.ar].forEach((i, k) => { i.value = v[k]; }); ask(); }));
    $("#again").addEventListener("click", () => { seed = (seed * 48271) % 2147483647; ask(); });
    $("#lab-reset").addEventListener("click", () => { seed = 7; [form.mu, form.be, form.am, form.ar].forEach(i => { i.value = i.defaultValue; }); ask(); });
    $("#lab-form").addEventListener("submit", e => e.preventDefault());

    /* the six steps of the method, drawn from the first simulated run */
    const NAMES = ["FC1", "FC2", "C3", "Cz", "C4", "CP1", "CP2"], STEPS = [
      [r => traces(r.trial.map((v, i) => ({ name: NAMES[i], v }))), "Seven electrodes over and near the motor areas record for a few seconds while a person imagines moving the left or the right hand."],
      [r => evidencePlot({ f: r.f, parts: r.evidence, h: 330 }), "Three measurements are made at every frequency: normalised power (solid), concentration of the cross-spectrum in one spatial pattern (dashed) and stability across trials (dotted)."],
      [r => evidencePlot({ f: r.f, q: r.evidence.consensus, bounds: r.bounds, centres: r.centres, fallback: r.fallback, h: 330 }), "The measurements are combined into one curve. Peaks that persist under increasing smoothing become band centres, and the boundary is placed in the valley between them."],
      [r => traces(modeRows(r)), "The boundary defines a set of fixed filters. The same filters are applied to every electrode and every new trial, so the bands can be compared directly."],
      [r => predictions(r), "In each band the decoder compares the two sides of the head. A linear rule combines the bands into a decision. Each mark is one test trial."],
      [r => w => { const e = [["Bands", r.modes.map((_, i) => band(r, i)).join(", ")], ["Peaks found", r.centres.map(c => c.toFixed(1)).join(" and ") + " Hz"], ["Origin of the partition", r.fallback ? "Default rule" : "Data-driven"], ["Most important band", band(r, r.reliance.indexOf(Math.max(...r.reliance)))], ["Accuracy", r.accuracy.toFixed(0) + "%"]], narrow = w < 440, rh = narrow ? 62 : 56; return { h: e.length * rh + 8, svg: e.map((c, i) => line(0, i * rh + rh, w, i * rh + rh, C.line, 1) + text(0, i * rh + (narrow ? 22 : 35), c[0]) + text(narrow ? 0 : 200, i * rh + (narrow ? 46 : 36), c[1], "start", "t b", 'style="font-size:17px"')).join("") }; }, "Every partition leaves a record. If the data did not support two separate peaks, the record states that the default rule was used, and the reason can be examined."]
    ];
    function showStep(i) { $$("#step-list button").forEach((b, k) => b.setAttribute("aria-pressed", k === i)); $("#step-text").textContent = STEPS[i][1] + " Simulated signals, computed in your browser."; const el = $("#step-chart"); el.setAttribute("aria-label", STEPS[i][1]); if (first) chart(el, STEPS[i][0](first)); }
    $$("#step-list button").forEach((b, i) => b.addEventListener("click", () => showStep(i)));
    ask(); window.TSG.lab = { get state() { return { latest, busy, first }; } };
  }

  /* ============ stored results ============ */
  function stored() {
    const dsel = $("#pk-ds"), psel = $("#pk-id"), sets = Array.from(new Set(D.participants.map(p => p.ds))); let at = 0;
    dsel.innerHTML = sets.map(s => `<option>${s}</option>`).join("");
    function show(i) {
      at = (i + D.participants.length) % D.participants.length; const p = D.participants[at], u = a => a.map(v => v / 100), fb = p.fb >= .5, pc = Math.round(100 * p.fb);
      dsel.value = p.ds; psel.innerHTML = D.participants.filter(q => q.ds === p.ds).map(q => `<option>${q.id}</option>`).join(""); psel.value = p.id;
      flag($("#pk-flag"), fb, pc === 0 ? "Data-driven partition in all 50 folds" : pc === 100 ? "Default partition in all 50 folds" : `Default partition in ${pc}% of 50 folds`, `The partition was learned 50 times from different training trials. The median boundary was ${p.b.toFixed(1)} Hz.`);
      chart($("#pk-ev"), evidencePlot({ f: D.evidenceHz, q: u(p.q), parts: { power: u(p.p), concentration: u(p.k), stability: u(p.s) }, bounds: [p.b], fallback: fb, fill: false, h: 270 }));
      chart($("#pk-ex"), w => { const H = 210, L = 40, F = D.excessHz, lo = Math.min(-5, Math.floor(Math.min(...p.x) / 5) * 5), hi = Math.max(10, Math.ceil(Math.max(...p.x) / 5) * 5), X = scale(F[0], F[F.length - 1], L, w - 6), Y = scale(lo, hi, H - 48, 24); return { h: H, svg: range(lo, hi, 5).map(v => line(L, Y(v), w - 6, Y(v), v ? C.line : C.ink3, 1) + text(L - 7, Y(v) + 5, minus(v), "end")).join("") + text(0, 11, "dB") + curve(F, p.x, X, Y, C.ink, 2.5) + hzAxis(X, H - 44, F[0], F[F.length - 1], 5), read: x => { const j = Math.max(0, Math.min(F.length - 1, Math.round((x - L) / (w - 6 - L) * (F.length - 1)))); return `${F[j]} Hz: ${minus(p.x[j].toFixed(1))} dB above background`; } }; });
      chart($("#pk-ba"), w => { const M = [["autok", "TS-GC-EWD, automatic"], ["k2", "TS-GC-EWD, two bands"], ["csp", "CSP, one band"], ["quant", "Power-quantile split"], ["f13", "Fixed 13 Hz split"], ["memd", "MEMD"], ["mvmd", "MVMD"]], L = Math.min(176, w * .46), X = scale(35, 100, L, w - 58), rh = 32; return { h: M.length * rh + 26, svg: [50, 75, 100].map(v => line(X(v), 2, X(v), M.length * rh, C.line, 1) + text(X(v), M.length * rh + 19, v === 50 && w > 520 ? "50% (chance)" : v === 75 && w <= 520 ? "" : v + "%", v === 100 ? "end" : "middle")).join("") + M.map((m, i) => { const y = rh * (i + .5), g = D.meanBA[m[0]], own = i < 2; return text(0, y + 5, m[1], "start", "t") + line(X(g), y - 9, X(g), y + 9, C.grey, 3) + dot(X(Math.max(35, p[m[0]])), y, 6, own ? C.blue : C.ink) + text(w, y + 5, p[m[0]].toFixed(1), "end", "t b") + rect(L, y - rh / 2, w - L, rh, "transparent", tip(`${m[1]}: ${p[m[0]].toFixed(1)}%. Average of 94 people: ${g.toFixed(1)}%.`)); }).join("") }; });
    }
    dsel.addEventListener("change", () => show(D.participants.findIndex(p => p.ds === dsel.value))); psel.addEventListener("change", () => show(D.participants.findIndex(p => p.ds === dsel.value && p.id === psel.value)));
    $("#pk-prev").addEventListener("click", () => show(at - 1)); $("#pk-next").addEventListener("click", () => show(at + 1)); show(D.participants.findIndex(p => p.id === "S213"));
  }

  /* a small evidence curve with its strongest frequency marked */
  const small = (xs, ys, o) => w => {
    const h = o.h || 200, y0 = h - 28, X = scale(4, 40, 4, w - 4), Y = scale(0, 1.05, y0, 24), top = ys.indexOf(Math.max(...ys)), end = X(xs[top]) > w * .52;
    return { h, svg: window.TSG.area(xs, ys, X, Y, y0, o.col, .16) + curve(xs, ys, X, Y, o.col, 3) + line(4, y0, w - 4, y0, C.ink3, 1) + text(X(xs[top]) + (end ? -12 : 12), Math.max(16, Y(ys[top]) + 6), o.label, end ? "end" : "start", "t b") + [4, 10, 20, 30, 40].map(v => text(X(v), h - 8, v + (v === 40 ? " Hz" : ""), v === 4 ? "start" : v === 40 ? "end" : "middle")).join("") };
  };
  const top = p => D.evidenceHz[p.q.indexOf(Math.max(...p.q))], at24 = p => Math.abs(top(p) - 24) < .6;

  /* ============ the 25 people of the released dataset ============ */
  function people() {
    const H = D.evidenceHz, list = D.participants.filter(p => p.ds === "China").sort((a, b) => at24(b) - at24(a)), crowd = $("#crowd");
    crowd.innerHTML = list.map((p, i) => `<button type="button" class="${at24(p) ? "bad" : ""}" data-i="${i}" aria-pressed="false" aria-label="Participant ${p.id}, strongest evidence at ${top(p).toFixed(1)} hertz"><svg viewBox="0 0 72 40" preserveAspectRatio="none" aria-hidden="true"><path d="${H.map((h, k) => (k ? "L" : "M") + ((h - 4) * 2).toFixed(1) + " " + (38 - p.q[k] * .35).toFixed(1)).join("")}"/></svg></button>`).join("");
    const look = i => { const p = list[i], b = at24(p); $$("button", crowd).forEach((o, k) => o.setAttribute("aria-pressed", k === i)); $("#who p").innerHTML = `<strong>Participant ${p.id}.</strong> Balanced accuracy ${p.autok.toFixed(1)}%. ${b ? "The strongest evidence is at 24 Hz." : `The strongest evidence is at ${top(p).toFixed(1)} Hz.`} The default partition was used in ${Math.round(100 * p.fb)}% of folds.`; chart($("#who .chart"), small(H, p.q.map(v => v / 100), { h: 180, col: b ? C.orange : C.blue, label: `${top(p).toFixed(1)} Hz` })); };
    crowd.addEventListener("click", e => { const b = e.target.closest("button"); if (b) look(+b.dataset.i); }); look(0);
  }

  /* ============ exercise: three pairs with nearly equal accuracy ============ */
  function exercise() {
    const one = id => D.participants.find(p => p.id === id), PAIRS = [["S209", "27"], ["ay", "S227"], ["S206", "aa"]].map(p => p.map(one)), bad = p => p.ds === "China", duel = $("#duel"), say = $("#duel-say"); let round = 0, hits = 0;
    function deal(focus) {
      say.innerHTML = `<p class="small">Pair ${round + 1} of ${PAIRS.length}</p>`;
      duel.innerHTML = PAIRS[round].map((p, i) => `<div class="card"><h3>Recording ${"AB"[i]}</h3><p class="pct">${p.autok.toFixed(1)}%</p><p>balanced accuracy</p><button type="button" class="btn" data-i="${i}">Select ${"AB"[i]}</button><div class="chart" role="img" aria-label=""></div></div>`).join("");
      if (focus) $("button", duel).focus();
    }
    function reveal(i) {
      const ok = bad(PAIRS[round][i]), last = round === PAIRS.length - 1; hits += ok;
      $$(".card", duel).forEach((c, k) => { const p = PAIRS[round][k], f = bad(p), el = $(".chart", c); c.classList.add(f ? "fake" : "real"); $("button", c).outerHTML = `<p class="mark">${f ? "24 Hz component strongest" : "No 24 Hz component"}</p>`; el.setAttribute("aria-label", `Strongest evidence at ${top(p).toFixed(1)} hertz`); chart(el, small(D.evidenceHz, p.q.map(v => v / 100), { col: f ? C.orange : C.blue, label: `${top(p).toFixed(0)} Hz` })); });
      say.innerHTML = `<p><strong>${ok ? "Correct." : "The other recording contains it."}</strong> The two accuracies are almost identical. Only the spectral evidence separates the recordings.</p><button type="button" class="btn main" id="next-pair">${last ? "Start again" : "Next pair"}</button>` + (last ? `<p class="small" style="margin-top:.8rem">You identified ${hits} of ${PAIRS.length}. Guessing would give about half.</p>` : "");
      const n = $("#next-pair"); n.focus({ preventScroll: true }); n.addEventListener("click", () => { round = last ? 0 : round + 1; if (last) hits = 0; deal(true); });
    }
    duel.addEventListener("click", e => { const b = e.target.closest("button[data-i]"); if (b) reveal(+b.dataset.i); }); deal();
  }

  /* ============ where a constant voltage lands when the sampling rate is lowered ============ */
  function calculator() {
    const run = () => {
      const a = +$("#fs1").value, b = +$("#fs2").value, out = $("#calc-out"), note = $("#calc-note");
      if (!(a > 0 && b > 0)) { out.textContent = "–"; note.textContent = "Enter both rates."; return; }
      if (b >= a) { out.textContent = "No copy"; note.textContent = "The rate is not lowered, so this effect does not arise."; return; }
      const v = Math.round(100 * Math.abs(a - Math.round(a / b) * b)) / 100;
      out.textContent = v ? v + " Hz" : "No separate copy"; note.textContent = !v ? "The new rate divides the old one exactly, so the copy falls back on zero." : v >= 8 && v < 13 ? "This is inside the 8–13 Hz range used to study movement." : v >= 13 && v <= 30 ? "This is inside the 13–30 Hz range used to study movement." : v > 40 ? "This is above the range that movement decoders normally use." : "This is outside the 8–30 Hz range, but it may still affect other measurements.";
    };
    ["#fs1", "#fs2"].forEach(i => $(i).addEventListener("input", run)); run();
  }

  /* ============ an added 24 Hz component: the published method on a simulated recording, six strengths, in the background ============ */
  function mixer() {
    const LEVEL = [0, .02, .05, .1, .25, .6], K = window.TrustCheck, mix = $("#mix"), amount = $("#amount"), made = [], wave = [];
    function blend() {
      const k = +amount.value, r = made[k]; if (!r || !wave[5]) { $("#mix-say").textContent = "Computing"; return; }
      mix.classList.toggle("on", r.fallback); amount.setAttribute("aria-valuetext", k ? `strength ${k} of 5` : "none"); $("#mix-say").textContent = `Default used in ${r.on} of 10 resampling checks`;
      const y = wave[k], big = Math.max(...wave[5].map(Math.abs)), m = y.reduce((a, b) => a + b, 0) / y.length, strongest = r.lines[0];
      chart($("#mix-wave"), w => ({ h: 110, svg: `<path d="${y.map((v, i) => (i ? "L" : "M") + (i / 511 * w).toFixed(1) + " " + (55 - (v - m) / big * 50).toFixed(1)).join("")}" style="fill:none;stroke:var(--ink);stroke-width:1.7;stroke-linejoin:round"/>` }));
      chart($("#mix-plot"), small(r.f, r.evidence, { h: 200, col: r.fallback ? C.orange : C.blue, label: `strongest at ${r.top.toFixed(1)} Hz` }));
      $("#mix-line").textContent = strongest ? `Separate spectral search: narrow peak at ${strongest.hz} Hz, ${strongest.db.toFixed(1)} dB above its surroundings.` : "Separate spectral search: no narrow peak of 3 dB or more.";
    }
    /* one strength: simulate, keep two seconds of C3 for the picture, analyse. The same code runs in the worker and, if there is none, in the page. */
    const one = v => { const s = sample("fault", v); return [analyse({ data: s.data, fs: s.fs, from: 0 }), Array.from(s.data[2].slice(2560, 3072))]; }, { sample, analyse } = K;
    const take = (k, a) => { made[k] = a[0]; wave[k] = a[1]; amount.disabled = false; if (k === +amount.value || k === 5) blend(); }, direct = () => LEVEL.forEach((v, i) => setTimeout(() => take(i, one(v)), 50 * i));
    const start = () => {
      try {
        const wk = new Worker(URL.createObjectURL(new Blob([T.source + ";const MOTOR=" + JSON.stringify(K.motor) + "," + "sample=" + sample.toString() + ",analyse=" + analyse.toString() + ",one=" + one.toString() + ";onmessage=e=>postMessage([e.data[0],one(e.data[1])])"], { type: "text/javascript" })));
        wk.onerror = direct; wk.onmessage = e => { take(e.data[0], e.data[1]); if (made.filter(Boolean).length === LEVEL.length) wk.terminate(); }; [0, 5, 4, 3, 2, 1].forEach(i => wk.postMessage([i, LEVEL[i]]));
      } catch (e) { direct(); }
      setTimeout(() => { if (!made.some(Boolean)) direct(); }, 15000);
    };
    new IntersectionObserver((l, o) => { if (l.some(e => e.isIntersecting)) { o.disconnect(); start(); } }, { rootMargin: "600px" }).observe(mix); amount.addEventListener("input", blend);   /* computed when it comes near the screen */
  }

  if ($("#lab-form")) laboratory(); if ($("#pk-id")) stored(); if ($("#crowd")) people(); if ($("#duel")) exercise(); if ($("#fs1")) calculator(); if ($("#mix")) mixer();
})();
