/* The Signal Integrity Inspector: one continuous EEG recording, analysed on the visitor's own device.
 *
 *   read      text file (columns are sensors, rows are samples) -> numbers
 *   analyse   3-s windows, 100 Hz, 4-40 Hz, then the published method (algorithm.js) on ten random 80% subsets,
 *             and a separate search for narrow peaks. It uses only its argument and TSGCEWD, so it can run in a worker.
 *   page      form, report, download
 */
(function (root) {
  "use strict";
  const MOTOR = ["FC1", "FC2", "C3", "CZ", "C4", "CP1", "CP2"], SETS = [MOTOR, ["C3", "CZ", "C4", "FC3", "FC4", "CP3", "CP4"], ["C3", "CZ", "C4", "F3", "F4", "P3", "P4"]], MOST = 8;

  function read(text) {
    const rows = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(r => r.trim() && !/^[#%]/.test(r)); if (rows.length < 3) throw Error("The file has almost no rows.");
    const sep = [",", ";", "\t"].map(s => [s, rows[1].split(s).length]).sort((a, b) => b[1] - a[1])[0], cut = sep[1] > 1 ? r => r.split(sep[0]) : r => r.trim().split(/\s+/);
    const num = v => { v = v.trim().replace(/^"|"$/g, ""); if (sep[0] !== "," && /^-?\d*,\d+(e|$)/i.test(v)) v = v.replace(",", "."); return v === "" ? NaN : Number(v); };
    let names = cut(rows[0]).map(s => s.trim().replace(/^"|"$/g, "")); const head = names.some(n => !Number.isFinite(num(n))), body = head ? rows.slice(1) : rows;
    if (!head) names = names.map((_, i) => "Sensor " + (i + 1));
    const cols = names.map(() => new Float64Array(body.length)); body.forEach((r, i) => { const v = cut(r); for (let c = 0; c < cols.length; c++) cols[c][i] = c < v.length ? num(v[c]) : NaN; });
    let fs = null; const skip = new Set();
    names.forEach((n, c) => {
      const x = cols[c], step = (x[x.length - 1] - x[0]) / (x.length - 1), even = step > 0 && [1, 2, 3, 10, x.length >> 1].every(i => i < x.length && Math.abs(x[i] - x[0] - i * step) < 0.6 * step);
      if (/^(time|t|sec|seconds|timestamp|ms)\b/i.test(n) && even) { skip.add(c); const f = /ms|milli/i.test(n) || step > 0.5 ? 1000 / step : 1 / step; if (Math.abs(f - Math.round(f)) < 0.05 * Math.max(1, f / 100)) fs = Math.round(f); }
      else if (/^(time|timestamp|sample|index|label|class|marker|trigger|event|stim|status|sti)/i.test(n) || (c === 0 && even && !head)) skip.add(c);
      else if (x.every(v => v === x[0] || Number.isNaN(v))) skip.add(c);
    });
    const keep = names.map((_, c) => c).filter(c => !skip.has(c)); return { names: keep.map(c => names[c]), data: keep.map(c => cols[c]), fs, left: Array.from(skip).map(c => names[c]) };
  }
  const tidy = n => n.toUpperCase().replace(/^EEG[ _-]*/, "").replace(/[ .]/g, "").replace(/-(REF|LE|A1|A2|M1|M2|AVG?)$/, "");
  function choose(names) {
    const up = names.map(tidy), i = SETS.map(s => s.map(m => up.indexOf(m)).filter(k => k >= 0)).find(s => s.length >= 5);
    return i ? { index: i, why: "electrodes over and near the motor areas" } : { index: names.map((_, k) => k).slice(0, MOST), why: names.length > MOST ? `the first ${MOST} electrodes` : "all electrodes" };
  }

  function analyse(p) {   /* p: data (channels > samples), fs, from (earlier rate or 0) */
    const G = TSGCEWD, fs = p.fs, n = Math.min(p.data[0].length, Math.floor(360 * fs)), C = p.data.length, med = a => { const b = Array.from(a).sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
    /* resample and filter through the spectrum: gain of a 4th-order Butterworth band-pass applied forwards and backwards */
    let T = Math.ceil(n / fs) + 2; const smooth = v => { [2, 3, 5].forEach(q => { while (v % q === 0) v /= q; }); return v === 1; }; while (!smooth(T)) T++;
    const N = fs * T, L = 100 * T, w = f => Math.tan(Math.PI * f / 100), a = w(4), b = w(40), gain = f => { if (f <= 0 || f >= 50) return 0; const x = w(f), r = (x * x - a * b) / ((b - a) * x); return 1 / (1 + Math.pow(r, 8)); };
    const X = p.data.map(d => {
      let m = 0, k = 0; for (let i = 0; i < n; i++) if (Number.isFinite(d[i])) { m += d[i]; k++; } m /= k || 1;
      const x = new Float64Array(N); for (let i = 0; i < n; i++) x[i] = Number.isFinite(d[i]) ? d[i] - m : 0;
      const F = G.fft(x, new Float64Array(N)), re = new Float64Array(L), im = new Float64Array(L);
      for (let i = 1; i < 50 * T && i < N / 2; i++) { const g = gain(i / T); re[i] = F[0][i] * g; im[i] = F[1][i] * g; re[L - i] = re[i]; im[L - i] = -im[i]; }
      return G.fft(im, re)[1].map(v => v / N);
    });
    const good = (s, e) => p.data.every(d => { for (let i = Math.floor(s * fs); i < e * fs && i < n; i++) if (!Number.isFinite(d[i])) return false; return true; }), W = [];
    for (let s = .5; s + 3 <= n / fs - .5; s += 3) if (good(s, s + 3)) W.push(X.map(x => { const v = x.slice(Math.round(s * 100), Math.round(s * 100) + 300), m = v.reduce((q, z) => q + z, 0) / 300; return v.map(z => z - m); }));
    if (W.length < 10) return { error: `Only ${W.length} complete ${W.length === 1 ? "window" : "windows"} of three seconds ${W.length === 1 ? "was" : "were"} found. At least 10 are needed, and 40 or more are better.` };
    const all = G.fit(W, 100, 10); let on = 0, seed = 11; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, kept = [];
    for (let r = 0; r < 10; r++) { const o = W.map((_, i) => i); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } const m = G.fit(o.slice(0, Math.max(8, Math.round(.8 * W.length))).map(i => W[i]), 100, 10); on += m.fallback; kept.push(m.boundaries.slice(1, -2)); }
    const first = kept.map(b => b[0]), stable = { modes: kept.filter(b => b.length === all.boundaries.length - 3).length, lo: Math.min(...first), hi: Math.max(...first), near: first.filter(v => Math.abs(v - all.boundaries[1]) <= 2).length };
    /* narrow peaks: median spectrum of 4-s windows, level above the neighbourhood 0.75-3 Hz away */
    const M = 4 * fs, P = p.data.map(d => { const S = []; for (let s = 0; s + M <= n; s += M / 2) { const x = new Float64Array(M); let m = 0, ok = true; for (let i = 0; i < M; i++) { x[i] = d[s + i]; m += x[i]; ok = ok && Number.isFinite(x[i]); } if (!ok) continue; m /= M; for (let i = 0; i < M; i++) x[i] = (x[i] - m) * (.5 - .5 * Math.cos(2 * Math.PI * i / M)); const F = G.fft(x, new Float64Array(M)), z = new Float64Array(180); for (let i = 0; i < 180 && i < M / 2; i++) z[i] = F[0][i] * F[0][i] + F[1][i] * F[1][i]; S.push(z); } return Array.from({ length: 180 }, (_, i) => med(S.map(z => z[i]))); });
    const level = Array.from({ length: 180 }, (_, i) => P.reduce((s, q) => s + 10 * Math.log10(q[i] + 1e-300), 0) / C), hz = level.map((_, i) => i / 4), over = level.map((v, i) => { const k = level.filter((_, j) => j > 0 && Math.abs(hz[j] - hz[i]) >= .75 && Math.abs(hz[j] - hz[i]) <= 3 && hz[j] < Math.min(44, fs / 2)); return v - med(k); }), lines = [];
    for (let i = 16; i <= 160 && hz[i] < fs / 2 - 1; i++) if (over[i] >= 3 && level[i] > level[i - 1] && level[i] >= level[i + 1]) { const q = v => Math.pow(10, v / 10), bg = q(level[i] - over[i]), half = bg + (q(level[i]) - bg) / 2; let l = i, r = i; while (l > 0 && q(level[l]) > half) l--; while (r < 179 && q(level[r]) > half) r++; const lo = hz[l] + (half - q(level[l])) / (q(level[l + 1]) - q(level[l])) / 4, hi = hz[r] - (half - q(level[r])) / (q(level[r - 1]) - q(level[r])) / 4; if (hi - lo <= 1) lines.push({ hz: hz[i], db: over[i] }); }
    lines.sort((x, y) => y.db - x.db); const e = all.evidence.consensus, copy = p.from > fs ? Math.abs(p.from - Math.round(p.from / fs) * fs) : null;
    return { windows: W.length, seconds: n / fs, sensors: C, fallback: on >= 5, on, full: all.fallback, source: all.source, stable, centres: all.centres, bounds: all.boundaries.slice(1, -2), f: all.evidence.f, evidence: e, top: all.evidence.f[e.indexOf(Math.max(...e))], lines: lines.slice(0, 5), copy, match: copy !== null && copy >= 4 && copy <= 40 ? lines.find(l => Math.abs(l.hz - copy) <= .5) || null : null };
  }

  /* simulated recordings for people without a file: two minutes, seven sensors, 256 Hz */
  function sample(kind, level) {   /* level: strength of the added signal, 1 = as in the example */
    const fs = 256, n = fs * 150, data = MOTOR.map(() => new Float64Array(n)); let s = 5; const r = () => (s = s * 48271 % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r());
    data.forEach(d => { let z = 0; for (let i = 0; i < n; i++) { z = .96 * z + g(); d[i] = 2 * z; } });
    [[10.5, [.4, .3, 1, .5, .3, .7, .2], 5], [21, [.3, .5, .3, .5, 1, .2, .7], 4]].forEach(q => { let ph = 0, am = 1, dv = 0; for (let i = 0; i < n; i++) { am = .995 * am + .005 * (1 + 4 * g()); dv = .99 * dv + .15 * g(); ph += 2 * Math.PI * (q[0] + dv) / fs; const v = q[2] * Math.abs(am) * Math.sin(ph); data.forEach((d, c) => { d[i] += q[1][c] * v; }); } });
    if (kind === "fault") data.forEach((d, c) => { const o = [9, -7, 12, 5, -11, 8, -6][c]; for (let i = 0; i < n; i++) d[i] += .75 * (level === undefined ? 1 : level) * o * Math.sin(2 * Math.PI * 24 * i / fs); });
    return { names: ["FC1", "FC2", "C3", "Cz", "C4", "CP1", "CP2"], data, fs, from: kind === "fault" ? 1000 : 0, left: [] };
  }
  root.TrustCheck = { read, choose, analyse, sample, motor: MOTOR };
  if (typeof document === "undefined" || !document.querySelector("#form")) return;

  /* ---------- page ---------- */
  const $ = q => document.querySelector(q), file = $("#file"), rate = $("#rate"), from = $("#from"), say = $("#status"), out = $("#report"), esc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  let rec = null, name = "", ticket = 0;
  const show = (m, bad) => { say.textContent = m; say.classList.toggle("bad", !!bad); };
  function describe() { const c = choose(rec.names); show(`${name}: ${rec.names.length} electrodes, ${rec.data[0].length.toLocaleString("en-GB")} samples. The analysis will use ${c.why}: ${c.index.map(i => rec.names[i]).join(", ")}.${rec.left.length ? " Left out: " + rec.left.join(", ") + "." : ""}`); }
  function take(r, label) { rec = r; name = label; if (r.fs) rate.value = r.fs; from.value = r.from || ""; $("#run").disabled = false; out.hidden = true; describe(); }
  function load(f) {
    if (!f) return; if (f.size > 120e6) return show("This file is larger than 120 MB. Please save a shorter part of the recording.", true);
    show("Reading the file."); f.text().then(t => { const r = read(t); if (r.names.length < 2) throw Error("At least two electrodes are needed. Columns should be electrodes and rows should be samples."); if (r.data.every(d => d.every(Number.isNaN))) throw Error("No numbers were found."); rate.value = ""; take(r, f.name); }).catch(e => { rec = null; $("#run").disabled = true; show(e.message + " Please save the recording as a text file with one column for each electrode.", true); });
  }
  file.addEventListener("change", () => load(file.files[0]));
  const drop = $("#drop"); ["dragover", "dragleave", "drop"].forEach(k => drop.addEventListener(k, e => { e.preventDefault(); drop.classList.toggle("over", k === "dragover"); if (k === "drop") load(e.dataTransfer.files[0]); }));
  document.querySelectorAll("[data-sample]").forEach(b => b.addEventListener("click", () => { file.value = ""; take(sample(b.dataset.sample), { clear: "Two clear rhythms", fault: "Hidden 24 Hz artefact" }[b.dataset.sample] + " (simulated)"); go(); }));
  /* an example file: the simulated recording with the artefact, as a visitor would save it */
  const example = $("#example-file"); if (example) example.addEventListener("click", () => { const r = sample("fault"), n = r.data[0].length, rows = [r.names.join(",")]; for (let i = 0; i < n; i++) rows.push(r.data.map(d => d[i].toFixed(3)).join(",")); put("example-recording-256Hz.csv", rows.join("\n"), "text/csv"); show("Saved: example-recording-256Hz.csv. Choose it above, with 256 as its sampling rate and 1000 as the original rate."); });
  $("#form").addEventListener("submit", e => { e.preventDefault(); go(); });

  function go() {
    const fs = +rate.value, was = +from.value || 0; if (!rec) return show("Choose a file or an example first.", true);
    if (!Number.isInteger(fs) || fs < 100 || fs > 20000) { rate.focus(); return show("Enter the sampling rate of the file as a whole number, 100 Hz or more.", true); }
    let k = fs; for (let q = 2; q <= 61; q++) while (k % q === 0) k /= q; if (k > 1) return show("This sampling rate is not supported. Please convert the file to a common rate such as 250, 256, 500 or 512 Hz.", true);
    const c = choose(rec.names), job = { data: c.index.map(i => rec.data[i]), fs, from: was }, mine = ++ticket, done = r => { if (mine !== ticket) return; $("#run").disabled = false; r.error ? show(r.error, true) : (describe(), report(r, { fs, was, electrodes: c.index.map(i => rec.names[i]) })); };
    $("#run").disabled = true; show("Analysing the recording. This can take up to a minute.");
    try {
      const w = new Worker(URL.createObjectURL(new Blob([root.TSGCEWD.source + ";onmessage=e=>{let r;try{r=(" + analyse.toString() + ")(e.data)}catch(x){r={error:'The check could not be completed: '+x.message}}postMessage(r)}"], { type: "text/javascript" })));
      w.onmessage = e => { w.terminate(); done(e.data); }; w.onerror = () => { w.terminate(); done(analyse(job)); }; w.postMessage(job);
    } catch (e) { setTimeout(() => done(analyse(job)), 30); }
  }

  /* The result has separate parts: origin of the full partition, resampling checks, stability, narrow peaks, file conversion. */
  const VERSION = "1.1", PREP = "Constant offset removed, resampled to 100 Hz, zero-phase 4-40 Hz band-pass, 3 s windows", put = (file, body, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  function report(r, o) {
    const f1 = v => v.toFixed(1), on = r.fallback || !!r.match, list = a => a.map(f1).join(", "), hz = l => l.hz.toFixed(2).replace(/0$/, "");
    const origin = r.full ? "Default partition" : "Data-driven partition", count = `Default used in ${r.on} of 10 resampling checks.`;
    const advice = r.fallback ? "Inspect this recording further before decoding." : r.match ? "Inspect further: a narrow peak matches a known conversion artefact." : "No warning from these checks.";
    const rows = [
      ["Partition of the full recording", (r.full ? "Default partition. Fewer than two separate peaks passed the test when all windows were used, so a rule set the boundaries. " : "Data-driven partition. At least two separate peaks passed the test when all windows were used. ") + `Centres at ${list(r.centres)} Hz, boundaries at ${list(r.bounds)} Hz.${r.full ? "" : " A peak is not proof of a brain rhythm: noise can also give peaks."}`],
      ["Resampling checks", `The default rule was used in ${r.on} of 10 repeats, each with a different 80% of the windows. ${r.fallback ? "This can mean weak evidence, one dominant peak, or an artefact." : "The limit for further inspection is 5."}${r.full !== r.fallback ? " The full recording and most of the repeats disagree, so the evidence is borderline." : ""}`],
      ["Stability of the boundaries", `In the same repeats, the first boundary lay between ${f1(r.stable.lo)} and ${f1(r.stable.hi)} Hz, and within 2 Hz of the full result in ${r.stable.near} of 10. The number of bands was the same in ${r.stable.modes} of 10. A stable boundary can still be caused by an artefact.`],
      ["Narrow spectral peaks", (r.lines.length ? r.lines.map(l => `${hz(l)} Hz, ${f1(l.db)} dB above its surroundings`).join("; ") + ". Very narrow peaks often come from equipment or processing, but some brain rhythms are narrow too." : "None were found.") + ` The strongest evidence of the method is at ${f1(r.top)} Hz.`],
      ["File-conversion artefact", r.copy === null ? "Not tested. Enter the original sampling rate to test this." : r.copy < 4 || r.copy > 40 ? `A conversion from ${o.was} to ${o.fs} Hz would not place a copy between 4 and 40 Hz.` : r.match ? `Possible. A constant voltage converted from ${o.was} to ${o.fs} Hz would appear at ${f1(r.copy)} Hz, and there is a narrow peak at ${f1(r.match.hz)} Hz.` : `A copy would appear at ${f1(r.copy)} Hz. No narrow peak was found there.`]];
    const next = on ? ["Look at the spectrum of each electrode near the frequencies above.", "Check whether the same peak appears in other people. Brain rhythms differ from person to person.", "If the file was converted to a lower rate, return to the original and remove the constant voltage first."] : ["Compare the centres with the rhythms you expect for this person and task.", "Inspect a few more recordings from the same system. An artefact of processing usually repeats at the same frequency."];
    const data = { report: "TS-GC-EWD Signal Integrity Inspector", software_version: VERSION, candidate_scaling: "relative", created: new Date().toISOString(), recording: name, simulated: / \(simulated\)$/.test(name), sampling_rate_hz: o.fs, original_sampling_rate_hz: o.was || null, electrodes: o.electrodes, preprocessing: PREP, windows: r.windows, window_seconds: 3, seconds_read: +r.seconds.toFixed(1),
      full_recording: { partition: r.full ? "default" : "data-driven", rule: r.source, centres_hz: r.centres, boundaries_hz: r.bounds }, resampling: { checks: 10, share_of_windows: .8, default_used: r.on, inspection_threshold: 5, further_inspection: r.fallback }, stability: { first_boundary_lowest_hz: r.stable.lo, first_boundary_highest_hz: r.stable.hi, within_2_hz: r.stable.near, same_number_of_bands: r.stable.modes },
      strongest_evidence_hz: r.top, narrow_peaks: r.lines.map(l => ({ frequency_hz: l.hz, above_surroundings_db: +l.db.toFixed(2) })), conversion: { expected_copy_hz: r.copy, matching_peak_hz: r.match ? r.match.hz : null }, evidence_curve: { frequency_hz: Array.from(r.f), evidence: Array.from(r.evidence, v => +v.toFixed(5)) }, interpretation: advice, note: "Research software, not a medical device. It cannot prove that a signal does or does not come from the brain." };
    out.hidden = false; out.className = "device" + (on ? " on" : "");
    out.innerHTML = `<div class="screen"><div class="lampline"><span class="lampdot" aria-hidden="true"></span><strong>${origin}</strong></div><p style="margin:.3rem 0 0">${advice}</p><ul class="three3"><li><b>Where the bands came from</b>${r.full ? "A default rule set them, because fewer than two peaks passed the test." : "The data set them: at least two peaks passed the test."}</li><li><b>How stable they are</b>${count}</li><li><b>Narrow peaks</b>${r.lines.length ? `${r.lines.length}, the strongest at ${hz(r.lines[0])} Hz${r.match ? ", where the file conversion could have put it" : ""}.` : "None were found."}</li></ul><p class="small" style="margin:.4rem 0 1rem">This describes the signal. It is not a measure of decoding confidence or clinical safety.</p><div class="chart" id="curve" role="img" aria-label="Evidence at each frequency. Strongest at ${f1(r.top)} hertz. Boundaries at ${list(r.bounds)} hertz."></div></div><dl class="answers">${rows.map(q => `<div><dt>${q[0]}</dt><dd>${esc(q[1])}</dd></div>`).join("")}</dl><h3>Next steps</h3><ul class="plain">${next.map(q => `<li>${q}</li>`).join("")}</ul><details><summary>Processing record</summary><div><p>Software version ${VERSION}. Electrodes: ${esc(o.electrodes.join(", "))}. Sampling rate: ${o.fs} Hz${o.was ? `, originally ${o.was} Hz` : ""}. ${PREP}. ${r.windows} windows used.</p><p>These checks cannot prove that a signal does or does not come from the brain.</p></div></details><div class="actions"><button class="btn" type="button" data-save="txt">Save as text</button><button class="btn" type="button" data-save="csv">Save as CSV</button><button class="btn" type="button" data-save="json">Save as JSON</button></div>`;
    root.TSG.chart($("#curve"), root.TSG.evidencePlot({ f: r.f, q: r.evidence, centres: r.centres, bounds: r.bounds, fallback: r.full, H: 300 }));
    const text = () => ["SIGNAL INTEGRITY INSPECTOR: REPORT", "TS-GC-EWD project, University of Essex and Lanzhou Jiaotong University", "Software version " + VERSION + ", " + data.created, "", "Recording: " + name, `Sampling rate: ${o.fs} Hz` + (o.was ? `, originally ${o.was} Hz` : ""), "Electrodes: " + o.electrodes.join(", "), "Preparation: " + PREP, `Windows: ${r.windows} of 3 s`, "", "RESULT: " + origin + ". " + count + " " + advice, ""].concat(rows.map(q => q[0].toUpperCase() + "\r\n  " + q[1]), ["", "NEXT STEPS"], next.map(q => "- " + q), ["", data.note]).join("\r\n");
    const cell = v => { v = Array.isArray(v) ? v.map(x => typeof x === "object" ? Object.values(x).join(" Hz ") + " dB" : x).join(" ") : v === null ? "" : String(v); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }, flat = (q, p) => Object.keys(q).flatMap(k => q[k] && typeof q[k] === "object" && !Array.isArray(q[k]) ? flat(q[k], p + k + ".") : [cell(p + k) + "," + cell(q[k])]), csv = () => ["item,value"].concat(flat(data, "")).join("\r\n");
    const SAVE = { txt: () => put("signal-integrity-report.txt", text(), "text/plain"), csv: () => put("signal-integrity-report.csv", csv(), "text/csv"), json: () => put("signal-integrity-report.json", JSON.stringify(data, null, 1), "application/json") };
    out.querySelectorAll("[data-save]").forEach(b => b.addEventListener("click", () => SAVE[b.dataset.save]())); Object.assign(root.TrustCheck, { last: data, text, csv });
    out.setAttribute("tabindex", "-1"); out.focus({ preventScroll: true }); out.scrollIntoView({ block: "start" });
  }
})(typeof window !== "undefined" ? window : globalThis);
