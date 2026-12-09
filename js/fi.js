// Vellor FI (owner «تایید» 2026-12-09, phases B–E): read-only analysis on top of the existing books. Nothing here writes
// records or changes a formula: every figure comes from calc.js (invCalc, balance, stock, holdings, report) and is rounded
// the same way (rials whole with r0, grams to 0.001 with g3). Every result carries the invoice it came from, so a screen can
// always open the source row.
import { r0, g3, latin, FX, invCalc, normalize, lab } from "./calc.js?v=25";
import * as J from "./jalali.js";

const ZERO = { r: 1, g: 0.0005 }; // below these a balance counts as settled, as everywhere in the app
const isZero = (u, v) => Math.abs(v) < (ZERO[u] ?? 1e-9);
const round = (u, v) => u === "r" ? r0(v) : u === "g" ? g3(v) : Math.round(v * 100) / 100;
/** a due date typed on an invoice (۱۴۰۵/۱۰/۰۱) as a day number, or 0 */
export const dueDay = s => { if (!s) return 0; const d = J.parse(latin(String(s))); return d || 0; };

// ---------- B. party intelligence ----------
/** every movement of one party, oldest first: { day, at, inv (id), no, due, r, g, fx{} } (opening first, day 0) */
export function movements(party, invoices, payments) {
  const L = [];
  const o = { r: r0(party.openR), g: g3(party.openG), fx: { ...(party.openFx || {}) } };
  if (!isZero("r", o.r) || !isZero("g", o.g) || Object.values(o.fx).some(v => v)) L.push({ day: 0, at: 0, opening: 1, ...o });
  for (const raw of invoices) if (raw.partyId === party.id) { const i = invCalc(raw);
    L.push({ day: i.day, at: i.c || i.u || 0, inv: i.id, no: i.no, due: dueDay(i.due), r: i.r, g: i.g, fx: { ...i.fxd } }); }
  for (const p of payments) if (p.partyId === party.id) { const s = p.dir === "in" ? -1 : 1, m = { day: p.day, at: p.u || 0, pay: p.id, r: 0, g: 0, fx: {} };
    if (p.unit === "g") m.g = g3(s * (+p.amount || 0)); else if (FX[p.unit]) m.fx[p.unit] = s * (+p.amount || 0); else m.r = s * r0(p.amount); L.push(m); }
  return L.sort((a, b) => a.day - b.day || a.at - b.at);
}
/** FIFO matching in one unit (r, g or a currency): what the party owes is made of the oldest unpaid documents; each payment
 *  the other way settles the oldest first. When the shop owes the party, the same is done the other way round. Returns the
 *  open items (with what is left of each) and the settled ones (with the day they were finished, for settlement time). */
export function fifo(moves, u) {
  const val = m => u === "r" || u === "g" ? m[u] : (m.fx[u] || 0);
  let open = [], sign = 0; const done = [];
  for (const m of moves) {
    const v = val(m); if (isZero(u, v)) continue;
    const s = Math.sign(v), item = amt => ({ ...pick(m), amt, left: amt });
    if (!open.length) { sign = s; open.push(item(Math.abs(v))); continue; }
    if (s === sign) { open.push(item(Math.abs(v))); continue; }
    let pay = Math.abs(v); // the other way: settles the oldest items first
    while (pay > 0 && open.length) { const it = open[0], take = Math.min(it.left, pay); it.left = round(u, it.left - take); pay = round(u, pay - take);
      if (isZero(u, it.left)) { done.push({ ...it, left: 0, settledDay: m.day, days: Math.max(0, m.day - it.day) }); open.shift(); } }
    if (!isZero(u, pay)) { sign = s; open = [item(pay)]; } // paid more than was owed: the rest runs the other way
  }
  open = open.filter(x => !isZero(u, x.left));
  return { sign: open.length ? sign : 0, open, done };
}
const pick = m => ({ day: m.day, at: m.at, inv: m.inv, pay: m.pay, no: m.no, due: m.due, opening: m.opening });
export const BUCKETS = [[0, 30, "۰ تا ۳۰ روز"], [31, 60, "۳۱ تا ۶۰"], [61, 90, "۶۱ تا ۹۰"], [91, 180, "۹۱ تا ۱۸۰"], [181, Infinity, "بیش از ۱۸۰"]];
const bucketOf = days => BUCKETS.findIndex(([a, b]) => days >= a && days <= b);
/** aging of one unit for one party on day `today`: by the document's own day, and separately by its due date when it has
 *  one (not yet due / overdue by buckets). Opening balances have no day: they count as «مانده از قبل». */
export function aging(moves, u, today) {
  const F = fifo(moves, u), by = BUCKETS.map(() => 0), due = { notDue: 0, noDue: 0, over: BUCKETS.map(() => 0) }; let opening = 0;
  for (const it of F.open) {
    if (it.opening) opening = round(u, opening + it.left); else by[bucketOf(today - it.day)] = round(u, by[bucketOf(today - it.day)] + it.left);
    if (!it.due) due.noDue = round(u, due.noDue + it.left); else if (it.due >= today) due.notDue = round(u, due.notDue + it.left); else { const k = bucketOf(today - it.due); due.over[k] = round(u, due.over[k] + it.left); }
  }
  const total = round(u, F.open.reduce((a, x) => a + x.left, 0));
  // settlement time: how long fully paid documents stayed open, weighted by their size (opening balances left out)
  const S = F.done.filter(x => !x.opening), w = S.reduce((a, x) => a + x.amt, 0);
  return { u, sign: F.sign, total, opening, by, due, items: F.open, settled: S.length, avgDays: w ? Math.round(S.reduce((a, x) => a + x.days * x.amt, 0) / w) : null };
}
/** every party's picture on `today`: balance in rials, grams and each currency (the same numbers as balance()), aging of
 *  each, last activity, document count. `who`: "dr" what others owe us, "cr" what we owe. */
export function parties(st, today) {
  return st.parties.map(p => {
    const M = movements(p, st.invoices, st.payments), units = ["r", "g", ...new Set(M.flatMap(m => Object.keys(m.fx)))];
    const A = {}; for (const u of units) { const a = aging(M, u, today); if (!isZero(u, a.total) || a.settled) A[u] = a; }
    const docs = M.filter(m => !m.opening);
    return { p, A, last: docs.length ? docs[docs.length - 1].day : 0, n: docs.length };
  });
}
/** the shop-wide aging: sums each unit's buckets over all parties, split into what is owed to us and what we owe */
export function agingTotals(list) {
  const T = {};
  for (const { A } of list) for (const [u, a] of Object.entries(A)) { if (isZero(u, a.total)) continue;
    const side = a.sign > 0 ? "dr" : "cr", X = (T[u] || (T[u] = {}))[side] || (T[u][side] = { total: 0, opening: 0, by: BUCKETS.map(() => 0), over: BUCKETS.map(() => 0), notDue: 0, noDue: 0, n: 0 });
    X.n++; X.total = round(u, X.total + a.total); X.opening = round(u, X.opening + a.opening); X.notDue = round(u, X.notDue + a.due.notDue); X.noDue = round(u, X.noDue + a.due.noDue);
    a.by.forEach((v, k) => X.by[k] = round(u, X.by[k] + v)); a.due.over.forEach((v, k) => X.over[k] = round(u, X.over[k] + v)); }
  return T;
}
