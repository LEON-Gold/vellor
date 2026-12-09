// FI Phase C, gold & stock flow and stock-take (logic only): the flow ends where holdings()/stock() end, periods add up,
// adjustments exist only on lines the owner marked, and counted differences are worked out the calc.js way.
// node tests/fi-c.test.mjs
import * as FC from "../js/fi-c.js?v=1";
import * as C from "../js/calc.js?v=25";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x && !ok ? "  " + x : "")); if (!ok) fails++; };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

const products = [{ id: "A", name: "انگشتر", karat: 18, variants: [{ id: "a1", weight: 2, open: 3 }] }, { id: "B", name: "گوشواره ۲۱", karat: 21, variants: [{ id: "b1", weight: 1.5, open: 0 }] }];
const hold = { melt: 10, misc: 1.5, fx: { usd: 100 } };
const invoices = [
  { id: "i1", day: 100, no: 1, items: [{ dir: "out", mode: "r", productId: "A", variantId: "a1", qty: 1, weight: 2, karat: 18 }] },
  { id: "i2", day: 110, no: 2, items: [{ dir: "in", mode: "g", productId: "B", variantId: "b1", qty: 2, weight: 3, karat: 21 }], melt: [{ dir: "out", type: "ab", weight: 4, purity: 750 }] },
  { id: "i3", day: 130, no: 3, buys: [{ weight: 1.234, karat: 18, mode: "r", price: 1 }], misc: [{ dir: "out", weight: 0.5, karat: 18 }], fx: [{ dir: "out", cur: "usd", n: 30 }] },
  { id: "i4", day: 140, no: 4, items: [{ dir: "out", mode: "r", qty: 1, weight: 9, karat: 18 }] }]; // a free piece, not from stock
const st = { products, invoices, hold, counts: [] };
const rows = FC.flows(st), H = C.holdings(invoices, hold), SK = C.stock(products, invoices), T = FC.flowSummary(rows, 0, 999);

check("melt ends where holdings() ends", near(T.melt.close, H.melt), `${T.melt.close} vs ${H.melt}`);
check("misc ends where holdings() ends (old gold bought counts as misc)", near(T.misc.close, H.misc), `${T.misc.close} vs ${H.misc}`);
check("usd ends where holdings() ends", near(T["fx:usd"].close, H.fx.usd), `${T["fx:usd"].close} vs ${H.fx.usd}`);
check("pieces of A end at stock() qty", T["p:A"].qClose === SK.A.qty && T["p:B"].qClose === SK.B.qty, JSON.stringify([T["p:A"].qClose, SK.A.qty, T["p:B"].qClose, SK.B.qty]));
check("pieces in 750: 21-karat 3 g in = 3.5 g", near(T["p:B"].in, 3.5), String(T["p:B"].in));
check("a free piece (no product) is not stock", !rows.some(r => r.inv === "i4"));
check("pieces total = sum of products", near(T.pieces.close, C.g3(T["p:A"].close + T["p:B"].close)));
// periods: the end of one is the opening of the next
{ const a = FC.flowSummary(rows, 0, 120), b = FC.flowSummary(rows, 121, 999);
  check("closing of days ..120 = opening of days 121..", ["melt", "misc", "fx:usd", "p:A", "pieces"].every(k => near(a[k].close, b[k].open)));
  check("opening + in − out + adj = closing", Object.values(T).every(X => near(X.close, X.k.startsWith("fx:") ? Math.round((X.open + X.in - X.out + X.adj) * 100) / 100 : C.g3(X.open + X.in - X.out + X.adj)))); }
// stock-take
{ const sys = FC.systemNow(rows, 999);
  const m = FC.countLine("melt", sys.melt, 5.9), p = FC.countLine("p:A", sys["p:A"], 1), u = FC.countLine("fx:usd", sys["fx:usd"], 70);
  check("melt counted 5.9 vs 6 → −0.1 g", near(m.dw, -0.1), String(m.dw));
  check("ring counted 1 vs 2 pieces → −1 piece at the book's 750 weight", p.dq === -1 && near(p.dw, -2), JSON.stringify(p));
  check("usd counted as the book says → no difference", u.dw === 0);
  const notMarked = FC.flows({ ...st, counts: [{ id: "c1", day: 150, lines: [m, p] }] });
  check("a stock-take alone changes nothing", near(FC.flowSummary(notMarked, 0, 999).melt.close, T.melt.close));
  const marked = FC.flows({ ...st, counts: [{ id: "c1", day: 150, lines: [{ ...m, adj: { at: 1, by: "o" } }, p] }] }), M = FC.flowSummary(marked, 0, 999);
  check("only the line the owner marked adjusts (melt 6 → 5.9, ring untouched)", near(M.melt.close, 5.9) && near(M.melt.adj, -0.1) && near(M["p:A"].close, T["p:A"].close), JSON.stringify(M.melt));
  check("the adjustment is not counted as in/out", near(M.melt.out, T.melt.out) && near(M.melt.in, T.melt.in)); }

console.log(fails ? `\n${fails} FAIL` : "\nall ok");
process.exit(fails ? 1 : 0);
