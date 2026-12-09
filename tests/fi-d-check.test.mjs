// FI phase D, tab ۲'s own checks (independent of tab ۰'s fi-d.test.mjs): one month of profit and money worked out by hand.
// Pieces use a rial wage, so every margin is a whole number: margin = sale wage − purchase wage.
// node tests/fi-d-check.test.mjs
import * as FD from "../js/fi-d.js";
import * as C from "../js/calc.js?v=25";
import * as J from "../js/jalali.js";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };
const M = FD.month(J.today()), s = M.s, e = M.e, P = 100000000;
const recv = (id, party, day, extra = {}) => ({ id, partyId: party, day, no: id, kind: "g", price: P, items: [{ dir: "in", mode: "g", productId: "p1", variantId: "v1", qty: 2, weight: 2, karat: 18 }], ...extra });
const line = (o) => ({ dir: "out", mode: "r", qty: 1, weight: 1, karat: 18, wt: "r", ...o });
const sale = (id, party, day, items, extra = {}) => ({ id, partyId: party, day, no: id, price: P, items, ...extra });
const invoices = [
  // supplier S1 delivers 2 rings 20 days before the month (and is paid 4,000,000 from the bank); S2 delivers on day s+3
  recv("r1", "S1", s - 20, { pays: [{ dir: "out", method: "bank", acct: "b1", amount: 4000000 }] }), recv("r2", "S2", s + 3),
  // v1 s+1 C1: ring, wage 6,000,000 − bought at 4,000,000 = 2,000,000 → supplier S1 (S2 had not delivered yet); paid 10,000,000 cash
  sale("v1", "C1", s + 1, [line({ productId: "p1", variantId: "v1", wageRial: 6000000, costRial: 4000000 })], { pays: [{ dir: "in", method: "cash", amount: 10000000 }] }),
  // v2 s+5 C2: ring, 9,000,000 − 4,000,000 = 5,000,000 → S2; paid 20,000,000 on the card reader into bank b1
  sale("v2", "C2", s + 5, [line({ productId: "p1", variantId: "v1", wageRial: 9000000, costRial: 4000000 })], { pays: [{ dir: "in", method: "pos", acct: "pos", dep: "b1", amount: 20000000 }] }),
  // v3 s+6 C1: a piece typed by hand (no product), 3,000,000 − 1,000,000 = 2,000,000 → «~manual»
  sale("v3", "C1", s + 6, [line({ wageRial: 3000000, costRial: 1000000 })]),
  // v4 s+7 C2 returns a ring sold at 6,000,000 / 4,000,000: −2,000,000 → S2 (latest delivery before s+7); 3,000,000 paid back in cash
  sale("v4", "C2", s + 7, [line({ dir: "in", ret: true, productId: "p1", variantId: "v1", wageRial: 6000000, costRial: 4000000 })], { pays: [{ dir: "out", method: "cash", amount: 3000000 }] }),
  // v5 s+8 C1: a hand-typed piece 1,000,000 margin, 500,000 discount → C1 gets 500,000; the discount stays on its own row
  sale("v5", "C1", s + 8, [line({ wageRial: 1000000, costRial: 0 })], { pays: [{ dir: "in", method: "disc", amount: 500000 }] })];
const st = { invoices, payments: [], prices: [{ id: "p", day: s - 30, gram: P }], expenses: [{ id: "x1", day: s + 2, amount: 700000, acct: "cash", cat: "اجاره" }] };
const R = FD.profit(st, s, e), by = (L, id) => (L.find(x => x.id === id) || {});

