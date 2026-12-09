// Vellor FI phase C (owner «تایید» 2026-12-09): metal and stock flow, opening → in → out → adjustments → closing, all in
// 750 gold (pieces by their karat, melt, miscellaneous incl. old gold bought), currencies and coins by count; and the
// stock-take (counted vs system). Read-only on the books: rows come from the same invoice lines stock() and holdings() read
// (invCalc w750, rounded with g3). The only thing it writes is a «counts» record, and an adjustment exists only after the
// owner presses «اصلاح» on a counted line (saved on that record, so the change log keeps who and when).
import { r0, g3, to750, invCalc, FX, fxName } from "./calc.js?v=25";

const rnd = (k, v) => k.startsWith("fx:") ? Math.round(v * 100) / 100 : g3(v);
export const kindName = (k, products) => k === "melt" ? "آبشده" : k === "misc" ? "متفرقه" : k === "pieces" ? "کالا (قطعه‌ها)"
  : k.startsWith("fx:") ? fxName(k.slice(3)) : k.startsWith("p:") ? ((products || []).find(p => p.id === k.slice(2)) || {}).name || "کالای حذف‌شده" : k;
export const isFx = k => k.startsWith("fx:");

/** every movement of metal, currency and stock pieces, oldest first:
 *  { k, day, at, w (750 g; a count for fx), q (pieces, for p:…), inv, no, opening, adj, count, buy } */
export function flows(st) {
  const P = new Map((st.products || []).map(p => [p.id, p])), H = st.hold || {}, L = [];
  const add = (k, day, s, w, x) => L.push({ k, day, w: rnd(k, s * w), ...x });
  // opening: what was there before the first invoice (settings «hold» and each model's opening count)
  if (+H.melt) add("melt", 0, 1, +H.melt, { opening: 1 }); if (+H.misc) add("misc", 0, 1, +H.misc, { opening: 1 });
  for (const [c, n] of Object.entries(H.fx || {})) if (+n) add("fx:" + c, 0, 1, +n, { opening: 1 });
  for (const p of P.values()) { let q = 0, w = 0; for (const v of p.variants || []) { const n = r0(v.open); q += n; w += n * (+v.weight || 0); }
    if (q) add("p:" + p.id, 0, 1, to750(w, p.karat || 18), { q, opening: 1 }); }
  for (const raw of st.invoices || []) { const i = invCalc(raw), x = { inv: raw.id, no: raw.no, at: raw.c || raw.u || 0 }, sg = d => d === "in" ? 1 : -1;
    for (const l of i.items) if (l.productId && P.has(l.productId)) add("p:" + l.productId, raw.day, sg(l.dir), l.w750, { ...x, q: sg(l.dir) * Math.max(1, r0(l.qty) || 1) });
    for (const l of i.melt) add(l.type === "mt" ? "misc" : "melt", raw.day, sg(l.dir), l.w750, x);
    for (const l of i.misc) add("misc", raw.day, sg(l.dir), l.w750, x);
    for (const l of i.buys) add("misc", raw.day, 1, l.w750, { ...x, buy: 1 });
    for (const l of i.fx) add("fx:" + l.cur, raw.day, sg(l.dir), +l.n || 0, x); }
  for (const c of st.counts || []) for (const l of c.lines || []) if (l.adj) add(l.k, c.day, 1, l.dw || 0, { q: l.dq || 0, adj: 1, count: c.id, at: l.adj.at || 0 });
  return L.sort((a, b) => a.day - b.day || (a.at || 0) - (b.at || 0));
}
/** opening → in → out → adjustments → closing for days s..e, per kind, and «pieces» as the sum of every product */
export function flowSummary(rows, s, e) {
  const T = {}, get = k => T[k] || (T[k] = { k, open: 0, in: 0, out: 0, adj: 0, close: 0, qOpen: 0, qClose: 0, rows: [] });
  for (const r of rows) for (const k of r.k.startsWith("p:") ? [r.k, "pieces"] : [r.k]) { const X = get(k), q = r.q || 0;
    if (r.day < s) { X.open += r.w; X.qOpen += q; } else if (r.day > e) continue;
    else { if (r.adj) X.adj += r.w; else if (r.w >= 0) X.in += r.w; else X.out -= r.w; X.rows.push(r); }
    X.qClose += q; }
  for (const X of Object.values(T)) { const k = X.k; X.open = rnd(k, X.open); X.in = rnd(k, X.in); X.out = rnd(k, X.out); X.adj = rnd(k, X.adj); X.close = rnd(k, X.open + X.in - X.out + X.adj); }
  return T;
}
/** what the books say is there now (adjustments included), for the stock-take form: { k: { w, q } } */
export function systemNow(rows, today) {
  const T = flowSummary(rows, 0, today), o = {};
  for (const [k, X] of Object.entries(T)) if (k !== "pieces") o[k] = { w: X.close, q: X.qClose };
  return o;
}
/** one counted line: n = grams (melt, misc), a count (currency/coin) or pieces (a product). The weight difference of
 *  pieces is the missing/extra pieces at the average 750 weight the books hold for that product. */
export function countLine(k, sys, n) {
  const s = sys || { w: 0, q: 0 }; n = +n || 0;
  if (k.startsWith("p:")) { const dq = r0(n - s.q), per = s.q > 0 ? s.w / s.q : 0; return { k, sysW: s.w, sysQ: s.q, n, dq, dw: g3(dq * per) }; }
  return { k, sysW: s.w, sysQ: 0, n, dq: 0, dw: rnd(k, n - s.w) };
}
