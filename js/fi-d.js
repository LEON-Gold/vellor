// Vellor FI phase D (owner «تایید» 2026-12-09): profit and cash, read only. No new formula: profit is the shop's own margin
// from calc.js (invCalc lines and report()), money is tillCalc's routing of every pay, expense and transfer. This file only
// groups those figures by month, party, supplier and account, and keeps the source document of each one for drill-down.
import { r0, g3, invCalc, report, tillCalc } from "./calc.js?v=27";
import * as J from "./jalali.js";
import { parties, agingTotals } from "./fi.js?v=1";

/** the Jalali month `off` months from the one containing `day`: { s, e, y, m } */
export function month(day, off = 0) {
  let [y, m] = J.d2j(day); m += off; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; }
  const [s, e] = J.monthRange(J.j2d(y, m, 1)); return { s, e, y, m };
}
const inRange = (d, s, e) => d >= s && d <= e;
const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };

/** profit of days s..e exactly as report() counts it, plus who it came from.
 *  R: report() itself (profitR = marginR + marginG × avg, the shop's method).
 *  customers: per invoice party, the invoices' marginR / marginG (after their discounts), with the invoice list.
 *  suppliers: per sold line, the supplier who delivered that product (the latest receipt of it on or before the sale day,
 *  else its first receipt). The line's own margin is used; invoice discounts are not a supplier's, so they stay on one row
 *  of their own. Every group sums back to the month total, and `check` says so. */
export function profit(st, s, e) {
  const R = report(st, s, e), avg = R.price || 0;
  const all = st.invoices.filter(i => !i.del), I = all.filter(i => inRange(i.day, s, e)).map(raw => ({ raw, i: invCalc(raw) }));
  const cust = {};
  for (const { i } of I) {
    if (!i.marginR && !i.marginG && !i.saleR && !i.saleG) continue;
    const k = i.partyId || "-", C = cust[k] || (cust[k] = { id: k, n: 0, saleR: 0, saleG: 0, marginR: 0, marginG: 0, noCost: 0, inv: [] });
    C.n++; C.saleR += i.saleR; C.saleG = g3(C.saleG + i.saleG); C.marginR += i.marginR; C.marginG = g3(C.marginG + i.marginG); C.noCost += i.noCost;
    C.inv.push({ id: i.id, no: i.no, day: i.day, marginR: i.marginR, marginG: i.marginG, saleR: i.saleR, saleG: i.saleG });
  }
  // receipts of each product, oldest first, to find who supplied a sold piece
  const rec = {};
  for (const raw of all) for (const l of invCalc(raw).items) if (l.productId && l.dir === "in" && !l.ret) (rec[l.productId] || (rec[l.productId] = [])).push({ day: raw.day, at: raw.c || raw.u || 0, partyId: raw.partyId || "-" });
  for (const L of Object.values(rec)) L.sort((a, b) => a.day - b.day || a.at - b.at);
  const who = (pid, d) => { const L = rec[pid]; if (!L) return null; let w = L[0]; for (const x of L) if (x.day <= d) w = x; return w.partyId; };
  const sup = {}, disc = { r: 0, g: 0, inv: [] };
  for (const { i } of I) {
    for (const l of i.items) {
      const sold = l.dir !== "in" && !l.ret, back = l.dir === "in" && l.ret; if (!sold && !back) continue;
      const sg = sold ? 1 : -1, k = !l.productId ? "~manual" : who(l.productId, i.day) || "~open";
      const X = sup[k] || (sup[k] = { id: k, n: 0, qty: 0, marginR: 0, marginG: 0, lines: [] });
      X.n++; X.qty += sg * (l.qty || 1); X.marginR += sg * (l.marginR || 0); X.marginG = g3(X.marginG + sg * (l.marginG || 0));
      X.lines.push({ inv: i.id, no: i.no, day: i.day, productId: l.productId, back, marginR: sg * (l.marginR || 0), marginG: g3(sg * (l.marginG || 0)) });
    }
    const dR = i.disc || 0, dG = i.kind === "g" ? g3(i.discG || 0) : 0;
    if (dR || dG) { disc.r -= dR; disc.g = g3(disc.g - dG); disc.inv.push({ id: i.id, no: i.no, day: i.day, r: -dR, g: -dG }); }
  }
  const val = x => r0(x.marginR + x.marginG * avg); // the same conversion report() uses for profitR
  const customers = Object.values(cust).map(x => ({ ...x, marginR: r0(x.marginR), total: val(x) })).sort((a, b) => b.total - a.total);
  const suppliers = Object.values(sup).map(x => ({ ...x, marginR: r0(x.marginR), total: val(x) })).sort((a, b) => b.total - a.total);
  const sumR = L => r0(L.reduce((a, x) => a + x.marginR, 0)), sumG = L => g3(L.reduce((a, x) => a + x.marginG, 0));
  const check = { cust: Math.abs(sumR(customers) - R.marginR) < 1 && Math.abs(sumG(customers) - R.marginG) < 0.0005,
    sup: Math.abs(sumR(suppliers) + disc.r - R.marginR) < 1 && Math.abs(g3(sumG(suppliers) + disc.g) - R.marginG) < 0.0005 };
  return { R, avg, customers, suppliers, disc, check, n: I.length };
}

