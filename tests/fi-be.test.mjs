// FI phases B–E, tab ۲'s own checks (independent of tab ۱'s tests): real invoices go through invCalc, and every expected
// number below was worked out by hand in the comment next to it.
// node tests/fi-be.test.mjs
import * as FI from "../js/fi.js?v=1";
import * as C from "../js/calc.js?v=25";
import * as J from "../js/jalali.js";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };
const D = J.parse("1405/09/18");               // «today» for every check
const P = 100000000;                            // 18k gram price on every invoice
const sale = (id, day, w, extra = {}) => ({ id, partyId: "M", day, no: id, price: P, items: [{ dir: "out", mode: "r", qty: 1, weight: w, karat: 18 }], ...extra });
const paid = (id, day, amount, extra = {}) => ({ id, partyId: "M", day, no: id, pays: [{ dir: "in", method: "cash", amount }], ...extra });

// ================= phase B: party aging =================
// Maryam: opening 2,000,000 owed; i1 (D−100) 1 g = 100,000,000, due D−70; i2 (D−40) 0.5 g = 50,000,000, due D+10;
// i3 (D−10) pays 120,000,000.  FIFO: opening 2,000,000 first, then i1 100,000,000 (open 90 days), 18,000,000 off i2.
// Left: i2 32,000,000, 40 days old (31–60), due in 10 days (not yet due).  2M + 100M + 50M − 120M = 32,000,000.
{ const M = { id: "M", openR: 2000000 };
  const inv = [sale("i1", D - 100, 1, { due: J.str(D - 70) }), sale("i2", D - 40, 0.5, { due: J.str(D + 10) }), paid("i3", D - 10, 120000000)];
  check("B: sale lines priced as by hand (1 g = 100,000,000)", C.invCalc(inv[0]).r === 100000000 && C.invCalc(inv[1]).r === 50000000, C.invCalc(inv[0]).r);
  const a = FI.aging(FI.movements(M, inv, []), "r", D), b = C.balance("M", inv, [], M);
  check("B: 32,000,000 left, owed to us, = balance()", a.sign === 1 && a.total === 32000000 && b.r === 32000000, JSON.stringify({ t: a.total, b: b.r }));
  check("B: what is left is i2 only, 32,000,000", a.items.length === 1 && a.items[0].inv === "i2" && a.items[0].left === 32000000, JSON.stringify(a.items.map(x => [x.inv, x.left])));
  check("B: by document day: 40 days old → «۳۱ تا ۶۰»", a.by[1] === 32000000 && a.by.reduce((s, v) => s + v, 0) === 32000000 && a.opening === 0, JSON.stringify(a.by));
  check("B: by due date: not yet due (due in 10 days), nothing overdue", a.due.notDue === 32000000 && a.due.over.every(v => v === 0) && a.due.noDue === 0, JSON.stringify(a.due));
  check("B: settlement time: i1 settled after 90 days; the opening is not counted", a.settled === 1 && a.avgDays === 90, JSON.stringify({ n: a.settled, d: a.avgDays }));
  // the same due date typed with Latin digits
  check("B: due dates in Latin and Persian digits read the same", FI.dueDay("1405/10/01") === FI.dueDay("۱۴۰۵/۱۰/۰۱") && FI.dueDay("1405/10/01") > D); }

// bucket edges: 30 days → 0–30, 31 → 31–60, 180 → 91–180, 181 → over 180; due today = not yet due, due yesterday = 1 day overdue
{ const inv = [sale("e30", D - 30, 0.01), sale("e31", D - 31, 0.02), sale("e180", D - 180, 0.03), sale("e181", D - 181, 0.04, { due: J.str(D - 1) }), sale("dT", D - 5, 0.05, { due: J.str(D) })];
  // 0.01 g = 1,000,000 … 0.05 g = 5,000,000
  const a = FI.aging(FI.movements({ id: "M" }, inv, []), "r", D);
  check("B: day 30 → «۰ تا ۳۰», day 31 → «۳۱ تا ۶۰» (with the 5-day one: 1M + 5M in the first)", a.by[0] === 6000000 && a.by[1] === 2000000, JSON.stringify(a.by));
  check("B: day 180 → «۹۱ تا ۱۸۰», day 181 → «بیش از ۱۸۰»", a.by[3] === 3000000 && a.by[4] === 4000000, JSON.stringify(a.by));
  check("B: due today is not overdue; due yesterday is 1 day overdue («۰ تا ۳۰»)", a.due.notDue === 5000000 && a.due.over[0] === 4000000 && a.due.noDue === 6000000, JSON.stringify(a.due)); }

