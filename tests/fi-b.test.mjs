// FI Phase B, party aging (logic only, no browser): FIFO matching, buckets by document day and by due date, settlement
// time, and the rule that every aging total equals balance() to the rial / milligram.
// node tests/fi-b.test.mjs
import * as FI from "../js/fi.js?v=1";
import * as C from "../js/calc.js?v=25";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };
const mv = (day, r, extra = {}) => ({ day, at: day, r, g: 0, fx: {}, ...extra });

// 1. payments settle the oldest documents first
{ const a = FI.aging([mv(10, 100, { inv: "a" }), mv(20, 50, { inv: "b" }), mv(30, -120, { pay: "p" })], "r", 40);
  check("FIFO: 120 paid clears a (100) and 20 of b", a.total === 30 && a.items.length === 1 && a.items[0].inv === "b" && a.items[0].left === 30, JSON.stringify(a.items));
  check("bucket by document day (b is 20 days old → 0–30)", a.by[0] === 30 && a.by.slice(1).every(v => v === 0));
  check("settlement time: a stayed open 20 days", a.settled === 1 && a.avgDays === 20, String(a.avgDays)); }
// 2. overpaying turns the balance the other way
{ const a = FI.aging([mv(1, 100, { inv: "a" }), mv(5, -130, { inv: "b" })], "r", 10);
  check("overpay: shop owes 30 from document b", a.sign === -1 && a.total === 30 && a.items[0].inv === "b"); }
// 3. due dates: not yet due, overdue buckets, none
{ const a = FI.aging([mv(100, 10, { inv: "x", due: 300 }), mv(100, 20, { inv: "y", due: 150 }), mv(100, 40, { inv: "z" })], "r", 200);
  check("due: x not yet due, y 50 days overdue (31–60), z no due date", a.due.notDue === 10 && a.due.over[1] === 20 && a.due.noDue === 40, JSON.stringify(a.due));
  check("by document day all 100 days old (91–180)", a.by[3] === 70); }
// 4. grams round to 0.001 like calc.js
{ const a = FI.aging([{ day: 1, at: 1, r: 0, g: 1.2345, fx: {} }, { day: 2, at: 2, r: 0, g: -0.2345, fx: {} }], "g", 3);
  check("grams: 1.2345 − 0.2345 leaves 1.000", Math.abs(a.total - 1) < 1e-9, String(a.total)); }
// 5. currencies and coins have their own aging
{ const a = FI.aging([{ day: 1, at: 1, r: 0, g: 0, fx: { usd: 100 } }, { day: 9, at: 9, r: 0, g: 0, fx: { usd: -40 } }], "usd", 10);
  check("fx: 60 usd left", a.total === 60 && a.sign === 1); }
// 6. aging totals equal balance() on real invoices, opening balances included
{ const party = { id: "P", openR: 5000, openG: 0.5, openFx: { usd: 10 } };
  const invoices = [
    { id: "i1", partyId: "P", day: 100, no: 1, pays: [{ dir: "out", method: "cash", amount: 3000000 }] },
    { id: "i2", partyId: "P", day: 120, no: 2, due: "۱۴۰۵/۰۱/۰۱", pays: [{ dir: "in", method: "cash", amount: 1000000 }] },
    { id: "i3", partyId: "Q", day: 120, no: 3, pays: [{ dir: "in", method: "cash", amount: 7 }] }];
  const payments = [{ id: "p1", partyId: "P", day: 130, dir: "in", unit: "g", amount: 0.2 }, { id: "p2", partyId: "P", day: 131, dir: "in", unit: "usd", amount: 4 }];
  const b = C.balance("P", invoices, payments, party), M = FI.movements(party, invoices, payments);
  for (const u of ["r", "g", "usd"]) { const a = FI.aging(M, u, 200), want = u === "r" ? b.r : u === "g" ? b.g : b.fx[u] || 0;
    check(`aging ${u} equals balance()`, Math.abs(a.sign * a.total - want) < 1e-6, `${a.sign * a.total} vs ${want}`); }
  check("opening counted as «مانده‌ی قبلی», not as a day bucket", FI.movements(party, invoices, payments)[0].opening === 1);
  check("other parties' documents left out", !M.some(m => m.inv === "i3"));
  const L = FI.parties({ parties: [party, { id: "Q" }], invoices, payments }, 200), T = FI.agingTotals(L);
  check("shop totals split owed-to-us / we-owe", !!T.r && (T.r.dr || T.r.cr) && Object.keys(T).includes("usd")); }
// 7. due dates typed in Persian digits are read
check("dueDay reads ۱۴۰۵/۰۱/۰۱", FI.dueDay("۱۴۰۵/۰۱/۰۱") > 0 && FI.dueDay("") === 0 && FI.dueDay("نامعتبر") === 0);

console.log(fails ? `\n${fails} FAIL` : "\nall ok");
process.exit(fails ? 1 : 0);
