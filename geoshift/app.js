/* GeoShift project page. Every chart is drawn from page-data.js (window.GEOSHIFT), which build_page.py (EXP-057)
   writes from the saved results of the paper. Plain SVG, no libraries. Text from the data is set with textContent. */
(() => {
  "use strict";
  const D = window.GEOSHIFT;
  if (!D) return;

  // ---------------------------------------------------------------- palette and vocabulary
  const FAMS = ["Social", "Hazard", "Health", "Environment"];
  const FAM_COL = { Social: "#1f57a8", Hazard: "#0f948c", Health: "#9d5cc9", Environment: "#bf4a33" };
  const SUB_COL = { "socioeconomic": "#1f57a8", "other social": "#6e9bd8", hazard: "#0f948c", health: "#9d5cc9",
    climate: "#8a2d1f", air: "#bf4a33", terrain: "#d9765a", "land surface": "#e59c82" };
  const SUB_LABEL = { "socioeconomic": "Socioeconomic", "other social": "Other social", hazard: "Hazard",
    health: "Health", climate: "Climate", air: "Air", terrain: "Terrain", "land surface": "Land surface" };
  const SUBS = { Social: ["socioeconomic", "other social"], Hazard: ["hazard"], Health: ["health"],
    Environment: ["climate", "air", "terrain", "land surface"] };
  const SRC_LABEL = { corpus: "County corpus", gee: "Earth Engine", chr: "County Health Rankings" };
  const COV = "#8c8c8c", INK = "#17191d", INK2 = "#454a53", INK3 = "#686d77", RULE = "#e2ded4", GRID = "#ece9e2",
    BAND = "#efece5";
  const NS = "http://www.w3.org/2000/svg";

  // ---------------------------------------------------------------- helpers
  const S = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const H = (tag, attrs, parent, text) => {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) { if (k === "class") e.className = attrs[k]; else e.setAttribute(k, attrs[k]); }
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };
  const T = (parent, x, y, str, attrs) => { const t = S("text", Object.assign({ x, y }, attrs || {}), parent); t.textContent = str; return t; };
  const lin = (d0, d1, r0, r1) => v => r0 + (v - d0) / (d1 - d0) * (r1 - r0);
  const asinhScale = (lw, d0, d1, r0, r1) => {
    const f = v => Math.asinh(v / lw), a = f(d0), b = f(d1);
    return v => r0 + (f(v) - a) / (b - a) * (r1 - r0);
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const median = a => { const b = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); const n = b.length;
    return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : null; };
  const int = v => Math.round(v).toLocaleString("en-US");
  const pct = (v, d = 0) => (v == null ? "–" : (Math.round(v * 100 * 10 ** d) / 10 ** d).toFixed(d).replace("-", "−") + "%");
  const fixed = (v, d) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);  // half away from zero, so 5.55 reads 5.6 as in the paper
  const ratio = v => { if (v == null) return "–"; const a = Math.abs(v); return a >= 10 ? fixed(v, 0) : a >= 1 ? fixed(v, 1) : fixed(v, 2); };
  const signed = v => (v == null ? "–" : (v >= 0 ? "+" : "−") + ratio(Math.abs(v)));
  const hex2rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const rgb2hex = a => "#" + a.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => rgb2hex(hex2rgb(a).map((v, i) => v + (hex2rgb(b)[i] - v) * t));
  const tint = (c, f) => mix(c, "#ffffff", f), shade = (c, f) => mix(c, "#000000", f);
  const ramp = (stops, t) => { t = clamp(t, 0, 1) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)); return mix(stops[i], stops[i + 1], t - i); };
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const shortLabel = (s, n) => { let t = s.replace(/\s*\([^)]*\)/g, "").replace(/:.*$/, "").trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };
  const marker = (parent, kind, x, y, r, fill, stroke, sw) => {
    let e;
    if (kind === "gee") { const h = r * 1.25; e = S("path", { d: `M${x},${y - h}L${x + h * 0.95},${y + h * 0.65}L${x - h * 0.95},${y + h * 0.65}Z` }, parent); }
    else if (kind === "chr") { const h = r * 0.9; e = S("rect", { x: x - h, y: y - h, width: 2 * h, height: 2 * h, rx: 1 }, parent); }
    else e = S("circle", { cx: x, cy: y, r }, parent);
    e.setAttribute("fill", fill); if (stroke) { e.setAttribute("stroke", stroke); e.setAttribute("stroke-width", sw || 1.5); }
    return e;
  };

  // tooltip: values lead, labels follow; keyboard focus shows the same as hover
  const tip = document.getElementById("tip");
  let tipFixed = null;
  const moveTip = e => {
    if (!tip.classList.contains("on")) return;
    let x, y;
    if (e && e.clientX != null && e.type !== "focus" && e.type !== "keydown") { x = e.clientX; y = e.clientY; }
    else if (e && e.target && e.target.getBoundingClientRect) { const r = e.target.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    else return;
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let l = x + pad, t = y + pad;
    if (l + w > innerWidth - 8) l = x - w - pad;
    if (t + h > innerHeight - 8) t = y - h - pad;
    tip.style.left = Math.max(8, l) + "px"; tip.style.top = Math.max(8, t) + "px";
  };
  const showTip = (e, title, rows) => {
    tip.replaceChildren();
    H("div", { class: "tt" }, tip, title);
    for (const r of rows) {
      const d = H("div", { class: "row" }, tip);
      if (r.c) H("i", null, d).style.background = r.c;
      H("b", null, d, r.v);
      d.appendChild(document.createTextNode(" " + r.k));
    }
    tip.classList.add("on"); moveTip(e);
  };
  const hideTip = () => tip.classList.remove("on");
  const bindTip = (el, fn) => {
    el.addEventListener("pointerenter", fn); el.addEventListener("pointermove", moveTip);
    el.addEventListener("pointerleave", hideTip); el.addEventListener("focus", fn); el.addEventListener("blur", hideTip);
  };
  addEventListener("scroll", hideTip, { passive: true });

  // responsive charts: each renders to its container's content width and redraws when that width changes
  const charts = [];
  const contentWidth = el => { const cs = getComputedStyle(el); return Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); };
  const draw = c => { const w = contentWidth(c.el); if (w <= 0) return; c.w = w; c.el.replaceChildren(); c.render(c.el, w); };
  const chart = (id, render) => { const el = document.getElementById(id); if (!el) return null; const c = { el, render, w: 0 }; charts.push(c); draw(c); return c; };
  let raf = 0;
  new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => charts.forEach(c => { if (contentWidth(c.el) !== c.w) draw(c); })); }).observe(document.body);
  const svgFor = (el, w, h, label) => S("svg", { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: "img", "aria-label": label }, el);
  const seg = (id, options, initial, onChange) => {
    const el = document.getElementById(id);
    for (const [key, label] of options) {
      const b = H("button", { type: "button", "aria-pressed": String(key === initial) }, el, label);
      b.addEventListener("click", () => { for (const c of el.children) c.setAttribute("aria-pressed", "false"); b.setAttribute("aria-pressed", "true"); onChange(key); });
    }
  };
  const xAxis = (g, x, ticks, y0, y1, fmt, opts = {}) => {
    const gg = S("g", { class: "grid" }, g);
    for (const t of ticks) {
      S("line", { x1: x(t), x2: x(t), y1: y0, y2: y1, stroke: t === (opts.zero ?? null) ? "#cbc6b8" : GRID }, gg);
      T(g, x(t), y1 + 16, fmt(t), { class: "tick", "text-anchor": "middle" });
    }
  };

  // ---------------------------------------------------------------- stats
  {
    const st = document.getElementById("stats");
    for (const [v, k] of [[int(D.meta.datasets), "datasets, each one outcome with one set of predictors"],
      [D.meta.outcomes, "outcomes: social, hazard, health and environmental"],
      [int(D.meta.pairs), "pairs of states, a model moved from one to the other"],
      ["3", "sources: county corpus, Earth Engine, County Health Rankings"]]) {
      const d = H("div", { class: "stat" }, st); H("b", null, d, String(v)); H("span", null, d, k);
    }
    const b = document.getElementById("built");
    if (b) b.textContent = "Results read " + D.meta.built;
  }

  // ---------------------------------------------------------------- 1. Texas map and the split of one pair
  const stateOf = new Map(D.us.states.map(s => [s.fips, s]));
  let txKey = "precip", txSel = 53;
  const txMapOf = () => D.texas.maps.find(m => m.key === txKey);
  const txRamp = col => [tint(col, 0.93), tint(col, 0.55), col, shade(col, 0.45)];
  const txFill = (col, gap) => ramp(txRamp(col), Math.log(Math.max(gap, 1)) / Math.log(50));
  let txChart, wfChart;
  const selectState = f => { txSel = f; draw(txChart); draw(wfChart); };

  const txMap = (el, w) => {
    const M = txMapOf(), rows = new Map(M.rows.map(r => [r.t, r])), col = FAM_COL[M.family];
    const svg = S("svg", { viewBox: `0 0 ${D.us.w} ${D.us.h}`, role: "img",
      "aria-label": `Map of the contiguous states: error of a Texas model for ${M.label}, relative to its error in Texas` }, el);
    let sel = null, src = null;
    for (const st of D.us.states) {
      const r = rows.get(st.fips), isSrc = st.fips === D.texas.source;
      const p = S("path", { d: st.d, class: "st" + (r ? " hit" : "") + (isSrc ? " src" : ""), fill: isSrc ? "#ffffff" : r ? txFill(col, r.gap) : "#e9e7e2",
        "vector-effect": "non-scaling-stroke" }, svg);
      if (isSrc) src = p;
      if (st.fips === txSel && r) sel = p;
      if (!r) continue;
      p.setAttribute("tabindex", "0");
      p.setAttribute("aria-label", `${st.name}: ${ratio(r.gap)} times the error in Texas`);
      bindTip(p, e => showTip(e, `${st.name} · ${M.label.toLowerCase()}`, [
        { v: "×" + ratio(r.gap), k: "the error in Texas" },
        { v: signed(r.dx), k: "from different conditions", c: COV },
        { v: signed(r.dyx), k: "from changed relationships", c: col }]));
      p.addEventListener("click", () => selectState(st.fips));
      p.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectState(st.fips); } });
    }
    for (const p of [src, sel]) if (p) svg.appendChild(p);
    if (src) {
      const b = src.getBBox(); T(svg, b.x + b.width * 0.47, b.y + b.height * 0.56, "Texas", { "text-anchor": "middle", style: "font-size:22px;font-weight:600;fill:#17191d" }); }
    if (sel) sel.classList.add("sel");
    // legend
    const lg = document.getElementById("txLegend");
    lg.replaceChildren();
    const k = H("span", { class: "k" }, lg);
    const ls = S("svg", { width: 226, height: 30, viewBox: "0 0 226 30", "aria-hidden": "true" }, k);
    const gid = "txg" + txKey, defs = S("defs", null, ls), gr = S("linearGradient", { id: gid }, defs);
    txRamp(col).forEach((c, i, a) => S("stop", { offset: i / (a.length - 1), "stop-color": c }, gr));
    S("rect", { x: 13, y: 2, width: 200, height: 9, rx: 2, fill: `url(#${gid})` }, ls);
    for (const t of [1, 2, 5, 10, 20, 50]) {
      const x = 13 + 200 * Math.log(t) / Math.log(50);
      S("line", { x1: x, x2: x, y1: 11, y2: 14, stroke: INK3 }, ls);
      T(ls, x, 25, (t === 1 ? "≤" : t === 50 ? "≥" : "") + t + "×", { "text-anchor": "middle", style: "font-size:10.5px;fill:#686d77;font-family:Inter,sans-serif" });
    }
    const k2 = H("span", { class: "k" }, lg); H("i", { class: "sq", style: "background:#fff;box-shadow:inset 0 0 0 1.5px #17191d" }, k2); k2.append("Texas, the source");
    const k3 = H("span", { class: "k" }, lg); H("i", { class: "sq", style: "background:#e9e7e2" }, k3); k3.append("fewer than 20 counties");
    const k4 = H("span", { class: "k" }, lg); k4.append(`Median ×${ratio(M.median)} (all pairs of states ×${ratio(M.all_pairs)})`);
  };

  const wf = (el, w) => {
    const M = txMapOf(), r = M.rows.find(q => q.t === txSel), col = FAM_COL[M.family], st = stateOf.get(txSel);
    const title = document.getElementById("wfTitle");
    title.replaceChildren();
    if (!r) { title.textContent = "Select a state on the map."; return; }
    const b = H("b", null, title, `Texas → ${st.name}`);
    title.append(` · ${M.label.toLowerCase()}: the error grows ${ratio(r.gap)}-fold`);
    const short = w < 480;
    const rows = [
      { k: short ? "θ1  in Texas" : "θ1  error in Texas", a: 0, b: 1, c: "#d3cfc6", v: "1" },
      { k: short ? "Δx  conditions" : "Δx  different conditions", a: 1, b: 1 + r.dx, c: COV, v: signed(r.dx) },
      { k: short ? "Δy|x  relationships" : "Δy|x  changed relationships", a: 1 + r.dx, b: 1 + r.dx + r.dyx, c: col, v: signed(r.dyx) }];
    const lab = short ? 122 : 172, vw = 46, rh = 20, gap = 7, top = 4;
    const lo = Math.min(0, ...rows.map(q => Math.min(q.a, q.b))), hi = Math.max(...rows.map(q => Math.max(q.a, q.b)));
    const x = lin(lo, hi, lab, w - vw);
    const hgt = top + rows.length * (rh + gap) + 26;
    const svg = svgFor(el, w, hgt, `Split of the added error, Texas to ${st.name}`);
    rows.forEach((q, i) => {
      const y = top + i * (rh + gap);
      T(svg, 0, y + rh / 2 + 4, q.k, { class: i ? "" : "muted" });
      const x0 = x(Math.min(q.a, q.b)), x1 = x(Math.max(q.a, q.b));
      S("rect", { x: x0, y: y + 3, width: Math.max(2, x1 - x0), height: rh - 6, rx: 2, fill: q.c }, svg);
      if (i) S("line", { x1: x(q.a), x2: x(q.a), y1: y - gap, y2: y + rh - 2, stroke: "#b8b3a6", "stroke-width": 1 }, svg);
      T(svg, Math.max(x0, x1) + 6, y + rh / 2 + 4, q.v, { class: "tick", style: "font-weight:600;fill:#17191d" });
    });
    const yb = top + rows.length * (rh + gap);
    const xt = x(1 + r.dx + r.dyx);
    S("line", { x1: x(0), x2: xt, y1: yb + 2, y2: yb + 2, stroke: INK, "stroke-width": 1.5 }, svg);
    S("line", { x1: xt, x2: xt, y1: yb - 4, y2: yb + 8, stroke: INK, "stroke-width": 1.5 }, svg);
    T(svg, 0, yb + 16, `θ2 error in ${st.abbr}`, { class: "lab", style: "font-size:12px" });
    T(svg, xt, yb + 21, `×${ratio(r.gap)}`, { class: "tick", "text-anchor": "end", style: "font-weight:600;fill:#17191d" });
  };

  seg("txSeg", D.texas.maps.map(m => [m.key, { income: "Income", precip: "Precipitation", temp: "Temperature" }[m.key] || m.label]), txKey, k => {
    txKey = k;
    const M = txMapOf();
    if (!M.rows.some(r => r.t === txSel)) txSel = M.rows.reduce((a, b) => (b.gap > a.gap ? b : a)).t;
    draw(txChart); draw(wfChart);
  });
  txChart = chart("txMap", txMap);
  wfChart = chart("wf", wf);

  // ---------------------------------------------------------------- 2. the two forms, schematic
  const form = (el, w, mode) => {
    const h = 190, m = { l: 26, r: 12, t: 14, b: 26 };
    const svg = svgFor(el, w, h, mode === "x" ? "Schematic: target counties at different conditions on the same relationship" :
      "Schematic: target counties at the same conditions with a different relationship");
    const x = lin(0, 1, m.l, w - m.r), y = lin(0, 1.15, h - m.b, m.t), R = rng(mode === "x" ? 7 : 11);
    const f = v => 0.18 + 0.62 * v, g = v => 0.62 - 0.1 * v;
    S("line", { x1: m.l, x2: w - m.r, y1: h - m.b, y2: h - m.b, stroke: "#cbc6b8" }, svg);
    S("line", { x1: m.l, x2: m.l, y1: m.t, y2: h - m.b, stroke: "#cbc6b8" }, svg);
    T(svg, w - m.r, h - 8, "conditions X →", { class: "muted", "text-anchor": "end" });
    T(svg, 0, 0, "outcome Y →", { class: "muted", transform: `translate(${m.l - 10},${h - m.b}) rotate(-90)` });
    const noise = () => (R() + R() + R() - 1.5) * 0.07;
    const pts = [];
    for (let i = 0; i < 26; i++) { const v = mode === "x" ? 0.04 + R() * 0.46 : 0.08 + R() * 0.84; pts.push({ v, u: f(v) + noise(), s: 1 }); }
    for (let i = 0; i < 26; i++) { const v = mode === "x" ? 0.52 + R() * 0.44 : 0.08 + R() * 0.84; pts.push({ v, u: (mode === "x" ? f(v) : g(v)) + noise(), s: 0 }); }
    const tcol = mode === "x" ? COV : FAM_COL.Environment;
    S("path", { d: `M${x(0.02)},${y(f(0.02))}L${x(0.98)},${y(f(0.98))}`, stroke: INK2, "stroke-width": 2, fill: "none" }, svg);
    if (mode === "y") S("path", { d: `M${x(0.04)},${y(g(0.04))}L${x(0.96)},${y(g(0.96))}`, stroke: tcol, "stroke-width": 2, fill: "none" }, svg);
    for (const p of pts) {
      if (p.s) S("circle", { cx: x(p.v), cy: y(p.u), r: 3.6, fill: INK2, stroke: "#fff", "stroke-width": 1.2 }, svg);
      else S("circle", { cx: x(p.v), cy: y(p.u), r: 3.6, fill: "#fff", stroke: tcol, "stroke-width": 1.8 }, svg);
    }
    const lx = m.l + 10;
    S("circle", { cx: lx, cy: m.t + 4, r: 3.6, fill: INK2 }, svg); T(svg, lx + 8, m.t + 8, "source state", { class: "muted" });
    S("circle", { cx: lx + 96, cy: m.t + 4, r: 3.6, fill: "#fff", stroke: tcol, "stroke-width": 1.8 }, svg);
    T(svg, lx + 104, m.t + 8, "target state", { class: "muted" });
  };
  chart("formX", (el, w) => form(el, w, "x"));
  chart("formY", (el, w) => form(el, w, "y"));

  // ---------------------------------------------------------------- 3. both parts, by family or type
  let partsView = "all", partsChartC;
  const partsRows = () => {
    if (partsView === "types") return D.types.map(t => ({ key: t.type, label: t.label, col: SUB_COL[t.sub], n: `${t.outcomes} outcome${t.outcomes > 1 ? "s" : ""}`,
      dx: t.dx, dx_lo: t.dx_lo, dx_hi: t.dx_hi, dyx: t.dyx, dyx_lo: t.dyx_lo, dyx_hi: t.dyx_hi, share: t.signature / 100, pairs: t.pairs }));
    return FAMS.map(f => { const r = D.families.find(q => q.family === f && q.subset === partsView);
      return { key: f, label: f, col: FAM_COL[f], n: `${r.outcomes} outcomes`, dx: r.dx, dx_lo: r.dx_lo, dx_hi: r.dx_hi,
        dyx: r.dyx, dyx_lo: r.dyx_lo, dyx_hi: r.dyx_hi, share: r.share, pairs: r.pairs }; });
  };
  let partsPrev = null;
  const parts = (el, w) => {
    const rows = partsRows(), lab = w < 520 ? 104 : 150, rgt = 58, rh = partsView === "types" ? 36 : 42, top = 22;
    const h = top + rows.length * rh + 46;
    const x = asinhScale(0.1, -0.3, 32, lab, w - rgt);
    const svg = svgFor(el, w, h, "Both parts of the added error in units of the source error");
    xAxis(svg, x, [0, 0.3, 1, 3, 10, 30], top - 6, h - 40, v => String(v), { zero: 0 });
    T(svg, w, top - 8, "Signature", { class: "muted", "text-anchor": "end" });
    const pos = {};
    rows.forEach((r, i) => {
      const y = top + i * rh + rh / 2;
      const g = S("g", { class: "hit", tabindex: "0", "aria-label": `${r.label}: different conditions ${ratio(r.dx)}, changed relationships ${ratio(r.dyx)} times the source error, signature ${pct(r.share)}` }, svg);
      S("rect", { x: 0, y: y - rh / 2, width: w, height: rh, fill: "transparent" }, g);
      S("circle", { cx: 5, cy: y - 5, r: 4.5, fill: r.col }, g);
      T(g, 15, y - 1, r.label, { class: "lab" });
      T(g, 15, y + 13, r.n, { class: "muted" });
      const ci = (lo, hi, c) => S("line", { x1: x(lo), x2: x(hi), y1: y, y2: y, stroke: c, "stroke-width": 2, "stroke-linecap": "round", opacity: 0.55 }, g);
      const conn = S("line", { x1: x(r.dx), x2: x(r.dyx), y1: y, y2: y, stroke: "#cbc6b8", "stroke-width": 1 }, g);
      const c1 = ci(r.dx_lo, r.dx_hi, COV), c2 = ci(r.dyx_lo, r.dyx_hi, r.col);
      const d1 = S("circle", { cx: x(r.dx), cy: y, r: 6.5, fill: COV, stroke: "#fff", "stroke-width": 2 }, g);
      const d2 = S("circle", { cx: x(r.dyx), cy: y, r: 6.5, fill: r.col, stroke: "#fff", "stroke-width": 2 }, g);
      T(g, w, y + 4, pct(r.share), { class: "tick", "text-anchor": "end", style: "font-weight:600;fill:#17191d;font-size:12.5px" });
      pos[r.key] = { d1, d2, c1, c2, conn, to: { dx: x(r.dx), dyx: x(r.dyx), dxl: x(r.dx_lo), dxh: x(r.dx_hi), dyl: x(r.dyx_lo), dyh: x(r.dyx_hi) } };
      bindTip(g, e => showTip(e, r.label + (partsView === "overlap" ? " · overlapping conditions" : ""), [
        { v: ratio(r.dx) + "×", k: `from different conditions (95%: ${ratio(r.dx_lo)} to ${ratio(r.dx_hi)})`, c: COV },
        { v: ratio(r.dyx) + "×", k: `from changed relationships (95%: ${ratio(r.dyx_lo)} to ${ratio(r.dyx_hi)})`, c: r.col },
        { v: pct(r.share), k: "signature" }, { v: int(r.pairs), k: "pairs of states" }]));
    });
    // animate from the previous family view, so the move from all pairs to overlapping pairs can be followed
    if (partsPrev && partsView !== "types" && partsPrev.view !== "types" && partsPrev.view !== partsView && partsPrev.w === w &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t0 = performance.now(), dur = 650;
      const step = now => {
        const t = clamp((now - t0) / dur, 0, 1), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        for (const k in pos) {
          const a = partsPrev.pos[k], b = pos[k].to; if (!a) continue;
          const L = (p, q) => p + (q - p) * e, P = pos[k];
          P.d1.setAttribute("cx", L(a.dx, b.dx)); P.d2.setAttribute("cx", L(a.dyx, b.dyx));
          P.conn.setAttribute("x1", L(a.dx, b.dx)); P.conn.setAttribute("x2", L(a.dyx, b.dyx));
          P.c1.setAttribute("x1", L(a.dxl, b.dxl)); P.c1.setAttribute("x2", L(a.dxh, b.dxh));
          P.c2.setAttribute("x1", L(a.dyl, b.dyl)); P.c2.setAttribute("x2", L(a.dyh, b.dyh));
        }
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    partsPrev = { view: partsView, w, pos: Object.fromEntries(Object.entries(pos).map(([k, v]) => [k, v.to])) };
    T(svg, lab, h - 3, w < 560 ? "× source error" : "× source error (axis linear near zero, logarithmic beyond)", { class: "muted" });
    const cap = document.getElementById("partsCap");
    cap.textContent = partsView === "overlap"
      ? "Pairs whose conditions overlap (domain AUC ≤ 0.8), re-estimated with one fitted model for all three errors on the counties both states share (10,205 pairs). The part from different conditions falls to 0.01 to 0.09 times the source error; the part from changed relationships stays at 0.38 to 3.8. Intervals: 2,000 resamples of outcomes."
      : partsView === "types"
        ? "Types within the families, all pairs of states, shaded as in the rest of the page; elevation is a single outcome, so its interval resamples datasets. Medians from pairs to datasets to outcomes; intervals from 2,000 resamples of outcomes."
        : "County corpus: 859 datasets, 91 outcomes and 165,338 pairs of states, random forest. Medians from pairs to datasets to outcomes to families; intervals from 2,000 resamples of outcomes. Data: ";
    if (partsView === "all") { const a = H("a", { href: "data/fig2b_families.csv" }, cap, "fig2b_families.csv"); }
  };
  seg("partsSeg", [["all", "Families"], ["overlap", "Overlapping conditions"], ["types", "Types"]], partsView, k => { partsView = k; draw(partsChartC); });
  partsChartC = chart("parts", parts);

  // Table 1
  {
    const t = document.getElementById("t1");
    const hd = H("tr", null, H("thead", null, t));
    for (const [c, r] of [["Type", 0], ["Family", 0], ["Outcomes", 1], ["Pairs", 1], ["Δx", 1], ["Δy|x", 1], ["Signature", 1], ["|r|", 1], ["|r| ≤ 1", 1], ["Error falls", 1]])
      H("th", { class: r ? "r" : "", scope: "col" }, hd, c);
    const tb = H("tbody", null, t);
    for (const r of D.types) {
      const tr = H("tr", null, tb);
      const td = H("td", null, tr); H("span", { class: "sw", style: `background:${SUB_COL[r.sub]}` }, td); td.append(r.label);
      H("td", null, tr, r.family);
      for (const v of [int(r.outcomes), int(r.pairs), r.dx.toFixed(2), r.dyx.toFixed(2), r.signature + "%", r.r.toFixed(2), r.bound + "%", r.falls + "%"])
        H("td", { class: "r num" }, tr, v);
    }
  }

  // ---------------------------------------------------------------- 4. losses by overlap
  const auc = (el, w) => {
    const bins = ["≤ 0.8", "0.8–0.9", "0.9–0.95", "0.95–0.99", "> 0.99"];
    const h = 280, m = { l: 40, r: w < 520 ? 82 : 104, t: 16, b: 46 };
    const svg = svgFor(el, w, h, "Share of pairs whose error grows at least 1.5-fold, by domain AUC and family");
    const bw = (w - m.l - m.r) / bins.length, xb = i => m.l + bw * (i + 0.5), y = lin(0, 1, h - m.b, m.t);
    S("rect", { x: m.l, y: m.t, width: bw, height: h - m.b - m.t, fill: BAND }, svg);
    T(svg, m.l + 6, m.t + 13, "overlapping", { class: "muted" });
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      S("line", { x1: m.l, x2: w - m.r, y1: y(t), y2: y(t), stroke: t ? GRID : "#cbc6b8" }, svg);
      T(svg, m.l - 6, y(t) + 4, pct(t), { class: "tick", "text-anchor": "end" });
    }
    const binLab = bw < 64 ? ["≤.8", ".8–.9", ".9–.95", ".95–.99", ">.99"] : bins;
    bins.forEach((b, i) => T(svg, xb(i), h - m.b + 17, binLab[i], { class: "tick", "text-anchor": "middle" }));
    T(svg, m.l + (w - m.l - m.r) / 2, h - 8, "Domain AUC: 0.5 indistinguishable, 1 fully separable", { class: "muted", "text-anchor": "middle" });
    const ends = [];
    FAMS.forEach((f, k) => {
      const pts = bins.map((b, i) => { const r = D.auc_bins.find(q => q.family === f && q.bin === b); return r ? { i, ...r } : null; }).filter(Boolean);
      const dx = (k - 1.5) * 5, col = FAM_COL[f];
      for (const p of pts) S("line", { x1: xb(p.i) + dx, x2: xb(p.i) + dx, y1: y(p.lo), y2: y(p.hi), stroke: col, "stroke-width": 1.5, opacity: 0.45 }, svg);
      S("path", { d: pts.map((p, j) => (j ? "L" : "M") + (xb(p.i) + dx) + "," + y(p.median)).join(""), fill: "none", stroke: col, "stroke-width": 2, "stroke-linejoin": "round" }, svg);
      for (const p of pts) S("circle", { cx: xb(p.i) + dx, cy: y(p.median), r: 4.2, fill: col, stroke: "#fff", "stroke-width": 2 }, svg);
      const last = pts[pts.length - 1];
      ends.push({ f, col, x: xb(last.i) + dx, y: y(last.median) });
    });
    ends.sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => { e.ly = i ? Math.max(e.y, ends[i - 1].ly + 15) : e.y; });
    for (const e of ends) {
      const ly = e.ly;
      S("line", { x1: e.x + 7, x2: e.x + 16, y1: e.y, y2: ly, stroke: "#cbc6b8" }, svg);
      T(svg, e.x + 19, ly + 4, e.f, { class: "lab", style: "font-size:12px" });
    }
    bins.forEach((b, i) => {
      const r = S("rect", { x: m.l + bw * i, y: m.t, width: bw, height: h - m.b - m.t, fill: "transparent", class: "hit", tabindex: "0",
        "aria-label": `Domain AUC ${b}` }, svg);
      bindTip(r, e => showTip(e, `Domain AUC ${b}`, FAMS.map(f => { const q = D.auc_bins.find(z => z.family === f && z.bin === b);
        return { v: q ? pct(q.median) : "–", k: `${f}${q ? ` (${q.n} outcomes)` : ""}`, c: FAM_COL[f] }; })));
    });
  };
  chart("auc", auc);

  // ---------------------------------------------------------------- 5. signature spectrum
  const outcomeLabel = new Map(D.outcomes.map(o => [o.src + "|" + o.code, o.label]));
  let specQuery = "";
  const specSrc = { corpus: true, gee: true, chr: true };
  const swarm = (items, x, r) => {           // items sorted by x; returns offsets in px
    const placed = [], d = 2 * r + 1.2;
    for (const it of items) {
      const px = x(it.v);
      let off = 0;
      for (let s = 0; s < 400; s++) {
        off = Math.ceil(s / 2) * (s % 2 ? 1 : -1) * r * 0.9;
        let ok = true;
        for (let j = placed.length - 1; j >= 0; j--) { const q = placed[j]; if (px - q.px > d) break; if ((px - q.px) ** 2 + (off - q.off) ** 2 < d * d) { ok = false; break; } }
        if (ok) break;
      }
      it.px = px; it.off = off; placed.push({ px, off });
      placed.sort((a, b) => a.px - b.px);
    }
    return items;
  };
  {
    const lg = document.getElementById("specLegend");
    for (const sub of Object.keys(SUB_COL)) { const k = H("span", { class: "k" }, lg); H("i", { style: `background:${SUB_COL[sub]}` }, k); k.append(SUB_LABEL[sub]); }
    const chips = document.getElementById("specChips");
    for (const [src, lab] of [["corpus", "Corpus"], ["gee", "Earth Engine"], ["chr", "Health Rankings"]]) {
      const b = H("button", { type: "button", class: "chip", "aria-pressed": "true" }, chips);
      const sv = S("svg", { viewBox: "-6 -6 12 12", "aria-hidden": "true" }, b); marker(sv, src, 0, 0, 4.2, INK2);
      b.append(lab);
      b.addEventListener("click", () => { specSrc[src] = !specSrc[src]; b.setAttribute("aria-pressed", String(specSrc[src])); draw(specC); });
    }
    document.getElementById("specSearch").addEventListener("input", e => { specQuery = e.target.value.trim().toLowerCase(); draw(specC); });
  }
  const spectrum = (el, w) => {
    const r = w < 560 ? 3.5 : 4.6, m = { l: w < 560 ? 86 : 118, r: 14, t: 24, b: 44 }, x = lin(0.2, 1, m.l, w - m.r);
    const rows = FAMS.map(f => {
      const items = D.outcomes.filter(o => o.family === f).map(o => ({ o, v: o.share })).sort((a, b) => a.v - b.v);
      swarm(items, x, r);
      const ext = Math.max(...items.map(i => Math.abs(i.off))) + r + 8;
      return { f, items, ext: Math.max(ext, 20), med: median(items.map(i => i.v)) };
    });
    let yy = m.t; for (const row of rows) { row.y = yy + row.ext; yy += 2 * row.ext + 6; }
    const h = yy + m.b - 6;
    const svg = svgFor(el, w, h, "Signatures of 167 outcomes by family");
    S("rect", { x: x(0.30), y: m.t - 6, width: x(0.39) - x(0.30), height: h - m.b - m.t + 6, fill: BAND }, svg);
    T(svg, x(0.345), m.t - 10, "covariate shift alone", { class: "muted", "text-anchor": "middle" });
    xAxis(svg, x, w < 560 ? [0.2, 0.4, 0.6, 0.8, 1] : [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], m.t - 6, h - m.b, v => pct(v));
    const q = specQuery, match = o => q && (o.label.toLowerCase().includes(q) || o.code.toLowerCase().includes(q));
    const named = [];
    for (const row of rows) {
      S("line", { x1: m.l, x2: w - m.r, y1: row.y + row.ext + 3, y2: row.y + row.ext + 3, stroke: RULE }, svg);
      S("circle", { cx: 5, cy: row.y - 5, r: 4.5, fill: FAM_COL[row.f] }, svg);
      T(svg, 15, row.y - 1, row.f, { class: "lab" });
      T(svg, 15, row.y + 13, `${row.items.length} outcomes`, { class: "muted" });
      for (const it of row.items) {
        const o = it.o, on = specSrc[o.src] && (!q || match(o)), col = SUB_COL[o.sub];
        const g = S("g", { class: "hit" + (on ? "" : " dim"), tabindex: on ? "0" : "-1",
          "aria-label": `${o.label}, ${SRC_LABEL[o.src]}: signature ${pct(o.share)}` }, svg);
        S("circle", { cx: it.px, cy: row.y + it.off, r: Math.max(9, r + 4), fill: "transparent" }, g);
        if (o.direct) marker(g, "chr", it.px, row.y + it.off, r, "#fff", col, 1.6);
        else { const mk = marker(g, o.src, it.px, row.y + it.off, r, col, "#fff", 1.2); }
        bindTip(g, e => showTip(e, o.label, [
          { v: pct(o.share), k: "signature", c: col },
          { v: "×" + ratio(o.gap), k: "median error ratio θ2/θ1" },
          { v: int(o.datasets), k: `dataset${o.datasets > 1 ? "s" : ""}, ${int(o.pairs)} pairs` },
          { v: o.src === "chr" ? (o.direct ? "measured" : "modelled") : SUB_LABEL[o.sub], k: SRC_LABEL[o.src] }]));
        if (q && on) named.push({ x: it.px, y: row.y + it.off, t: o.label });
      }
      const mx = x(row.med);
      S("line", { x1: mx, x2: mx, y1: row.y - row.ext + 4, y2: row.y + row.ext - 2, stroke: INK, "stroke-width": 2 }, svg);
      T(svg, mx + 4, row.y - row.ext + 12, pct(row.med), { class: "tick", style: "font-weight:600;fill:#17191d" });
    }
    // matches named in one column beside them, spaced so the names never overlap, with leader lines
    const shown = named.slice(0, 8).sort((a, b) => a.y - b.y);
    if (shown.length) {
      const xr = Math.max(...shown.map(n => n.x)), xl = Math.min(...shown.map(n => n.x));
      const right = xr < w - 190, cx = right ? xr + 22 : xl - 22;
      let prev = -1e9;
      for (const n of shown) {
        const ly = Math.max(prev + 14, n.y - 4); prev = ly;
        S("line", { x1: n.x + (right ? 5 : -5), x2: cx + (right ? -3 : 3), y1: n.y, y2: ly - 4, stroke: INK3 }, svg);
        T(svg, cx, ly, shortLabel(n.t, 34), { "text-anchor": right ? "start" : "end", style: "font-size:11.5px;fill:#17191d;font-weight:500" });
      }
    }
    T(svg, m.l, h - 4, w < 560 ? "signature" : "Signature: share of the two parts' absolute sizes from changed relationships", { class: "muted" });
  };
  const specC = chart("spectrum", spectrum);

  // ---------------------------------------------------------------- 6. Earth Engine grid
  // most signatures sit above 85%, so the scale spends a third of the ramp on each of 40-70, 70-85 and 85-100% (as in Fig. 3B)
  const geeRamp = ["#fcf1ec", "#f4cfbf", "#e6a088", "#d0694e", "#ad4430", "#7c2c1e"];
  const geePos = v => (v <= 0.7 ? (v - 0.4) / 0.3 / 3 : v <= 0.85 ? 1 / 3 + (v - 0.7) / 0.15 / 3 : 2 / 3 + (v - 0.85) / 0.15 / 3);
  const geeFill = v => ramp(geeRamp, geePos(v));
  {
    const lg = document.getElementById("geeLegend");
    const k = H("span", { class: "k" }, lg);
    const ls = S("svg", { width: 200, height: 30, viewBox: "0 0 200 30", "aria-hidden": "true" }, k);
    const gr = S("linearGradient", { id: "geeg" }, S("defs", null, ls));
    geeRamp.forEach((c, i) => S("stop", { offset: i / (geeRamp.length - 1), "stop-color": c }, gr));
    S("rect", { x: 4, y: 2, width: 190, height: 9, rx: 2, fill: "url(#geeg)" }, ls);
    for (const t of [0.4, 0.7, 0.85, 1]) { const xx = 4 + 190 * geePos(t); S("line", { x1: xx, x2: xx, y1: 11, y2: 14, stroke: INK3 }, ls);
      T(ls, xx, 25, pct(t), { "text-anchor": "middle", style: "font-size:10.5px;fill:#686d77;font-family:Inter,sans-serif" }); }
    k.append("signature");
    const v = H("span", { class: "k" }, lg); v.append("Variance of dataset signatures explained by");
    for (const [lab, val, col] of [["the outcome", D.gee.r2_outcome, INK], ["the predictor set", D.gee.r2_xset, COV]]) {
      const kk = H("span", { class: "k" }, lg);
      const bar = H("span", { style: "display:inline-block;width:80px;height:8px;border-radius:2px;background:#ece9e2;position:relative;overflow:hidden" }, kk);
      H("span", { style: `position:absolute;left:0;top:0;bottom:0;width:${val * 100}%;background:${col};border-radius:2px` }, bar);
      const b = H("b", { style: "font-weight:600;color:#17191d" }, kk, pct(val)); kk.append(lab);
    }
  }
  const gee = (el, w) => {
    const rows = D.gee.rows, xs = D.gee.xsets, narrow = w < 640;
    const lab = narrow ? Math.min(150, w * 0.42) : 250, ch = narrow ? 12 : 13;
    const cw = Math.min(66, (w - lab - 6) / xs.length), rot = cw < 40, top = rot ? 78 : 46;
    const h = top + rows.length * ch + 10;
    const svg = svgFor(el, w, h, "Signatures of the Earth Engine datasets by outcome and predictor set");
    const cx = j => lab + j * cw;
    const nPhys = xs.filter(s => s.kind === "physical").length;
    for (const [a, b, t] of [[0, nPhys, rot ? "Physical" : "Physical predictors"], [nPhys, xs.length, rot ? "Census" : "Census predictors"]]) {
      S("line", { x1: cx(a) + 2, x2: cx(b) - 2, y1: 14, y2: 14, stroke: "#cbc6b8" }, svg);
      T(svg, (cx(a) + cx(b)) / 2, 10, t, { class: "muted", "text-anchor": "middle" });
    }
    const abbr = { Demographics: "Demogr.", Vegetation: "Veget.", "Land cover": "Land c.", Transport: "Transp.", Housing: "Hous." };
    xs.forEach((s, j) => rot
      ? T(svg, 0, 0, s.label, { class: "tick", "text-anchor": "start", style: "font-size:10px",
        transform: `translate(${cx(j) + cw / 2 + 3},${top - 6}) rotate(-60)` })
      : T(svg, cx(j) + cw / 2, top - 10, cw < 74 ? (abbr[s.label] || s.label) : s.label, { class: "tick", "text-anchor": "middle", style: "font-size:10.5px" }));
    const chars = Math.floor((lab - 22) / (narrow ? 5.9 : 6.3));
    const cell = new Map(D.gee.cells.map(c => [c[0] + "|" + c[1], c[2]]));
    rows.forEach((r, i) => {
      const y = top + i * ch;
      S("rect", { x: 0, y: y + 2, width: 7, height: ch - 4, rx: 1.5, fill: SUB_COL[r.sub] }, svg);
      T(svg, 12, y + ch - 3, shortLabel(r.label, chars), { style: `font-size:${narrow ? 10 : 11}px;fill:#454a53` });
      xs.forEach((s, j) => {
        const v = cell.get(i + "|" + j), x0 = cx(j);
        if (v == null) {
          S("rect", { x: x0 + 1, y: y + 1, width: cw - 2, height: ch - 2, fill: "#fff", stroke: "#ddd8cc", "stroke-width": 0.8 }, svg);
          S("line", { x1: x0 + 1, x2: x0 + cw - 1, y1: y + ch - 1, y2: y + 1, stroke: "#ddd8cc", "stroke-width": 0.8 }, svg);
          return;
        }
        const c = S("rect", { x: x0 + 1, y: y + 1, width: cw - 2, height: ch - 2, rx: 1, fill: geeFill(v), class: "hit" }, svg);
        bindTip(c, e => showTip(e, r.label, [{ v: pct(v), k: `signature with ${s.label.toLowerCase()} predictors (${s.kind})`, c: geeFill(v) },
          { v: pct(r.share), k: "signature of the outcome, all predictor sets" }]));
      });
    });
  };
  chart("gee", gee);

  // ---------------------------------------------------------------- 7. ordinary folds against spatial blocks
  const blocks = (el, w, key, title) => {
    const B = D.blocks[key], side = Math.min(w, 340), m = { l: 54, r: 10, t: 24, b: 40 };
    const pw = side - m.l - m.r, h = pw + m.t + m.b;
    const svg = svgFor(el, w, h, `${title}: signatures with ordinary folds against spatial blocks`);
    const x = lin(0.3, 1, m.l, m.l + pw), y = lin(0.3, 1, m.t + pw, m.t);
    for (const t of [0.4, 0.6, 0.8, 1]) {
      S("line", { x1: x(t), x2: x(t), y1: m.t, y2: m.t + pw, stroke: GRID }, svg); S("line", { x1: m.l, x2: m.l + pw, y1: y(t), y2: y(t), stroke: GRID }, svg);
      T(svg, x(t), m.t + pw + 15, pct(t), { class: "tick", "text-anchor": "middle" }); T(svg, m.l - 5, y(t) + 4, pct(t), { class: "tick", "text-anchor": "end" });
    }
    S("line", { x1: x(0.3), x2: x(1), y1: y(0.3), y2: y(1), stroke: "#cbc6b8" }, svg);
    T(svg, m.l, 14, `${title} (${B.n} outcomes)`, { class: "lab", style: "font-size:12px" });
    T(svg, m.l + pw - 4, m.t + pw - 8, `ρ = ${B.rho.toFixed(2)}`, { class: "tick", "text-anchor": "end", style: "font-weight:600;fill:#17191d" });
    T(svg, m.l + pw / 2, h - 6, "ordinary folds", { class: "muted", "text-anchor": "middle" });
    T(svg, 0, 0, "spatial blocks", { class: "muted", "text-anchor": "middle", transform: `translate(10,${m.t + pw / 2}) rotate(-90)` });
    const pts = B.pts.map(p => ({ px: x(clamp(p[0], 0.3, 1)), py: y(clamp(p[1], 0.3, 1)), p }));
    for (const q of pts) S("circle", { cx: q.px, cy: q.py, r: 3.4, fill: SUB_COL[q.p[2]] || INK3, stroke: "#fff", "stroke-width": 1, opacity: 0.92 }, svg);
    const hit = S("rect", { x: m.l, y: m.t, width: pw, height: pw, fill: "transparent" }, svg);
    hit.addEventListener("pointermove", e => {
      const b = svg.getBoundingClientRect(), sx = (e.clientX - b.left) * w / b.width, sy = (e.clientY - b.top) * h / b.height;
      let best = null, bd = 18 * 18;
      for (const q of pts) { const d = (q.px - sx) ** 2 + (q.py - sy) ** 2; if (d < bd) { bd = d; best = q; } }
      if (!best) return hideTip();
      const lab = outcomeLabel.get((key === "gee" ? "gee" : "corpus") + "|" + best.p[3]) || best.p[3];
      showTip(e, lab, [{ v: pct(best.p[0]), k: "ordinary folds", c: SUB_COL[best.p[2]] }, { v: pct(best.p[1]), k: "spatial blocks" }]);
    });
    hit.addEventListener("pointerleave", hideTip);
  };
  chart("blkC", (el, w) => blocks(el, w, "corpus", "County corpus"));
  chart("blkG", (el, w) => blocks(el, w, "gee", "Earth Engine"));

  // ---------------------------------------------------------------- 8. Texas to North Carolina
  let ncArm = "base";
  const ncRamp = ["#2d6fa3", "#9cc7df", "#f7f7f5", "#e8b49f", "#b8553a"];
  const ncFill = v => ramp(ncRamp, (clamp(v, -3, 3) + 3) / 6);
  const ncName = new Map(D.nc.counties.map(c => [String(c.fips), c.name]));
  const ncMap = (el, w, y, title, rid) => {
    const E = D.nc.errors[y][ncArm];
    const svg = S("svg", { viewBox: `0 0 ${D.nc.w} ${D.nc.h + 40}`, role: "img", "aria-label": `${title}: errors per county in North Carolina` }, el);
    const t = T(svg, 0, 22, title, { style: "font-size:24px;font-weight:600;fill:#17191d" });
    const g = S("g", { transform: "translate(0,36)" }, svg);
    for (const c of D.nc.counties) {
      const v = E[String(c.fips)];
      const p = S("path", { d: c.d, fill: v == null ? "#e9e7e2" : ncFill(v), stroke: "#fff", "stroke-width": 0.6, "vector-effect": "non-scaling-stroke", class: "hit" }, g);
      if (v != null) bindTip(p, e => showTip(e, `${c.name} County`, [{ v: (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2), k: "observed minus predicted, source RMSE", c: ncFill(v) }]));
    }
    const rr = D.nc.ratios[y], out = document.getElementById(rid);
    out.replaceChildren();
    H("b", null, out, `×${ratio(rr[ncArm])}`);
    out.append(` the error in Texas${ncArm === "loc" ? ` (×${ratio(rr.base)} without position)` : ""}`);
  };
  seg("ncSeg", [["base", "Without position"], ["loc", "With latitude and elevation"]], ncArm, k => { ncArm = k; draw(ncT); draw(ncP); });
  const ncT = chart("ncT", (el, w) => ncMap(el, w, "TmeanPRISM", "Mean temperature", "ncTr"));
  const ncP = chart("ncP", (el, w) => ncMap(el, w, "PrecipPRISM", "Annual precipitation", "ncPr"));
  {
    const lg = document.getElementById("ncLegend");
    const k = H("span", { class: "k" }, lg);
    const ls = S("svg", { width: 236, height: 30, viewBox: "0 0 236 30", "aria-hidden": "true" }, k);
    const gr = S("linearGradient", { id: "ncg" }, S("defs", null, ls));
    ncRamp.forEach((c, i) => S("stop", { offset: i / (ncRamp.length - 1), "stop-color": c }, gr));
    S("rect", { x: 8, y: 2, width: 220, height: 9, rx: 2, fill: "url(#ncg)" }, ls);
    for (const t of [-3, -2, -1, 0, 1, 2, 3]) { const xx = 8 + 220 * (t + 3) / 6; S("line", { x1: xx, x2: xx, y1: 11, y2: 14, stroke: INK3 }, ls);
      T(ls, xx, 25, (t > 0 ? "+" : t < 0 ? "−" : "") + Math.abs(t), { "text-anchor": "middle", style: "font-size:10.5px;fill:#686d77;font-family:Inter,sans-serif" }); }
    k.append("observed minus predicted, in source RMSE (blue: predicted too high)");
  }

  // ---------------------------------------------------------------- 9. position, 51 Earth Engine outcomes
  const SHORT = { LSTNight: "Night land temperature", DewpointPRISM: "Dew point", COCol: "CO column", O3Col: "O₃ column",
    CHILI: "Heat load", TmeanPRISM: "Mean temperature" };
  const posScatter = (el, w) => {
    const two = w < 520, m = { l: 56, r: 14, t: two ? 40 : 26, b: 44 }, pw = Math.min(w - m.l - m.r, 400), h = pw + m.t + m.b;
    const svg = svgFor(el, w, h, "Share of the loss removed by latitude and elevation, random forest against ridge regression");
    const x = lin(-0.3, 1.04, m.l, m.l + pw), y = lin(-0.3, 1.04, m.t + pw, m.t);
    S("rect", { x: x(0.5), y: y(1.04), width: x(1.04) - x(0.5), height: y(0.5) - y(1.04), fill: BAND }, svg);
    for (const t of [0, 0.5, 1]) {
      S("line", { x1: x(t), x2: x(t), y1: m.t, y2: m.t + pw, stroke: t ? GRID : "#cbc6b8" }, svg);
      S("line", { x1: m.l, x2: m.l + pw, y1: y(t), y2: y(t), stroke: t ? GRID : "#cbc6b8" }, svg);
      T(svg, x(t), m.t + pw + 15, pct(t), { class: "tick", "text-anchor": "middle" }); T(svg, m.l - 6, y(t) + 4, pct(t), { class: "tick", "text-anchor": "end" });
    }
    S("path", { d: `M${x(-0.3)},${y(0.2)}H${x(0.2)}V${y(-0.3)}`, fill: "none", stroke: INK3, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
    const n = D.position.reduce((a, p) => (a[p.cls] = (a[p.cls] || 0) + 1, a), {});
    if (two) {
      T(svg, m.l, 12, `Shaded: removed by both models, ${n.goes || 0} of ${D.position.length}`, { class: "muted" });
      T(svg, m.l, 27, `Dotted: at most 20% by both, ${n.stays || 0}`, { class: "muted" });
    } else T(svg, m.l, 12, `Shaded: removed by both models, ${n.goes || 0} of ${D.position.length} · dotted: at most 20% by both, ${n.stays || 0}`, { class: "muted" });
    T(svg, m.l + pw / 2, h - 6, "loss removed, random forest", { class: "muted", "text-anchor": "middle" });
    T(svg, 0, 0, "loss removed, ridge regression", { class: "muted", "text-anchor": "middle", transform: `translate(10,${m.t + pw / 2}) rotate(-90)` });
    const pts = D.position.map(p => ({ p, px: x(clamp(p.rf, -0.3, 1.04)), py: y(clamp(p.ridge, -0.3, 1.04)), r: 3.2 + 1.5 * clamp(Math.log2(Math.max(p.ebase, 1)), 0, 4) }))
      .sort((a, b) => b.r - a.r);
    for (const q of pts) marker(svg, "gee", q.px, q.py, q.r, SUB_COL[q.p.sub], "#fff", 1);
    // the six outcomes position removes: names in a column left of the shaded square, with leader lines
    const named = pts.filter(q => q.p.cls === "goes").sort((a, b) => a.py - b.py);
    let prev = m.t - 6;
    for (const q of named) {
      const yl = Math.max(prev + 15, q.py + 4); prev = yl;
      const xl = x(0.46);
      S("path", { d: `M${xl + 3},${yl - 4}L${q.px - q.r - 1},${q.py}`, fill: "none", stroke: "#b8b3a6", "stroke-width": 1 }, svg);
      T(svg, xl, yl, SHORT[q.p.code] || q.p.label, { "text-anchor": "end", style: "font-size:11px;fill:#17191d;font-weight:500" });
    }
    const hit = S("rect", { x: m.l, y: m.t, width: pw, height: pw, fill: "transparent" }, svg);
    hit.addEventListener("pointermove", e => {
      const b = svg.getBoundingClientRect(), sx = (e.clientX - b.left) * w / b.width, sy = (e.clientY - b.top) * h / b.height;
      let best = null, bd = 20 * 20;
      for (const q of pts) { const d = (q.px - sx) ** 2 + (q.py - sy) ** 2; if (d < bd) { bd = d; best = q; } }
      if (!best) return hideTip();
      const p = best.p;
      showTip(e, p.label, [{ v: pct(p.rf), k: "removed, random forest", c: SUB_COL[p.sub] }, { v: pct(p.ridge), k: "removed, ridge regression" },
        { v: "×" + ratio(p.ebase), k: "error ratio before position (forest)" }]);
    });
    hit.addEventListener("pointerleave", hideTip);
  };
  chart("posScatter", posScatter);

  const posStrip = (el, w) => {
    const r = 3.6, m = { l: 92, r: 12, t: 16, b: 38 }, x = lin(-0.65, 1.25, m.l, w - m.r);
    const rows = FAMS.map(f => {
      const items = D.position_all.filter(p => p.family === f).map(p => ({ p, v: clamp(p.removed, -0.62, 1.22) })).sort((a, b) => a.v - b.v);
      swarm(items, x, r);
      return { f, items, ext: Math.max(Math.max(...items.map(i => Math.abs(i.off))) + r + 8, 22), med: median(D.position_all.filter(p => p.family === f).map(p => p.removed)) };
    });
    let yy = m.t; for (const row of rows) { row.y = yy + row.ext; yy += 2 * row.ext + 4; }
    const h = yy + m.b - 4;
    const svg = svgFor(el, w, h, "Share of the loss removed by position, every outcome by family");
    xAxis(svg, x, [-0.5, 0, 0.5, 1], m.t - 4, h - m.b, v => pct(v), { zero: 0 });
    for (const row of rows) {
      S("circle", { cx: 5, cy: row.y - 5, r: 4.5, fill: FAM_COL[row.f] }, svg);
      T(svg, 15, row.y - 1, row.f, { class: "lab" }); T(svg, 15, row.y + 13, `${row.items.length} outcomes`, { class: "muted" });
      for (const it of row.items) {
        const p = it.p, g = S("g", { class: "hit" }, svg);
        S("circle", { cx: it.px, cy: row.y + it.off, r: 8, fill: "transparent" }, g);
        marker(g, p.src === "gee" ? "gee" : "corpus", it.px, row.y + it.off, r, SUB_COL[p.sub] || FAM_COL[row.f], "#fff", 1);
        bindTip(g, e => showTip(e, p.label, [{ v: pct(p.removed), k: "of the loss removed by position", c: SUB_COL[p.sub] }, { v: p.src === "gee" ? "Earth Engine" : "Corpus", k: "source" }]));
      }
      const mx = x(row.med);
      S("line", { x1: mx, x2: mx, y1: row.y - row.ext + 4, y2: row.y + row.ext - 2, stroke: INK, "stroke-width": 2 }, svg);
      T(svg, mx + 4, row.y - row.ext + 12, pct(row.med, Math.abs(row.med) < 0.1 ? 1 : 0), { class: "tick", style: "font-weight:600;fill:#17191d" });
    }
    T(svg, m.l, h - 4, "share of the loss removed by latitude and elevation", { class: "muted" });
  };
  chart("posStrip", posStrip);

  // ---------------------------------------------------------------- 10. local data
  let locScheme = "spread";
  const LOC_FAM = { Socioeconomic: "Social", Hazard: "Hazard", Health: "Health", Climate: "Environment" };
  const local = (el, w) => {
    const rows = D.local, lab = w < 520 ? 112 : 160, rh = 44, top = 18, m = { r: 18 };
    const h = top + rows.length * rh + 46;
    const x = lin(-0.1, 1, lab, w - m.r);
    const svg = svgFor(el, w, h, "Share of the added error recovered by reweighting and by a few labelled counties");
    xAxis(svg, x, [0, 0.25, 0.5, 0.75, 1], top - 8, h - 40, v => pct(v), { zero: 0 });
    rows.forEach((r, i) => {
      const y = top + i * rh + rh / 2, all = r.type === "All", col = all ? INK : FAM_COL[LOC_FAM[r.type]];
      const lv = locScheme === "spread" ? r.level5 : r.level5c, sl = locScheme === "spread" ? r.slope20 : r.slope20c;
      if (all) S("line", { x1: 0, x2: w, y1: y - rh / 2 + 1, y2: y - rh / 2 + 1, stroke: "#cbc6b8" }, svg);
      const g = S("g", { class: "hit", tabindex: "0", "aria-label": `${r.label}: reweighting ${pct(r.reweight)}, five counties ${pct(lv)}, twenty counties ${pct(sl)}` }, svg);
      S("rect", { x: 0, y: y - rh / 2, width: w, height: rh, fill: "transparent" }, g);
      if (!all) S("circle", { cx: 5, cy: y - 5, r: 4.5, fill: col }, g);
      T(g, all ? 0 : 15, y - 1, all ? "All types" : r.label, { class: "lab" });
      T(g, all ? 0 : 15, y + 13, `${r.n} datasets`, { class: "muted" });
      const xs = [r.reweight, lv, sl].map(x);
      S("line", { x1: Math.min(...xs), x2: Math.max(...xs), y1: y, y2: y, stroke: "#cbc6b8", "stroke-width": 1.5 }, g);
      S("circle", { cx: x(r.reweight), cy: y, r: 6, fill: "#fff", stroke: COV, "stroke-width": 2.2 }, g);
      S("circle", { cx: x(lv), cy: y, r: 6, fill: "#fff", stroke: col, "stroke-width": 2.2 }, g);
      S("circle", { cx: x(sl), cy: y, r: 6.5, fill: col, stroke: "#fff", "stroke-width": 2 }, g);
      if (all) for (const [v, dy] of [[r.reweight, -11], [lv, -11], [sl, -11]]) T(g, x(v), y + dy, pct(v), { class: "tick", "text-anchor": "middle", style: "font-weight:600;fill:#17191d" });
      bindTip(g, e => showTip(e, (all ? "All types" : r.label) + (locScheme === "spread" ? " · labels spread at random" : " · labels clustered"), [
        { v: pct(r.reweight), k: "reweighting for conditions", c: COV }, { v: pct(lv), k: "level shift from 5 counties", c: col },
        { v: pct(sl), k: "level and slope from 20 counties", c: col }, { v: String(r.n), k: "datasets with a loss ≥ 1.5-fold" }]));
    });
    T(svg, lab, h - 3, "share of the added error recovered", { class: "muted" });
  };
  seg("locSeg", [["spread", "Spread at random"], ["clustered", "Clustered"]], locScheme, k => { locScheme = k; draw(locC); });
  const locC = chart("localChart", local);

  // ---------------------------------------------------------------- 11. table of every outcome
  {
    const famSel = document.getElementById("tblFamily"), srcSel = document.getElementById("tblSource");
    for (const f of FAMS) H("option", { value: f }, famSel, f);
    for (const s of ["corpus", "gee", "chr"]) H("option", { value: s }, srcSel, SRC_LABEL[s]);
    const cols = [["label", "Outcome", 0], ["src", "Source", 0], ["family", "Family", 0], ["group", "Type or theme", 0],
      ["datasets", "Datasets", 1], ["pairs", "Pairs", 1], ["gap", "θ2/θ1", 1], ["share", "Signature", 1]];
    let sortKey = "share", sortDir = -1;
    const t = document.getElementById("tbl"), thead = H("thead", null, t), tb = H("tbody", null, t), hr = H("tr", null, thead);
    const cls = { src: "c-src", family: "c-family", group: "c-group", datasets: "c-datasets", pairs: "c-pairs" };
    const ths = cols.map(([k, lab, r]) => {
      const th = H("th", { class: (r ? "r " : "") + (cls[k] || ""), scope: "col" }, hr);
      const b = H("button", { type: "button" }, th, lab);
      b.addEventListener("click", () => { if (sortKey === k) sortDir *= -1; else { sortKey = k; sortDir = r ? -1 : 1; } render(); });
      return [k, th];
    });
    const q = document.getElementById("tblSearch");
    const render = () => {
      const s = q.value.trim().toLowerCase(), f = famSel.value, src = srcSel.value;
      const rows = D.outcomes.filter(o => (!f || o.family === f) && (!src || o.src === src) &&
        (!s || o.label.toLowerCase().includes(s) || o.code.toLowerCase().includes(s) || o.group.toLowerCase().includes(s)));
      rows.sort((a, b) => { const va = a[sortKey], vb = b[sortKey]; return (typeof va === "string" ? va.localeCompare(vb) : (va ?? -1) - (vb ?? -1)) * sortDir; });
      for (const [k, th] of ths) th.setAttribute("aria-sort", k === sortKey ? (sortDir > 0 ? "ascending" : "descending") : "none");
      tb.replaceChildren();
      for (const o of rows) {
        const tr = H("tr", null, tb);
        const l = H("td", { class: "lab" }, tr); l.append(o.label); H("small", null, l, o.code);
        H("td", { class: "c-src" }, tr, SRC_LABEL[o.src] + (o.src === "chr" ? (o.direct ? ", measured" : ", modelled") : ""));
        const fm = H("td", { class: "c-family" }, tr); H("span", { class: "sw", style: `background:${FAM_COL[o.family]}` }, fm); fm.append(o.family);
        const gt = H("td", { class: "c-group" }, tr); H("span", { class: "sw", style: `background:${SUB_COL[o.sub]}` }, gt); gt.append(o.group);
        H("td", { class: "r num c-datasets" }, tr, int(o.datasets)); H("td", { class: "r num c-pairs" }, tr, int(o.pairs)); H("td", { class: "r num" }, tr, ratio(o.gap));
        const sc = H("td", { class: "r" }, tr), sb = H("span", { class: "sbar" }, sc), bar = H("i", null, sb);
        H("u", { style: `width:${o.share * 100}%;background:${SUB_COL[o.sub]}` }, bar); H("span", { class: "num" }, sb, pct(o.share));
      }
      document.getElementById("tblCount").textContent = `Showing ${rows.length} of ${D.outcomes.length} outcomes. Download: data/fig3a_signatures.csv`;
    };
    for (const e of [q, famSel, srcSel]) e.addEventListener("input", render);
    render();
  }

  // ---------------------------------------------------------------- 12. downloads
  {
    const human = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
    const dd = D.downloads.data, cd = D.downloads.code;
    const card = (id, title, file, bytes, text) => {
      const el = document.getElementById(id), top = H("div", { class: "dl-top" }, el);
      H("h3", null, top, title); H("span", { class: "size" }, top, `${file.split("/").pop()} · ${human(bytes)}`);
      H("p", null, el, text);
      const a = H("a", { class: "btn", href: file, download: "" }, el, "Download " + file.split("/").pop()); a.style.alignSelf = "flex-start";
      return el;
    };
    const de = card("dlData", "Data", dd.file, dd.bytes, "Per-pair results of the main analyses (source and target state, the three errors, both parts, overlap): " +
      "the county corpus, Earth Engine, County Health Rankings, overlapping pairs, position and local data. Also all 1,378 datasets, " +
      "the 167 outcomes and the source data of each figure and Table 1. CSV, with a README that defines every column.");
    const det = H("details", null, de); H("summary", { style: "cursor:pointer;font-size:13px;color:#454a53" }, det, `Contents (${dd.files.length} files)`);
    const tb = H("tbody", null, H("table", { class: "files" }, det));
    for (const f of dd.files) { const tr = H("tr", null, tb); H("td", null, tr, f.path); H("td", { class: "r num" }, tr, human(f.bytes)); H("td", null, tr, f.desc); }
    const analyses = cd.experiments.filter(e => !/project-page/.test(e));
    const ce = card("dlCode", "Code", cd.file, cd.bytes, `The doubly robust split of the added error and the pair drivers (src/geoshift), the scripts of the ${analyses.length} analyses behind the paper, ` +
      "including the figure and table scripts, and the script that builds this page. Python; the scripts read the public county data and write per-pair results.");
    const ex = H("p", { class: "note" }, ce); ex.textContent = "Analyses: " + analyses.map(e => e.replace(/^EXP-(\d+)-/, "$1 ").replace(/-/g, " ")).join(" · ") + ".";
  }

  // ---------------------------------------------------------------- scroll progress and current section
  {
    const prog = document.getElementById("prog");
    const onScroll = () => { const h = document.documentElement; prog.style.width = (100 * h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) + "%"; };
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
    const links = new Map([...document.querySelectorAll("nav.links a[href^='#']")].map(a => [a.getAttribute("href").slice(1), a]));
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { for (const a of links.values()) a.classList.remove("on"); const a = links.get(e.target.id); if (a) a.classList.add("on"); } },
      { rootMargin: "-45% 0px -50% 0px" });
    for (const id of links.keys()) { const s = document.getElementById(id); if (s) io.observe(s); }
  }
})();