// profit: 2 + 5 + 2 − 2 + 1 − 0.5 = 7,500,000
check("month margin 7,500,000 = report()", R.R.marginR === 7500000 && r0eq(R.R.marginG, 0), JSON.stringify({ m: R.R.marginR, g: R.R.marginG }));
check("customers: C1 2 + 2 + 0.5 = 4,500,000; C2 5 − 2 = 3,000,000", by(R.customers, "C1").marginR === 4500000 && by(R.customers, "C2").marginR === 3000000, JSON.stringify(R.customers.map(x => [x.id, x.marginR])));
check("suppliers: S1 2,000,000 (sold before S2 delivered); S2 5 − 2 (return) = 3,000,000", by(R.suppliers, "S1").marginR === 2000000 && by(R.suppliers, "S2").marginR === 3000000, JSON.stringify(R.suppliers.map(x => [x.id, x.marginR])));
check("hand-typed pieces 2 + 1 = 3,000,000 on their own row; the 500,000 discount on its own", by(R.suppliers, "~manual").marginR === 3000000 && R.disc.r === -500000 && R.disc.inv.length === 1 && R.disc.inv[0].id === "v5", JSON.stringify({ m: by(R.suppliers, "~manual").marginR, d: R.disc.r }));
check("the return is one S2 line of −2,000,000, marked as a return", (by(R.suppliers, "S2").lines || []).some(l => l.inv === "v4" && l.back && l.marginR === -2000000));
check("both splits add back to the month («check»)", R.check.cust && R.check.sup, JSON.stringify(R.check));
check("the deliveries themselves are not profit; 6 invoices in the month (r2 + v1–v5), 5 of them sales", !R.customers.some(x => x.id.startsWith("S")) && R.R.n === 6 && R.customers.reduce((a, x) => a + x.n, 0) === 5, JSON.stringify({ n: R.R.n }));
{ const T = FD.trend(st, J.today(), 2);
  check("trend: this month 7,500,000; last month only S1's delivery (1 invoice, no profit)", T[0].s === s && T[0].profitR === 7500000 && T[1].n === 1 && T[1].profitR === 0, JSON.stringify(T.map(x => ({ n: x.n, p: x.profitR })))); }

// money: cash box opens 1,000,000; bank b1 opens 5,000,000 − 4,000,000 paid to S1 = 1,000,000; card reader 0
const accounts = [{ id: "cash", k: "cash", name: "صندوق", open: 1000000 }, { id: "pos", k: "pos", name: "کارتخوان" }, { id: "b1", k: "bank", name: "ملت", open: 5000000 }];
const transfers = [{ id: "t1", day: s + 4, from: "b1", to: "cash", amount: 2000000 }];
const K = FD.cash(st, accounts, transfers, s, e), A = id => K.list.find(x => x.a.id === id);
// cash: 1,000,000 + 10,000,000 in − 3,000,000 back − 700,000 rent + 2,000,000 from the bank = 9,300,000
check("cash box: open 1,000,000, in 10,000,000, out 3,700,000, transfer in 2,000,000 → 9,300,000", A("cash").open === 1000000 && A("cash").in === 10000000 && A("cash").out === 3700000 && A("cash").xin === 2000000 && A("cash").close === 9300000, JSON.stringify((({ open, in: i, out, xin, close }) => ({ open, i, out, xin, close }))(A("cash"))));
// bank: 1,000,000 + 20,000,000 from the card reader − 2,000,000 to the cash box = 19,000,000
check("bank: open 1,000,000 (after paying S1), card money 20,000,000 in, 2,000,000 out to the box → 19,000,000", A("b1").open === 1000000 && A("b1").in === 20000000 && A("b1").xout === 2000000 && A("b1").close === 19000000, JSON.stringify((({ open, in: i, xout, close }) => ({ open, i, xout, close }))(A("b1"))));
check("the card reader keeps nothing (paid straight into the bank)", !A("pos") || (A("pos").in === 0 && A("pos").close === 0));
check("transfers are not income: in 30,000,000, out 3,700,000, transfers 2,000,000 each way; closing = tillCalc («ok»)", K.T.in === 30000000 && K.T.out === 3700000 && K.T.xin === 2000000 && K.T.xout === 2000000 && K.ok, JSON.stringify(K.T));
check("the discount moved no money", !K.list.some(X => X.src.some(x => x.id === "v5")));
check("closing equals the till screen's tillCalc", (() => { const L = C.tillCalc(invoices, st.expenses, accounts, 0, transfers).list; return L.find(a => a.id === "cash").bal === 9300000 && L.find(a => a.id === "b1").bal === 19000000; })());

function r0eq(a, b) { return Math.abs(a - b) < 1e-9; }
console.log(fails ? `\n${fails} FAIL` : "\nall ok");
process.exit(fails ? 1 : 0);