// grams: ten sales of 0.1 g and one 1 g payment in gold settle to exactly zero (no 0.9999999 left over)
{ const mv = [...Array(10)].map((_, k) => ({ day: D - 20 + k, at: k, r: 0, g: 0.1, fx: {} })).concat([{ day: D, at: 99, r: 0, g: -1, fx: {} }]);
  const a = FI.aging(mv, "g", D);
  check("B: 10 × 0.1 g − 1 g = settled, nothing open", a.total === 0 && a.sign === 0 && a.items.length === 0 && a.settled === 10, JSON.stringify({ t: a.total, n: a.settled })); }

// same day: the payment typed first (earlier `at`) then the invoice: they cancel
{ const mv = [{ day: D, at: 2, inv: "s", r: 500, g: 0, fx: {} }, { day: D, at: 1, pay: "p", r: -500, g: 0, fx: {} }];
  const a = FI.aging(mv.sort((x, y) => x.day - y.day || x.at - y.at), "r", D);
  check("B: same-day payment and invoice cancel", a.total === 0 && a.sign === 0); }

// currencies and coins on invoices: 100 dollars given to a colleague (owes 100), 30 come back → owes 70 = balance().fx.usd
{ const inv = [{ id: "f1", partyId: "M", day: D - 50, fx: [{ dir: "out", cur: "usd", n: 100 }] }, { id: "f2", partyId: "M", day: D - 5, fx: [{ dir: "in", cur: "usd", n: 30 }] }];
  const b = C.balance("M", inv, [], { id: "M" }), a = FI.aging(FI.movements({ id: "M" }, inv, []), "usd", D);
  check("B: dollars: 100 − 30 = 70 left, the same as balance()", a.total === 70 && a.sign * a.total === (b.fx || {}).usd, JSON.stringify({ a: a.sign * a.total, b: b.fx }));
  check("B: the 70 left is from the 50-day-old document («۳۱ تا ۶۰»)", a.by[1] === 70, JSON.stringify(a.by));
  const L = FI.parties({ parties: [{ id: "M", name: "فقط دلار" }], invoices: inv, payments: [] }, D);
  check("B: a party who owes only dollars is in the list (rials and grams zero)", !!L[0].A.usd && !L[0].A.r && !L[0].A.g, Object.keys(L[0].A).join()); }

// shop totals over three parties: M owes 32,000,000 (above), N owes 4,000,000 (one sale 0.04 g, 200 days old), we owe O 5,000,000
{ const parties = [{ id: "M", openR: 2000000 }, { id: "N" }, { id: "O" }];
  const inv = [sale("i1", D - 100, 1), sale("i2", D - 40, 0.5), paid("i3", D - 10, 120000000), { ...sale("n1", D - 200, 0.04), partyId: "N" }, { ...paid("o1", D - 3, 5000000), partyId: "O" }];
  const T = FI.agingTotals(FI.parties({ parties, invoices: inv, payments: [] }, D));
  check("B: owed to us 36,000,000 from 2 parties: 32M in «۳۱ تا ۶۰», 4M in «بیش از ۱۸۰»", T.r.dr.total === 36000000 && T.r.dr.n === 2 && T.r.dr.by[1] === 32000000 && T.r.dr.by[4] === 4000000, JSON.stringify(T.r.dr));
  check("B: we owe 5,000,000 to 1 party, 3 days old", T.r.cr.total === 5000000 && T.r.cr.n === 1 && T.r.cr.by[0] === 5000000, JSON.stringify(T.r.cr)); }

console.log(fails ? `\n${fails} FAIL` : "\nall ok");
process.exit(fails ? 1 : 0);
