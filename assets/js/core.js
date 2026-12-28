/* Shared by every page: drawing helpers, tooltips, menu, tabs, status marks. No library is needed.
 * A chart is a function of its width. It is drawn again when the width changes, so text keeps its size. */
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const C = { ink: "var(--ink)", ink2: "var(--ink2)", ink3: "var(--ink3)", line: "var(--line)", blue: "var(--blue)", orange: "var(--orange)", grey: "var(--grey)", cyan: "var(--cyan)", violet: "var(--violet)", panel: "var(--panel)", raise: "var(--raise)", faint: "var(--faint)" };
  const KIND = [["power", "var(--ink3)", "1 0"], ["concentration", "var(--violet)", "6 3"], ["stability", "var(--cyan)", "2 3"]];   /* colour and dash pattern */
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), n1 = v => (Math.round(v * 100) / 100).toString(), minus = s => String(s).replace("-", "−"), signed = (v, d) => (v > 0 ? "+" : "") + minus(v.toFixed(d));
  const median = a => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }, average = a => a.reduce((x, y) => x + y, 0) / a.length;
  const scale = (a, b, p, q) => v => p + (v - a) / (b - a) * (q - p), range = (a, b, s) => { const o = []; for (let v = a; v <= b + 1e-9; v += s) o.push(v); return o; };
  const line = (x1, y1, x2, y2, col, w, more) => `<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}" style="stroke:${col};stroke-width:${w || 1}" ${more || ""}/>`;
  const text = (x, y, s, anchor, cls, more) => `<text x="${n1(x)}" y="${n1(y)}" text-anchor="${anchor || "start"}" class="${cls || ""}" ${more || ""}>${esc(s)}</text>`;
  const dot = (x, y, r, col, more) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" style="fill:${col}" ${more || ""}/>`;
  const rect = (x, y, w, h, col, more) => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(0, w))}" height="${n1(h)}" style="fill:${col}" ${more || ""}/>`;
  const tip = s => `data-tip="${esc(s)}"`;
  const pathOf = (xs, ys, X, Y) => { let d = ""; for (let i = 0; i < xs.length; i++) d += (i ? "L" : "M") + n1(X(xs[i])) + " " + n1(Y(ys[i])); return d; };
  const curve = (xs, ys, X, Y, col, w, more) => `<path d="${pathOf(xs, ys, X, Y)}" style="fill:none;stroke:${col};stroke-width:${w || 2};stroke-linejoin:round" ${more || ""}/>`;
  const area = (xs, ys, X, Y, y0, col, op) => `<path d="${pathOf(xs, ys, X, Y)}L${n1(X(xs[xs.length - 1]))} ${n1(y0)}L${n1(X(xs[0]))} ${n1(y0)}Z" style="fill:${col};opacity:${op}"/>`;
  /* text broken into lines of at most n characters */
  const wrap = (s, n) => { const o = [""]; s.split(" ").forEach(w => { const k = o.length - 1; if ((o[k] + " " + w).trim().length > n && o[k]) o.push(w); else o[k] = (o[k] + " " + w).trim(); }); return o; };
  const block = (x, y, s, n, anchor, cls, lead) => wrap(s, n).map((t, i) => text(x, y + i * (lead || 20), t, anchor, cls)).join("");
  const arrow = (x1, y1, x2, y2, col, w, more) => { const a = Math.atan2(y2 - y1, x2 - x1), p = q => `${n1(x2 - 8 * Math.cos(a + q))} ${n1(y2 - 8 * Math.sin(a + q))}`; return line(x1, y1, x2, y2, col || C.ink3, w || 1.6, more) + `<path d="M${p(.5)}L${n1(x2)} ${n1(y2)}L${p(-.5)}" style="fill:none;stroke:${col || C.ink3};stroke-width:${w || 1.6}"/>`; };

  const drawn = new Map(), watcher = new ResizeObserver(list => requestAnimationFrame(() => list.forEach(e => { const c = drawn.get(e.target); if (c && Math.abs(c.w - e.contentRect.width) > 1) paint(e.target); })));
  function paint(el) {
    const c = drawn.get(el); if (!c) return; const s = getComputedStyle(el); c.w = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); if (!(c.w > 0)) return;
    const w = Math.max(c.w, 230), o = c.draw(w), old = $("svg", el); if (old) old.remove();
    el.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 ${w} ${n1(o.h)}" aria-hidden="true" focusable="false">${o.svg}</svg>`); c.read = o.read;
  }
  function chart(el, draw) { if (!el) return; const old = drawn.get(el); drawn.set(el, { draw, w: 0 }); paint(el); if (!old) watcher.observe(el); }

  function bubble(el, words, x, y) {
    let b = $(".tip", el); if (!b) { b = document.createElement("div"); b.className = "tip"; el.appendChild(b); }
    b.textContent = words; b.style.opacity = 1; const w = el.clientWidth, bw = b.offsetWidth; b.style.left = Math.max(0, Math.min(w - bw, x - bw / 2)) + "px"; b.style.top = Math.max(-30, y - b.offsetHeight - 12) + "px";
  }
  document.addEventListener("pointermove", e => {
    const el = e.target.closest && e.target.closest(".chart"); $$(".tip").forEach(b => { if (b.parentNode !== el) b.style.opacity = 0; }); if (!el) return;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, m = e.target.closest("[data-tip]"), c = drawn.get(el), s = m ? m.dataset.tip : c && c.read ? c.read(x, y) : "";
    if (s) bubble(el, s, x, y); else { const b = $(".tip", el); if (b) b.style.opacity = 0; }
  });

  function hzAxis(X, y, lo, hi, step, label) {
    let s = line(X(lo), y, X(hi), y, C.ink3, 1); range(Math.ceil(lo / step) * step, hi, step).forEach(v => { s += line(X(v), y, X(v), y + 5, C.ink3, 1) + text(X(v), y + 20, v, v === hi ? "end" : "middle"); });
    return s + (label === false ? "" : text(X(hi), y + 40, "frequency (Hz)", "end"));
  }

  /* Evidence against frequency, with centres and boundaries. */
  function evidencePlot(o) {
    return w => {
      const L = 8, R = w - 8, top = o.top || 42, H = o.h || 230, y0 = H - (o.axis === false ? 6 : 46), X = scale(4, 40, L, R), Y = scale(0, 1, y0, top), col = o.fallback ? C.orange : C.blue; let s = "";
      if (o.parts) KIND.forEach(k => { if (o.parts[k[0]]) s += curve(o.f, o.parts[k[0]], X, Y, k[1], 2, `stroke-dasharray="${k[2]}"`); });
      if (o.q) s += (o.fill === false ? "" : area(o.f, o.q, X, Y, y0, col, .16)) + curve(o.f, o.q, X, Y, C.ink, 2.5);
      (o.truth || []).forEach(t => { s += `<path d="M${n1(X(t.hz))} ${y0 + 1}l-5 7h10z" style="fill:${t.bad ? C.orange : C.grey}" ${tip(t.name)}/>`; });
      (o.fixed || []).forEach(b => { s += line(X(b), top - 14, X(b), y0, C.grey, 2, 'stroke-dasharray="3 4"'); });
      (o.bounds || []).forEach((b, i) => {
        s += line(X(b), top - 30, X(b), y0, col, 3, o.fallback ? 'stroke-dasharray="7 4"' : "");
        if (i === 0 || o.bounds.length < 3) { const left = X(b) > w * .62; s += text(X(b) + (left ? -8 : 8), top - 18, `boundary ${b.toFixed(o.digits || 1)} Hz`, left ? "end" : "start", "t b"); }
      });
      (o.centres || []).forEach(c => { let j = 0; o.f.forEach((v, i) => { if (Math.abs(v - c) < Math.abs(o.f[j] - c)) j = i; }); s += `<circle cx="${n1(X(c))}" cy="${n1(Y(o.q[j]))}" r="5.5" style="fill:${o.fallback ? "var(--paper)" : col};stroke:${col};stroke-width:2.5" ${tip(`${o.fallback ? "Centre used" : "Peak found"}: ${c.toFixed(1)} Hz`)}/>`; });
      s += o.axis === false ? line(L, y0, R, y0, C.line, 1) : hzAxis(X, y0, 4, 40, w < 420 ? 10 : 5);
      return { h: H, svg: s, read: x => { const hz = 4 + (x - L) / (R - L) * 36; if (hz < 4 || hz > 40 || !o.q) return ""; let j = 0; o.f.forEach((v, i) => { if (Math.abs(v - hz) < Math.abs(o.f[j] - hz)) j = i; }); return `${o.f[j].toFixed(1)} Hz: evidence ${o.q[j].toFixed(2)}`; } };
    };
  }

  window.TSG = { $, $$, C, KIND, esc, n1, minus, signed, median, average, scale, range, line, text, dot, rect, tip, pathOf, curve, area, wrap, block, arrow, chart, paint, hzAxis, evidencePlot };

  /* ---------- page behaviour ---------- */
  const menu = $(".menu"), nav = $("#nav"), toggle = o => { nav.classList.toggle("open", o); menu.setAttribute("aria-expanded", o); };
  if (menu && nav) {
    menu.addEventListener("click", () => toggle(!nav.classList.contains("open"))); nav.addEventListener("click", e => { if (e.target.closest("a")) toggle(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && nav.classList.contains("open")) { toggle(false); menu.focus(); } });
  }
  $$('[role="tablist"]').forEach(list => {
    const tabs = $$('[role="tab"]', list), pick = i => tabs.forEach((t, k) => { t.setAttribute("aria-selected", k === i); t.tabIndex = k === i ? 0 : -1; $("#" + t.getAttribute("aria-controls")).hidden = k !== i; });
    tabs.forEach((t, i) => { t.addEventListener("click", () => pick(i)); t.addEventListener("keydown", e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key], j = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : k ? (i + k + tabs.length) % tabs.length : -1; if (j < 0) return; e.preventDefault(); pick(j); tabs[j].focus(); }); });
    /* a link to a tab panel, or to something in it, opens that tab */
    const byHash = () => { const el = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (!el) return; const i = tabs.findIndex(t => $("#" + t.getAttribute("aria-controls")).contains(el)); if (i >= 0) { pick(i); el.scrollIntoView(); } };
    addEventListener("hashchange", byHash); byHash();
  });
  const subs = $$('.sub a[href^="#"]');
  if (subs.length) { const spy = new IntersectionObserver(l => l.forEach(e => { const a = subs.find(q => q.getAttribute("href") === "#" + e.target.id); if (a) { if (e.isIntersecting) { subs.forEach(q => q.removeAttribute("aria-current")); a.setAttribute("aria-current", "true"); const box = a.parentNode; if (box.scrollWidth > box.clientWidth) box.scrollLeft = a.offsetLeft - 40; } else { a.removeAttribute("aria-current"); if (scrollY < innerHeight / 2 && !subs.some(q => q.hasAttribute("aria-current"))) a.parentNode.scrollLeft = 0; } } }), { rootMargin: "-45% 0px -50% 0px" }); $$("main > section[id]").forEach(s => spy.observe(s)); }

  const ICON = { done: '<circle cx="8" cy="8" r="8" fill="var(--blue)"/><path d="M4.4 8.3l2.5 2.4 4.7-5" fill="none" stroke="var(--paper)" stroke-width="2"/>', part: '<circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 1a7 7 0 0 1 0 14z" fill="currentColor"/>', now: '<circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="8" r="2.6" fill="currentColor"/>', change: '<path d="M2 5h10M9 2l3 3-3 3M14 11H4M7 8l-3 3 3 3" fill="none" stroke="currentColor" stroke-width="1.8"/>', plan: '<circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2.5"/>' };
  $$("[data-s]").forEach(c => { c.innerHTML = `<span class="st"><svg viewBox="0 0 16 16" aria-hidden="true">${ICON[c.dataset.s]}</svg>${c.textContent}</span>`; });
  /* On a phone each row of a table becomes a block. The roles keep the table readable for screen readers. */
  $$("main table").forEach(t => {
    const H = $$("thead th", t).map(h => h.textContent.trim()); if (H.length < 3) return;
    if (!t.classList.contains("stack")) { t.classList.add("stack"); if (H.length > 4) t.classList.add("pairs"); $$("tbody tr", t).forEach(r => Array.from(r.children).forEach((c, i) => { if (i) c.dataset.h = H[i]; })); }
    t.setAttribute("role", "table"); $$("thead,tbody", t).forEach(e => e.setAttribute("role", "rowgroup")); $$("tr", t).forEach(e => e.setAttribute("role", "row")); $$("td", t).forEach(e => e.setAttribute("role", "cell")); $$("thead th", t).forEach(e => e.setAttribute("role", "columnheader")); $$("tbody th", t).forEach(e => e.setAttribute("role", "rowheader"));
  });
  /* an address that points into a closed fold opens it */
  const unfold = () => {
    let el = null; try { el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* not a valid address */ }
    let d = el && el.closest("details"), any = false;
    while (d) { any = any || !d.open; d.open = true; d = d.parentElement.closest("details"); }
    if (any) requestAnimationFrame(() => el.scrollIntoView());
  };
  addEventListener("hashchange", unfold); unfold();
  /* copy buttons: data-copy names the element that holds the text */
  $$("[data-copy]").forEach(b => b.addEventListener("click", async () => {
    const s = $("#" + b.dataset.copy).textContent.trim(), say = $("#copied"); let ok = true;
    try { await navigator.clipboard.writeText(s); } catch (e) {
      const t = document.createElement("textarea"); t.value = s; t.style.position = "fixed"; t.style.opacity = 0;
      document.body.append(t); t.select(); ok = document.execCommand("copy"); t.remove(); b.focus();
    }
    if (say) { say.textContent = ok ? "Copied." : "Copying is blocked in this browser. Please select the text."; setTimeout(() => { say.textContent = ""; }, 4000); }
  }));
  document.documentElement.classList.add("ready");
})();
