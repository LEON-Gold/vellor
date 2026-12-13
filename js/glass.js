// «Glass ledger» charts for the dashboard (v59, 2026-12-13): a ring, a half-ring gauge, slim bars with one bright bar
// and a small area sparkline. Plain SVG strings, sized by CSS; colours come from the theme (currentColor / CSS classes).
const f1 = x => (Math.round(x * 10) / 10).toString();
const arc = (cx, cy, r, a0, a1) => { // angles in degrees, 0 = top, clockwise
  const p = a => [cx + r * Math.sin(a * Math.PI / 180), cy - r * Math.cos(a * Math.PI / 180)], [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${f1(x0)} ${f1(y0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f1(x1)} ${f1(y1)}`;
};

/** full ring: parts [{ v, cls }] share the circle with small gaps; the middle holds `mid` (HTML) */
export function ring(parts, mid = "", label = "") {
  const tot = parts.reduce((a, p) => a + Math.max(0, p.v), 0), gap = parts.filter(p => p.v > 0).length > 1 ? 6 : 0;
  let a = 0; const segs = tot ? parts.filter(p => p.v > 0).map(p => { const span = p.v / tot * 360, s = `<path class="${p.cls}" d="${arc(60, 60, 48, a + gap / 2, Math.min(a + 359.5, Math.max(a + gap / 2 + .5, a + span - gap / 2)))}"/>`; a += span; return s; }).join("") : "";
  return `<div class="gring" role="img" aria-label="${label}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="trk" cx="60" cy="60" r="48"/>${segs}
    <circle class="tick" cx="60" cy="60" r="36"/></svg><div class="gmid">${mid}</div></div>`;
}

/** half ring from left to right, `pct` 0..100 filled, ticks on the track, big number under the arc */
export function half(pct, mid = "", label = "") {
  const p = Math.max(0, Math.min(100, +pct || 0)), ticks = Array.from({ length: 25 }, (_, i) => { const a = -90 + i * 7.5, r1 = 41, r2 = 46, s = Math.sin(a * Math.PI / 180), c = Math.cos(a * Math.PI / 180);
    return `<line x1="${f1(60 + r1 * s)}" y1="${f1(62 - r1 * c)}" x2="${f1(60 + r2 * s)}" y2="${f1(62 - r2 * c)}"/>`; }).join("");
  return `<div class="ghalf" role="img" aria-label="${label}"><svg viewBox="0 0 120 70" aria-hidden="true"><g class="tk">${ticks}</g>
    <path class="trk" d="${arc(60, 62, 52, -90, 90)}"/>${p > 0 ? `<path class="val" pathLength="100" style="--p:${p}" d="${arc(60, 62, 52, -90, -90 + Math.max(1, p) * 1.8)}"/>` : ""}</svg>
    <div class="gmid">${mid}</div></div>`;
}

/** slim bars; `hi` is the index drawn bright (today), labels under each bar */
export function bars(vals, labels = [], hi = vals.length - 1, label = "") {
  const mx = Math.max(...vals, 0) || 1;
  return `<div class="gbars" role="img" aria-label="${label}">${vals.map((v, i) => `<div class="gb${i === hi ? " hi" : ""}"><i style="--h:${Math.max(4, Math.round(v / mx * 100))}%"></i><span>${labels[i] || ""}</span></div>`).join("")}</div>`;
}

/** small area sparkline of plain numbers */
export function line(vals, w = 120, h = 34) {
  if (!vals || vals.length < 2) return "";
  const lo = Math.min(...vals), hi = Math.max(...vals), X = i => i / (vals.length - 1) * w, Y = v => hi === lo ? h / 2 : h - 3 - (v - lo) / (hi - lo) * (h - 6);
  const d = vals.map((v, i) => (i ? "L" : "M") + f1(X(i)) + " " + f1(Y(v))).join("");
  return `<svg class="gspark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="ar" d="${d}L${w} ${h}L0 ${h}Z"/><path class="ln" d="${d}"/>
    <circle cx="${f1(X(vals.length - 1))}" cy="${f1(Y(vals[vals.length - 1]))}" r="2.6"/></svg>`;
}
