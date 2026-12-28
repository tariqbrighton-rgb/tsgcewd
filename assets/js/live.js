/* The live decoder: a recording is played through realtime.js in time order, as if it were arriving now.
 *
 *   recording  built-in people (live-data.js), a CSV with a "cue" column, or EDF+ files with events
 *   learn      the first part of the recording, in a worker
 *   play       the later part, 0.1 s at a time; one decision for each attempt
 *   report     every step, to read or to save
 */
(function () {
  "use strict";
  const $ = q => document.querySelector(q), esc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;"), L = window.TSGLive, SPAN = 8, css = n => getComputedStyle($("#live")).getPropertyValue(n).trim();
  let rec = null, mod = null, run = null, playing = false, speed = 1, ticket = 0, before = 0;
  const say = (m, bad) => { $("#status").textContent = m; $("#status").classList.toggle("bad", !!bad); };
  const lights = document.querySelectorAll("#lights li"), light = i => lights.forEach((l, k) => l.classList.toggle("lit", k === i));   /* signal, bands, decision */
  const cap = s => s[0].toUpperCase() + s.slice(1);

  /* ---------- recordings ---------- */
  function join(parts) {   /* several files or runs in a row; each starts at zero */
    const n = parts.reduce((s, p) => s + p.X[0].length, 0), X = parts[0].X.map(() => new Float64Array(n)), cues = [], labels = [], starts = []; let o = 0;
    parts.forEach(p => { X.forEach((x, c) => { const z = p.X[c][0]; for (let i = 0; i < p.X[c].length; i++) x[o + i] = p.X[c][i] - z; }); p.cues.forEach((q, i) => { if (q + 4.1 * p.fs < p.X[0].length) { cues.push(q + o); labels.push(p.labels[i]); } }); starts.push(o); o += p.X[0].length; });
    return { X, cues, labels, starts, fs: parts[0].fs, names: parts[0].names, n };
  }
  function builtin(d) {
    const v = new Int16Array(Uint8Array.from(atob(d.data), c => c.charCodeAt(0)).buffer), n = v.length / d.names.length, P = d.starts.map((s, r) => { const e = r + 1 < d.starts.length ? d.starts[r + 1] : n, k = d.cues.map((c, i) => i).filter(i => d.cues[i] >= s && d.cues[i] < e); return { fs: d.fs, names: d.names, X: d.names.map((_, c) => v.subarray(c * n + s, c * n + e)), cues: k.map(i => d.cues[i] - s), labels: k.map(i => d.labels[i]) }; });
    const r = join(P); return Object.assign(r, { title: d.title, classes: ["left fist", "right fist"], from: r.starts[2] });
  }
  function readCSV(text, fs) {
    const r = TrustCheck.read(text), rows = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(q => q.trim() && !/^[#%]/.test(q)), sep = [",", ";", "\t"].sort((a, b) => rows[0].split(b).length - rows[0].split(a).length)[0], head = rows[0].split(sep).map(q => q.trim().replace(/^"|"$/g, "")), k = head.findIndex(q => /^(cue|label|class|marker|trigger|event)/i.test(q));
    if (k < 0) throw Error("No column named cue was found.");
    const m = rows.slice(1).map(q => Number(q.split(sep)[k]) || 0), cues = [], labels = []; m.forEach((q, i) => { if ((q === 1 || q === 2) && m[i - 1] !== q) { cues.push(i); labels.push(q); } });
    const keep = r.names.map((_, i) => i).filter(i => r.names[i] !== head[k]); return { X: keep.map(i => r.data[i]), names: keep.map(i => r.names[i]), fs: r.fs || fs, cues, labels };
  }
  function readEDF(buf) {
    const T = (a, n) => new TextDecoder("latin1").decode(new Uint8Array(buf, a, n)).trim(), ns = +T(252, 4), H = +T(184, 8), dur = +T(244, 8), F = (o, w) => Array.from({ length: ns }, (_, i) => T(256 + o * ns + i * w, w)), names = F(0, 16), pn = F(104, 8).map(Number), px = F(112, 8).map(Number), dn = F(120, 8).map(Number), dx = F(128, 8).map(Number), k = F(216, 8).map(Number), size = 2 * k.reduce((a, b) => a + b, 0), nr = Math.floor((buf.byteLength - H) / size), D = new DataView(buf);
    if (!(ns > 0 && size > 0 && nr > 0)) throw Error("This is not a complete EDF file.");
    const off = []; k.reduce((a, b, i) => (off[i] = a, a + 2 * b), 0); const sig = names.map((q, i) => i).filter(i => !/annotations/i.test(names[i])), use = TrustCheck.choose(sig.map(i => names[i])).index.map(j => sig[j]);
    const X = use.map(i => { const x = new Float64Array(nr * k[i]), g = (px[i] - pn[i]) / (dx[i] - dn[i]); for (let r = 0; r < nr; r++) for (let j = 0; j < k[i]; j++) x[r * k[i] + j] = (D.getInt16(H + r * size + off[i] + 2 * j, true) - dn[i]) * g + pn[i]; return x; }), fs = k[use[0]] / dur, ev = [];
    if (X.some(x => x.length !== X[0].length)) throw Error("The electrodes have different sampling rates.");
    names.forEach((q, i) => { if (/annotations/i.test(q)) for (let r = 0; r < nr; r++) new TextDecoder().decode(new Uint8Array(buf, H + r * size + off[i], 2 * k[i])).split("\0").forEach(t => { const m = /^([+-][\d.]+)(?:\x15[\d.]*)?\x14([\s\S]*)\x14$/.exec(t); if (m) m[2].split("\x14").filter(Boolean).forEach(w => ev.push([Math.round(m[1] * fs), w.trim()])); }); });
    return { X, names: use.map(i => names[i].replace(/\.+$/, "")), fs, ev };
  }
  async function load(files) {
    files = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })); if (!files.length) return;
    if (files.reduce((s, f) => s + f.size, 0) > 250e6) return say("Together these files are larger than 250 MB. Please choose fewer or shorter files.", true);
    try {
      say("Reading the recording."); let P = [], classes = ["class 1", "class 2"];
      for (const f of files) P.push(/\.edf$/i.test(f.name) ? readEDF(await f.arrayBuffer()) : readCSV(await f.text(), +$("#rate").value));
      if (P[0].ev) { const c = {}; P.forEach(p => p.ev.forEach(q => { c[q[1]] = (c[q[1]] || 0) + 1; })); const two = c.T1 && c.T2 ? ["T1", "T2"] : Object.keys(c).filter(q => q !== "T0").sort((a, b) => c[b] - c[a]).slice(0, 2).sort(); if (two.length < 2) throw Error("The file has fewer than two kinds of event."); classes = two.map(q => "event " + q); P.forEach(p => { const e = p.ev.filter(q => two.includes(q[1])); p.cues = e.map(q => q[0]); p.labels = e.map(q => 1 + two.indexOf(q[1])); }); }
      if (P.some(p => p.fs !== P[0].fs || p.names.join() !== P[0].names.join())) throw Error("The files have different electrodes or sampling rates.");
      const fs = P[0].fs; if (!Number.isInteger(fs) || fs < 100 || fs > 1000) throw Error("Please enter the sampling rate, a whole number from 100 to 1000 Hz.");
      P.forEach(p => { const use = p.ev ? p.names.map((_, i) => i) : TrustCheck.choose(p.names).index; p.X = use.map(i => { let q = 0; return Float64Array.from(p.X[i], v => (Number.isFinite(v) ? (q = v) : q)); }); p.names = use.map(i => p.names[i]); });
      const r = join(P), k = Math.round(r.cues.length * 2 / 3), few = v => [1, 2].some(q => r.labels.slice(0, k).filter(w => w === q).length < v); if (r.names.length < 2) throw Error("At least two electrodes are needed.");
      if (r.cues.length - k < 4 || few(5)) throw Error(`Only ${r.cues.length} usable attempts were found. At least five of each kind are needed for calibration, and four more for the test.`);
      take(Object.assign(r, { title: files.length > 1 ? files.length + " files" : files[0].name, classes, own: true, from: Math.min(r.cues[k] - fs, Math.max(r.cues[k - 1] + 4 * fs, r.cues[k] - 4 * fs)) }));
    } catch (e) { say(e.message, true); }
  }

  /* ---------- learn ---------- */
  function take(r) {
    rec = r; playing = false; run = null; mod = null; const mine = ++ticket, k = r.cues.filter(c => c + 4 * r.fs < r.from).length; r.learn = k;
    const job = { data: r.X.map(x => x.slice(0, r.from)), fs: r.fs, cues: r.cues.slice(0, k), labels: r.labels.slice(0, k) }, t0 = performance.now();
    $("#live").hidden = false; $("#live").classList.remove("on"); $("#play").disabled = $("#reset").disabled = true; $("#report").hidden = true; say(`Calibrating on the first ${k} attempts of ${r.title}.`);
    const done = m => { if (mine !== ticket) return; if (m.error) return say("The decoder could not be calibrated on this recording: " + m.error, true); mod = m; mod.ms = performance.now() - t0; ready(); };
    try {
      const w = new Worker(URL.createObjectURL(new Blob([window.TSGCEWD.source + ";" + L.source + ";onmessage=e=>{let r;try{r=self.TSGLive.calibrate(e.data)}catch(x){r={error:x.message}}postMessage(r)}"], { type: "text/javascript" })));
      w.onmessage = e => { w.terminate(); done(e.data); }; w.onerror = () => { w.terminate(); done(L.calibrate(job)); }; w.postMessage(job);
    } catch (e) { setTimeout(() => done(L.calibrate(job)), 30); }
  }
  function ready() {
    const m = mod, r = rec, f = v => v.toFixed(0), b = m.bounds.slice(0, -1); b[0] = 4;
    run = { s: L.stream(m, r.X.map(x => x[r.from])), at: r.from, z: r.X.map(() => new Float64Array(4)), view: r.X.map(() => new Float64Array(SPAN * r.fs)), score: [], time: [], trials: r.cues.map((c, i) => ({ c, y: r.labels[i] })).slice(r.learn), next: 0, over: false };
    let v = 0, n = 0; r.X.forEach(x => { const y = L.iir(m.f, x.slice(0, Math.min(r.from, 60 * r.fs)), new Float64Array(4)); for (let i = r.fs; i < y.length; i += 7) { v += y[i] * y[i]; n++; } }); run.sd = Math.sqrt(v / n) || 1;
    const weak = m.on >= 5; $("#live").classList.toggle("on", weak); $("#lamp").textContent = m.fallback ? "Default partition" : "Data-driven partition";
    $("#lamp-why").textContent = `Default used in ${m.on} of 10 resampling checks, each with a different part of the calibration data.${weak ? " Inspect this recording before relying on its decoder." : ""}`;
    $("#bands").textContent = `The decoder uses ${m.h.length} frequency bands: ${b.slice(0, -1).map((q, i) => `${f(q)} to ${f(b[i + 1])} Hz`).join(", ")}.`;
    $("#edge").textContent = m.fallback ? "Dashed boundaries come from the default rule, because fewer than two peaks passed the test." : "Solid boundaries were set by the data."; $("#one").textContent = cap(r.classes[0]); $("#two").textContent = cap(r.classes[1]); $("#wait").textContent = `${(3.5 + m.delay / r.fs).toFixed(1)} s`; $("#trials").innerHTML = run.trials.map((_, i) => `<li><span class="sr">Attempt ${i + 1}, waiting</span></li>`).join("");
    $("#play").disabled = $("#reset").disabled = false; $("#play").textContent = "Start"; say(`Calibrated on ${r.learn} attempts in ${(m.ms / 1000).toFixed(1)} s. The next ${run.trials.length} attempts are new to the decoder.`); panel(); curve(); draw();
    if (!r.own || r.auto) go(true);
  }

  /* ---------- play ---------- */
  function go(v) { playing = v && !!run && !run.over; $("#play").textContent = playing ? "Pause" : run && run.over ? "Play again" : run && run.at > rec.from ? "Continue" : "Start"; if (playing) { before = 0; if (!api.manual) requestAnimationFrame(frame); } }
  function frame(t) { if (!playing || api.manual) return; if (before) tick(Math.min(0.25, (t - before) / 1000) * speed); before = t; if (playing) requestAnimationFrame(frame); }
  function tick(sec) {
    if (!run || run.over) return; const fs = rec.fs, step = Math.round(L.STEP * fs); run.owe = (run.owe || 0) + sec * fs;
    while (run.owe >= 1 && !run.over) {   /* never more than one step at a time, as in a live system */
      const k = Math.min(Math.floor(run.owe), step - (run.at - rec.from) % step, rec.n - run.at); if (k <= 0) { finish(); break; }
      const chunk = rec.X.map(x => x.slice(run.at, run.at + k)), t0 = performance.now(), out = run.s.push(chunk); if (out.length) run.time.push(performance.now() - t0);
      chunk.forEach((x, c) => { const w = run.view[c], y = L.iir(mod.f, x.map(q => q - rec.X[c][rec.from]), run.z[c]); w.copyWithin(0, k); w.set(y, w.length - k); });
      run.at += k; run.owe -= k; out.forEach(q => { run.score.push({ at: run.at, s: q.score }); const tr = run.trials[run.next]; if (tr && run.at >= tr.c + 3.5 * fs + mod.delay) { tr.s = q.score; tr.h = q.score > 0 ? 2 : 1; tr.at = run.at; run.next++; mark(run.next - 1); if (run.next === run.trials.length) run.stop = run.at + 2 * fs; } });
      if (run.stop && run.at >= run.stop) { finish(); break; }
    }
    panel(); draw();
  }
  function mark(i) {
    const t = run.trials[i], ok = t.h === t.y, li = $("#trials").children[i]; li.className = ok ? "ok" : "no"; li.innerHTML = `<span aria-hidden="true">${ok ? "✓" : "✗"}</span><span class="sr">Attempt ${i + 1}: ${ok ? "correct" : "incorrect"}</span>`;
    $("#heard").textContent = `Attempt ${i + 1}. Instruction: ${rec.classes[t.y - 1]}. Decoder: ${rec.classes[t.h - 1]}. ${ok ? "Correct." : "Incorrect."}`;
  }
  const right = () => run.trials.filter(t => t.h && t.h === t.y).length, median = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
  function panel() {
    const fs = rec.fs, now = run.at, tr = run.trials.filter(t => now >= t.c && now < t.c + 6.5 * fs).pop(), last = run.score[run.score.length - 1], live = tr && now > tr.c + (0.5 + L.LONG * 0.5) * fs, sc = tr && tr.h ? tr.s : live && last ? last.s : 0, p = 1 / (1 + Math.exp(-sc));
    $("#asked").textContent = tr ? cap(rec.classes[tr.y - 1]) : "Rest"; $("#says").textContent = !tr ? "–" : tr.h ? cap(rec.classes[tr.h - 1]) : "Listening"; $("#verdict").textContent = tr && tr.h ? (tr.h === tr.y ? "✓ Correct" : "✗ Incorrect") : "";
    light(!tr ? -1 : tr.h ? 2 : live ? 1 : 0); $("#needle").style.left = (6 + 88 * p).toFixed(1) + "%"; $("#needle").classList.toggle("off", !sc); $("#score").textContent = run.next ? `${right()} of ${run.next}` : "–"; $("#ms").textContent = run.time.length ? `${Math.max(0.1, median(run.time.slice(-60))).toFixed(1)} ms` : "–";
  }
  function fit(c) { const d = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; }
  function draw() {
    if (!run) return; const [g, w, h] = fit($("#eeg")), fs = rec.fs, C = rec.X.length, left = 44, top = 34, W = w - left - 6, X = s => left + (s - run.at + SPAN * fs) / (SPAN * fs) * W, ink = css("--ink"), ink2 = css("--ink2"), line = css("--line"), row = (h - top - 26) / C; g.font = '600 15px "Source Sans",system-ui,sans-serif'; g.textBaseline = "middle";
    run.trials.forEach(t => { const a = Math.max(left, X(t.c)), b = Math.min(left + W, X(t.c + 4 * fs)); if (b <= a || t.c > run.at) return; g.fillStyle = css("--faint"); g.fillRect(a, top - 26, b - a, h - top); g.fillStyle = ink; g.save(); g.beginPath(); g.rect(a, 0, b - a, h); g.clip(); g.fillText("Imagine: " + rec.classes[t.y - 1], a + 8, top - 12); g.restore(); });
    g.lineWidth = 1.4; g.lineJoin = "round"; const px = Math.max(1, Math.floor(SPAN * fs / W / 2)), seen = Math.max(0, SPAN * fs - (run.at - rec.from));
    run.view.forEach((v, c) => { const y = top + row * (c + 0.5); g.fillStyle = ink2; g.fillText(rec.names[c].slice(0, 5), 2, y); g.strokeStyle = ink; g.globalAlpha = 0.85; g.beginPath(); let pen = false; for (let i = seen; i < v.length; i += px) { const a = left + i / v.length * W, b = y - Math.max(-0.62, Math.min(0.62, v[i] / run.sd / 8)) * row; pen ? g.lineTo(a, b) : g.moveTo(a, b); pen = true; } g.stroke(); g.globalAlpha = 1; });
    run.trials.forEach(t => { if (t.at && X(t.at) > left) { const a = X(t.at); g.strokeStyle = ink; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(a, top - 4); g.lineTo(a, h - 24); g.stroke(); g.setLineDash([]); g.fillStyle = ink; g.textAlign = a > w - 60 ? "right" : "center"; g.fillText("decision", a > w - 60 ? w - 4 : a, h - 10); g.textAlign = "left"; } });
    g.strokeStyle = line; g.beginPath(); g.moveTo(left, h - 24); g.lineTo(left + W, h - 24); g.stroke(); if (!run.trials.some(t => t.at && X(t.at) > left && X(t.at) < left + 110)) { g.fillStyle = ink2; g.font = '400 14px "Source Sans",system-ui,sans-serif'; g.fillText(SPAN + " seconds", left, h - 10); }
  }
  function curve() {
    const el = $("#evidence"), w = Math.max(240, el.clientWidth), h = 190, y0 = h - 32, m = mod, X = v => 6 + (v - 4) / 36 * (w - 12), Y = v => y0 - v * (y0 - 14), col = m.on >= 5 ? "var(--orange)" : "var(--blue)", d = m.freq.map((v, i) => (i ? "L" : "M") + X(v).toFixed(1) + " " + Y(m.evidence[i]).toFixed(1)).join("");
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}L${X(m.freq[m.freq.length - 1])} ${y0}L${X(m.freq[0])} ${y0}Z" fill="${col}" opacity=".18"/><path d="${d}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>${m.bounds.slice(1, -2).map(b => `<path d="M${X(b)} 8V${y0}" stroke="${col}" stroke-width="2.5" ${m.fallback ? 'stroke-dasharray="7 4"' : ""}/>`).join("")}<path d="M6 ${y0}H${w - 6}" stroke="currentColor" opacity=".4"/>${[4, 10, 20, 30, 40].map(v => `<text x="${X(v)}" y="${h - 10}" text-anchor="${v === 4 ? "start" : v === 40 ? "end" : "middle"}">${v}${v === 40 ? " Hz" : ""}</text>`).join("")}</svg>`;
  }

  /* ---------- report ---------- */
  function finish() {
    run.over = true; go(false); const n = run.next, k = right(), m = mod, r = rec, f1 = v => v.toFixed(1), T = run.time.slice().sort((a, b) => a - b), done = run.trials.filter(t => t.h), per = [1, 2].map(y => { const q = done.filter(t => t.y === y); return { name: r.classes[y - 1], correct: q.filter(t => t.h === y).length, attempts: q.length }; }), mid = Math.max(0.1, T[T.length >> 1]), wait = 3.5 + m.delay / r.fs, inner = m.bounds.slice(1, -2);
    say(`Finished. ${k} of ${n} attempts were decoded correctly.`);
    const rows = [["Recording", `${r.title}. ${r.names.length} electrodes (${r.names.join(", ")}), ${r.fs} samples a second.`], ["Preparation", "Causal 4–40 Hz filters that use past samples only."], ["Calibration", `${r.learn} attempts from the first part, in ${f1(m.ms / 1000)} s.`], ["Partition", `${m.fallback ? "Default partition" : "Data-driven partition"}. Centres at ${m.centres.map(f1).join(", ")} Hz, boundaries at ${inner.map(f1).join(", ") || "none"} Hz.`], ["Resampling checks", `Default used in ${m.on} of 10 checks. This describes how the bands were set. It is not a measure of confidence in the decisions.`], ["Decisions", `${k} of ${n} correct (${per.map(q => `${q.name}: ${q.correct} of ${q.attempts}`).join(", ")}). Chance is about half.`], ["Timing", `One update every 0.1 s. Computation took ${f1(mid)} ms (median) and ${f1(T[T.length - 1])} ms at most on this device. A decision needs ${f1(wait)} s from the cue.`]];
    const note = "This was a replay of a recording. It is research software and not a medical device.", out = $("#report"); out.hidden = false;
    const data = { report: "TS-GC-EWD Real-Time EEG Decoder", software_version: "1.1", candidate_scaling: "relative", created: new Date().toISOString(), recording: r.title, electrodes: r.names, sampling_rate_hz: r.fs, preprocessing: "Causal 4-40 Hz filters, past samples only", calibration: { attempts: r.learn, seconds: +(m.ms / 1000).toFixed(3) }, partition: { origin: m.fallback ? "default" : "data-driven", centres_hz: m.centres, boundaries_hz: inner, resampling_checks: 10, default_used: m.on },
      classification: { correct: k, attempts: n, by_class: per, chance: .5 }, timing: { update_interval_ms: 100, median_computation_ms: +mid.toFixed(2), longest_computation_ms: +T[T.length - 1].toFixed(2), cue_to_decision_s: +wait.toFixed(2) }, decisions: done.map((t, i) => ({ attempt: i + 1, cue_s: +(t.c / r.fs).toFixed(3), decision_s: +(t.at / r.fs).toFixed(3), instruction: r.classes[t.y - 1], decoder: r.classes[t.h - 1], score: +t.s.toFixed(4), correct: t.h === t.y })), evidence_curve: { frequency_hz: Array.from(m.freq), evidence: Array.from(m.evidence, v => +v.toFixed(5)) }, note };
    api.last = data;
    out.innerHTML = `<h2 style="font-size:1.4rem">Decoding report</h2><ul class="three3"><li><b>Where the bands came from</b>${m.fallback ? "A default rule set them." : "The calibration data set them."}</li><li><b>How stable they are</b>Default used in ${m.on} of 10 resampling checks.</li><li><b>Decisions</b>${k} of ${n} correct. Chance is about half.</li></ul><p class="small" style="margin:.4rem 0 1rem">The first two lines describe the signal. They are not a measure of decoding confidence or clinical safety.</p><dl class="answers">${rows.map(q => `<div><dt>${q[0]}</dt><dd>${esc(q[1])}</dd></div>`).join("")}</dl><p class="small">${note} Software version 1.1.</p><div class="actions"><button class="btn" type="button" id="save">Save as text</button><button class="btn" type="button" id="table">Save decisions as CSV</button><button class="btn" type="button" id="json">Save as JSON</button></div>`;
    const put = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    $("#save").addEventListener("click", () => put("live-decoder-report.txt", ["REAL-TIME EEG DECODER REPORT", "TS-GC-EWD project, University of Essex and Lanzhou Jiaotong University", "Software version 1.1, " + data.created, ""].concat(rows.map(q => q[0].toUpperCase() + "\r\n  " + q[1]), ["", note]).join("\r\n"), "text/plain"));
    $("#table").addEventListener("click", () => put("live-decoder-decisions.csv", ["attempt,cue_s,decision_s,instruction,decoder,score,correct"].concat(data.decisions.map(t => [t.attempt, t.cue_s, t.decision_s, t.instruction, t.decoder, t.score, t.correct ? 1 : 0].join(","))).join("\r\n"), "text/csv"));
    $("#json").addEventListener("click", () => put("live-decoder-report.json", JSON.stringify(data, null, 1), "application/json"));
  }

  /* ---------- page ---------- */
  function person(i) { const use = () => take(builtin(window.TSGLiveData[i])); $("#live").scrollIntoView({ block: "start" }); if (window.TSGLiveData) return use(); say("Loading the recording."); const s = document.createElement("script"); s.src = "assets/js/live-data.js"; s.onload = use; s.onerror = () => say("The recording could not be loaded.", true); document.head.append(s); }
  document.querySelectorAll("[data-person]").forEach(b => b.addEventListener("click", () => { document.querySelectorAll("[data-person]").forEach(q => q.setAttribute("aria-pressed", q === b)); person(+b.dataset.person); }));
  $("#file").addEventListener("change", () => { document.querySelectorAll("[data-person]").forEach(q => q.setAttribute("aria-pressed", false)); load($("#file").files); });
  $("#play").addEventListener("click", () => { if (run && run.over) { $("#report").hidden = true; const a = rec.auto; rec.auto = true; ready(); rec.auto = a; } else go(!playing); });
  $("#reset").addEventListener("click", () => { if (!run) return; go(false); $("#report").hidden = true; const o = [rec.own, rec.auto]; rec.own = true; rec.auto = false; ready(); [rec.own, rec.auto] = o; $("#play").focus(); });
  document.querySelectorAll("[data-speed]").forEach(b => b.addEventListener("click", () => { speed = +b.dataset.speed; document.querySelectorAll("[data-speed]").forEach(q => q.setAttribute("aria-pressed", q === b)); }));
  $("#example").addEventListener("click", () => { const r = rec; if (!r) return; const m = new Uint8Array(r.n); r.cues.forEach((c, i) => { m[c] = r.labels[i]; }); const rows = [r.names.concat("cue").join(",")]; for (let i = 0; i < r.n; i++) rows.push(r.X.map(x => +x[i].toFixed(2)).concat(m[i]).join(",")); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })); a.download = `example-recording-${r.fs}Hz.csv`; a.click(); });
  let w = innerWidth; addEventListener("resize", () => { if (mod && run) { if (innerWidth !== w) { w = innerWidth; curve(); } draw(); } });
  const api = window.LiveApp = { manual: false, tick, readEDF, load, person, get state() { return { rec, mod, run, playing }; } };
})();
