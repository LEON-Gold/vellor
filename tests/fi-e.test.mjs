// FI phase E, audit alerts and dashboard numbers (logic only, no browser): each check finds what it should and nothing
// else, finding ids stay the same between runs, the checks never change the records, and the dashboard totals equal balance().
// node tests/fi-e.test.mjs
import * as E from "../js/fi-e.js?v=1";
import * as C from "../js/calc.js?v=25";
import * as J from "../js/jalali.js";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };
const T = J.today(), D = 864e5, now = Date.now();
const line = (w, extra = {}) => ({ weight: w, karat: 18, wage: 10, qty: 1, dir: "out", ...extra });
const inv = (id, party, day, w, extra = {}) => ({ id, no: id, partyId: party, day, price: 1000000, c: now - (T - day) * D, u: now - (T - day) * D, items: [line(w)], ...extra });
const parties = [{ id: "A", name: "علی" }, { id: "B", name: "رضا" }, { id: "S", name: "تأمین" }];

const invoices = [
  inv("d1", "A", T - 3, 2), inv("d2", "A", T - 3, 2),                                  // duplicate pair
  inv("o1", "B", T - 90, 1, { due: J.str(T - 45) }),                                   // 45 days overdue, unpaid
  ...[1, 2, 3, 4, 5].map(k => inv("n" + k, "S", T - 100 + k, 1)), inv("big", "S", T - 10, 20), // 20× the usual 1 g
];
const products = [{ id: "P", name: "انگشتر", code: "12", variants: [{ id: "v1", size: "52", weight: 2, open: 0 }] }];
invoices.push(inv("sold", "A", T - 1, 2, { items: [line(2, { productId: "P", variantId: "v1" })] }));
// the log: d2 made 3 days ago, edited today (3 days later); o1 edited the same hour it was made
const before = { ...invoices[1], items: [line(1)] };
const log = [
  { id: "L1", col: "invoices", rid: "d2", act: "n", at: invoices[1].c, by: "u1", prev: null },
  { id: "L2", col: "invoices", rid: "d2", act: "e", at: now, by: "u1", prev: before },
  { id: "L3", col: "invoices", rid: "o1", act: "e", at: invoices[2].c + 3600e3, by: "u1", prev: { ...invoices[2] } },
  { id: "L4", col: "invoices", rid: "gone", act: "d", at: now, by: "u2", prev: inv("gone", "B", T - 5, 3) },
];
const st = { parties, invoices, payments: [], products, log, today: T, days: 1 };
const copy = JSON.stringify(st);
const F = E.audit(st), K = k => F.filter(f => f.kind === k);

check("dup: d1 and d2 found once", K("dup").length === 1 && K("dup")[0].id === "dup:d1+d2", JSON.stringify(K("dup").map(f => f.id)));
check("due: o1 overdue 45 days, «متوسط»", K("due").length === 1 && K("due")[0].inv === "o1" && K("due")[0].late === 45 && K("due")[0].sev === "mid", JSON.stringify(K("due").map(f => [f.inv, f.late, f.sev])));
const ed = K("edit");
check("edit: d2 edited 3 days after it was made", ed.some(f => f.inv === "d2" && f.age === 3 && f.act === "e"), JSON.stringify(ed.map(f => [f.inv, f.age])));
check("edit: the change to d2's account is its 1 g → 2 g difference", (() => { const f = ed.find(f => f.inv === "d2"), a = C.invCalc(before), b = C.invCalc(invoices[1]); return f && f.r === C.r0(b.r - a.r) && f.g === C.g3(b.g - a.g); })());
check("edit: same-hour edit of o1 is not flagged", !ed.some(f => f.inv === "o1"));
check("edit: a deleted invoice is «مهم» and marked gone", ed.some(f => f.inv === "gone" && f.act === "d" && f.sev === "high" && f.gone));
check("edit: N = 5 days lets the 3-day edit pass", !E.audit({ ...st, days: 5 }).some(f => f.kind === "edit" && f.inv === "d2"));
check("big: the 20 g invoice of S, and only it", K("big").length === 1 && K("big")[0].inv === "big" && K("big")[0].sev === "high", JSON.stringify(K("big").map(f => [f.inv, f.times])));
check("neg: ring model sold with none in stock → −1", K("neg").length === 1 && K("neg")[0].qty === -1 && K("neg")[0].inv === "sold", JSON.stringify(K("neg")));
E.setStockSource(() => [{ pid: "X", qty: -2, name: "از فاز C" }]);
check("neg: phase C's stock function is used when set", E.audit(st).filter(f => f.kind === "neg").map(f => f.id).join() === "neg:X:");
E.setStockSource(null);
check("every finding has id, severity, explanation, day", F.every(f => f.id && E.SEV[f.sev] && f.text && f.day));
check("ids are the same on a second run", E.audit(st).map(f => f.id).join() === F.map(f => f.id).join());
check("most serious first", F.every((f, k) => !k || ["high", "mid", "low"].indexOf(F[k - 1].sev) <= ["high", "mid", "low"].indexOf(f.sev)));
check("the checks changed no record", JSON.stringify(st) === copy);

// dashboard totals equal balance() party by party
const Tt = E.totals(st);
const want = parties.reduce((o, p) => { const b = C.balance(p.id, invoices, [], p); if (b.r > 0) o.dr += b.r; else o.cr -= b.r; return o; }, { dr: 0, cr: 0 });
check("receivables in rials = sum of positive balances", (Tt.U.r ? Tt.U.r.dr.sum : 0) === want.dr && (Tt.U.r ? Tt.U.r.cr.sum : 0) === want.cr, JSON.stringify([Tt.U.r && Tt.U.r.dr.sum, want]));
const [ms] = J.monthRange(T);
check("this month's sales = invoices of this month with goods sold", Tt.sales.length === invoices.filter(i => i.day >= ms && i.day <= T).length, String(Tt.sales.length));

console.log(fails ? `\n${fails} failed` : "\nall passed"); process.exit(fails ? 1 : 0);