/** profit of the last `n` months up to the one containing `day`, newest first: the report() figures only */
export function trend(st, day, n = 6) {
  const L = [];
  for (let k = 0; k > -n; k--) { const M = month(day, k), R = report(st, M.s, M.e); L.push({ ...M, n: R.n, profitR: R.profitR, expR: R.expR, netR: R.netR, plR: R.pl.totalR, price: R.price }); }
  return L;
}

/** money per account for days s..e. Each pay, expense and transfer is sent through tillCalc on its own (accounts at zero),
 *  so it lands on exactly the account the till screen uses. In and out are operating money; transfers between the shop's
 *  own accounts are kept apart: they are neither income nor expense and net to zero over all accounts.
 *  A transfer with no «from» is a «پی» service settling what it owed (js/paysvc.js): money that arrives, so it counts as in.
 *  open: tillCalc's balance at the end of day s−1; close = open + in − out + xin − xout, checked against tillCalc at e. */
export function cash(st, accounts, transfers, s, e) {
  const zero = accounts.map(a => ({ ...a, open: 0 })), A = {};
  for (const a of accounts) A[a.id] = { a, open: 0, in: 0, out: 0, xin: 0, xout: 0, close: 0, src: [] };
  const route = (inv, exp, xf) => tillCalc(inv, exp, zero, 0, xf).list.filter(x => x && x.bal);
  const inv = st.invoices.filter(i => !i.del), exp = st.expenses.filter(x => !x.del);
  for (const i of inv) { if (!inRange(i.day, s, e) || !(i.pays || []).length) continue;
    for (const dir of ["in", "out"]) { const P = (i.pays || []).filter(p => (p.dir === "out" ? "out" : "in") === dir); if (!P.length) continue;
      for (const x of route([{ ...i, pays: P }], [], [])) { const X = A[x.id]; if (!X) continue; X[x.bal > 0 ? "in" : "out"] += Math.abs(x.bal);
        X.src.push({ k: "inv", id: i.id, no: i.no, day: i.day, partyId: i.partyId, v: x.bal }); } } }
  for (const x0 of exp) { if (!inRange(x0.day, s, e)) continue;
    for (const x of route([], [x0], [])) { const X = A[x.id]; if (!X) continue; X.out += Math.abs(x.bal); X.src.push({ k: "exp", id: x0.id, day: x0.day, cat: x0.cat, note: x0.note, v: x.bal }); } }
  for (const t of transfers) { if (!inRange(t.day, s, e)) continue;
    for (const x of route([], [], [t])) { const X = A[x.id]; if (!X) continue; X[x.bal > 0 ? (t.from == null ? "in" : "xin") : "xout"] += Math.abs(x.bal); X.src.push({ k: "xfer", id: t.id, day: t.day, from: t.from, to: t.to, note: t.note, v: x.bal }); } }
  const before = d => ({ inv: inv.filter(i => i.day <= d), exp: exp.filter(x => x.day <= d), xf: transfers.filter(t => t.day <= d) });
  const B0 = before(s - 1), B1 = before(e), o = tillCalc(B0.inv, B0.exp, accounts, 0, B0.xf).list, c = tillCalc(B1.inv, B1.exp, accounts, 0, B1.xf).list;
  let ok = true;
  const list = accounts.map((a, k) => { const X = A[a.id]; X.open = r0(o[k].bal); X.close = r0(X.open + X.in - X.out + X.xin - X.xout); if (Math.abs(X.close - c[k].bal) >= 1) ok = false;
    X.src.sort((p, q) => p.day - q.day); return X; }).filter(X => !X.a.off || X.src.length || X.open || X.close);
  const T = list.reduce((t, X) => ({ in: t.in + X.in, out: t.out + X.out, xin: t.xin + X.xin, xout: t.xout + X.xout, open: t.open + X.open, close: t.close + X.close }), { in: 0, out: 0, xin: 0, xout: 0, open: 0, close: 0 });
  return { list, T, ok: ok && Math.abs(T.xin - T.xout) < 1 };
}

/** what others owe the shop and what the shop owes, per unit, from phase B (same numbers as the aging tab) */
export function position(st, today) {
  const T = agingTotals(parties(st, today)), out = {};
  for (const [u, x] of Object.entries(T)) out[u] = { dr: x.dr ? x.dr.total : 0, cr: x.cr ? x.cr.total : 0, nDr: x.dr ? x.dr.n : 0, nCr: x.cr ? x.cr.n : 0 };
  for (const u of Object.keys(out)) out[u].net = u === "r" ? r0(out[u].dr - out[u].cr) : u === "g" ? g3(out[u].dr - out[u].cr) : out[u].dr - out[u].cr;
  return out;
}
