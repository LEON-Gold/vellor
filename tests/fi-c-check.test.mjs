// FI phase C, tab ۲'s own checks (independent of tab ۱'s fi-c.test.mjs): one shop's month worked out by hand.
// node tests/fi-c-check.test.mjs
import * as FC from "../js/fi-c.js?v=1";
import * as C from "../js/calc.js?v=25";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// opening: 4 rings (18k, 3 g each = 12 g), no earrings, 20 g melt, 100 dollars
const products = [{ id: "R", name: "انگشتر", karat: 18, variants: [{ id: "r1", weight: 3, open: 4 }] }, { id: "E", name: "گوشواره", karat: 21, variants: [{ id: "e1", weight: 1.2, open: 0 }] }];
const hold = { melt: 20, misc: 0, fx: { usd: 100 } };
const invoices = [
  // day 200: 5 earrings in from the supplier, 6 g of 21k = 6 × 875 / 750 = 7.000 g of 750
  { id: "j1", day: 200, no: 1, items: [{ dir: "in", mode: "g", productId: "E", variantId: "e1", qty: 5, weight: 6, karat: 21 }] },
  // day 210: 2 rings sold, 6 g
  { id: "j2", day: 210, no: 2, items: [{ dir: "out", mode: "r", productId: "R", variantId: "r1", qty: 2, weight: 6, karat: 18 }] },
  // day 220: 5 g melt of 900 in = 6.000 g of 750; 2 g melt of 750 out; 2 g of old 18k gold bought from a customer → misc
  { id: "j3", day: 220, no: 3, melt: [{ dir: "in", type: "ab", weight: 5, purity: 900 }, { dir: "out", type: "ab", weight: 2, purity: 750 }], buys: [{ weight: 2, karat: 18, mode: "r", price: 1 }] },
  // day 230: one ring comes back (a return), 3 g
  { id: "j4", day: 230, no: 4, items: [{ dir: "in", ret: true, mode: "r", productId: "R", variantId: "r1", qty: 1, weight: 3, karat: 18 }] },
  // day 240: 50 dollars paid out
  { id: "j5", day: 240, no: 5, fx: [{ dir: "out", cur: "usd", n: 50 }] }];
const st = { products, invoices, hold, counts: [] };
const rows = FC.flows(st), T = FC.flowSummary(rows, 0, 999);

check("rings: 4 − 2 + 1 returned = 3 pieces, 12 − 6 + 3 = 9 g", T["p:R"].qClose === 3 && near(T["p:R"].close, 9), JSON.stringify({ q: T["p:R"].qClose, w: T["p:R"].close }));
check("earrings: 5 pieces, 21k 6 g = 7.000 g of 750", T["p:E"].qClose === 5 && near(T["p:E"].close, 7), JSON.stringify({ q: T["p:E"].qClose, w: T["p:E"].close }));
check("all pieces: 8 pieces, 9 + 7 = 16 g", T.pieces.qClose === 8 && near(T.pieces.close, 16), JSON.stringify({ q: T.pieces.qClose, w: T.pieces.close }));
// in/out are read over a real range (day 1 on): the app only asks for day/week/month ranges. Over a range that starts at
// day 0 the opening rows (day 0) land in «in»; closing is still right (noted to tab ۱, 2026-12-09).
const T1 = FC.flowSummary(rows, 1, 999);
check("melt: opening 20 + 6 (5 g of 900) − 2 = 24 g", near(T1.melt.open, 20) && near(T1.melt.in, 6) && near(T1.melt.out, 2) && near(T1.melt.close, 24) && near(T.melt.close, 24), JSON.stringify({ o: T1.melt.open, in: T1.melt.in, out: T1.melt.out, c: T1.melt.close }));
check("misc: 2 g old gold bought", near(T.misc.close, 2));
check("dollars: 100 − 50 = 50", T["fx:usd"].close === 50);
check("the same as stock() and holdings()", C.stock(products, invoices).R.qty === 3 && near(C.holdings(invoices, hold).melt, 24), JSON.stringify({ q: C.stock(products, invoices).R.qty, m: C.holdings(invoices, hold).melt }));
// two periods: up to day 215, then 216 on
{ const a = FC.flowSummary(rows, 0, 215), b = FC.flowSummary(rows, 216, 999);
  check("days ..215: rings 2 pieces 6 g, melt 20 untouched", a["p:R"].qClose === 2 && near(a["p:R"].close, 6) && near(a.melt.close, 20));
  check("days 216..: opens where the first ended; the returned ring counts as in (3 g), melt in 6 out 2", near(b["p:R"].open, 6) && b["p:R"].qOpen === 2 && near(b["p:R"].in, 3) && near(b["p:R"].out, 0) && near(b.melt.open, 20) && near(b.melt.in, 6) && near(b.melt.out, 2), JSON.stringify({ o: b["p:R"].open, i: b["p:R"].in, m: [b.melt.open, b.melt.in, b.melt.out] })); }
// stock-take on day 250: 2 rings found (books 3), 24.5 g melt (books 24), 50 dollars (right)
{ const sys = FC.systemNow(rows, 250);
  const r = FC.countLine("p:R", sys["p:R"], 2), m = FC.countLine("melt", sys.melt, 24.5), u = FC.countLine("fx:usd", sys["fx:usd"], 50);
  check("count: one ring missing = −1 piece, −3 g (9 g ÷ 3 pieces)", r.dq === -1 && near(r.dw, -3), JSON.stringify(r));
  check("count: melt +0.5 g; dollars right", near(m.dw, 0.5) && u.dw === 0, JSON.stringify({ m: m.dw, u: u.dw }));
  const adj = { at: 1, by: "owner" };
  const both = FC.flowSummary(FC.flows({ ...st, counts: [{ id: "k1", day: 250, lines: [{ ...r, adj }, { ...m, adj }, u] }] }), 1, 999);
  check("after «اصلاح» on both: rings 2 pieces 6 g, melt 24.5 g", both["p:R"].qClose === 2 && near(both["p:R"].close, 6) && near(both.melt.close, 24.5), JSON.stringify({ q: both["p:R"].qClose, w: both["p:R"].close, m: both.melt.close }));
  check("corrections show as «اصلاح», not as sale or purchase", near(both["p:R"].adj, -3) && near(both["p:R"].out, 6) && near(both.melt.adj, 0.5) && near(both.melt.in, 6), JSON.stringify({ a: both["p:R"].adj, o: both["p:R"].out }));
  const later = FC.flowSummary(FC.flows({ ...st, counts: [{ id: "k1", day: 250, lines: [{ ...r, adj }] }] }), 0, 245);
  check("a report up to day 245 does not see the day-250 correction", later["p:R"].qClose === 3 && near(later["p:R"].adj, 0)); }

console.log(fails ? `\n${fails} FAIL` : "\nall ok");
process.exit(fails ? 1 : 0);
