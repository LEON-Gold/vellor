// FI phase D (profit & cash): every expected number is worked out by hand in the comment next to it.
// node tests/fi-d.test.mjs
import * as FD from "../js/fi-d.js?v=1";
import * as C from "../js/calc.js?v=25";
import * as J from "../js/jalali.js";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };
const D = J.parse("1405/09/18"), M = FD.month(D), P = 100000000; // آذر ۱۴۰۵, 18k gram 100,000,000
const ABAN = FD.month(D, -1);
check("month(): آذر ۱۴۰۵ runs 1405/09/01–1405/09/30", J.str(M.s) === "1405/09/01" && J.str(M.e) === "1405/09/30" && M.m === 9 && J.str(ABAN.s) === "1405/08/01", J.str(M.s) + " " + J.str(M.e));

const accounts = [{ id: "cash", k: "cash", name: "صندوق", open: 0 }, { id: "pos", k: "pos", name: "کارتخوان", open: 0 }, { id: "b1", k: "bank", name: "بانک", open: 0 }];
const invoices = [
  // آبان: supplier S delivers product X, 1 g 18k, wage 5 %: 100,000,000 ÷ 0.95 = 105,263,158 owed to S
  { id: "r1", no: 8001, partyId: "S", day: D - 20, price: P, items: [{ dir: "in", mode: "r", qty: 1, weight: 1, karat: 18, wage: 5, productId: "X" }] },
  // آبان: some customer pays 5,000,000 cash (the cash box opens آذر with 5,000,000)
  { id: "o1", no: 8002, partyId: "Z", day: ABAN.s + 3, pays: [{ dir: "in", method: "cash", amount: 5000000 }] },
  // آذر: customer C buys X: wage 10 %, purchase wage 5 %.  A = 100M ÷ 0.9 = 111,111,111.1; cost = 100M ÷ 0.95 − 100M = 5,263,157.9
  //   margin = 111,111,111.1 − 100,000,000 − 5,263,157.9 = 5,847,953.2 → 5,847,953.  Paid 50,000,000 cash + 30,000,000 card → bank b1
  { id: "s1", no: 9001, partyId: "C", day: D - 2, price: P, items: [{ dir: "out", mode: "r", qty: 1, weight: 1, karat: 18, wage: 10, costWage: 5, productId: "X" }],
    pays: [{ dir: "in", method: "cash", amount: 50000000 }, { dir: "in", method: "pos", acct: "pos", dep: "b1", amount: 30000000 }] },
  // آذر: customer C2, a typed line (no product), 0.5 g, wage 20 %, no purchase wage: 50M ÷ 0.8 = 62,500,000; margin 12,500,000;
  //   invoice discount 1,000,000 → invoice margin 11,500,000; nothing paid
  { id: "s2", no: 9002, partyId: "C2", day: D - 1, price: P, discount: 1000000, items: [{ dir: "out", mode: "r", qty: 1, weight: 0.5, karat: 18, wage: 20 }] },
];
const expenses = [{ id: "e1", amount: 2000000, acct: "cash", day: D - 1, cat: "اجاره" }];
const transfers = [{ id: "x1", from: "cash", to: "b1", amount: 10000000, day: D }];
const st = { parties: [{ id: "S", name: "S" }, { id: "C", name: "C" }, { id: "C2", name: "C2" }, { id: "Z", name: "Z" }], invoices, payments: [], expenses, prices: [{ id: "p", day: D - 30, gram: P }] };

// ---------- profit ----------
const F = FD.profit(st, M.s, M.e);
check("profit: month margin = 5,847,953 + 11,500,000 = 17,347,953 = report()", F.R.marginR === 17347953 && F.R.profitR === 17347953, F.R.marginR);
check("profit: net after the 2,000,000 expense = 15,347,953", F.R.netR === 15347953, F.R.netR);
const cu = Object.fromEntries(F.customers.map(x => [x.id, x.total]));
check("by customer: C 5,847,953 · C2 11,500,000 (after its discount)", cu.C === 5847953 && cu.C2 === 11500000 && F.customers.length === 2, JSON.stringify(cu));
const su = Object.fromEntries(F.suppliers.map(x => [x.id, x.marginR]));
check("by supplier: S (delivered X in آبان) 5,847,953 · typed line 12,500,000", su.S === 5847953 && su["~manual"] === 12500000, JSON.stringify(su));
check("by supplier: the 1,000,000 discount is its own row, not a supplier's", F.disc.r === -1000000 && F.disc.inv.length === 1 && F.disc.inv[0].id === "s2");
check("both breakdowns add back to the month (checks pass)", F.check.cust && F.check.sup, JSON.stringify(F.check));
check("drill-down: C's row lists invoice s1; S's row lists the line of s1", F.customers.find(x => x.id === "C").inv[0].id === "s1" && F.suppliers.find(x => x.id === "S").lines[0].inv === "s1");
check("the receipt month (آبان) shows no sales profit", FD.profit(st, ABAN.s, ABAN.e).R.marginR === 0);
// a return of X in آذر takes its margin back off S
{ const st2 = { ...st, invoices: invoices.concat({ id: "t1", no: 9003, partyId: "C", day: D, price: P, items: [{ dir: "in", ret: 1, mode: "r", qty: 1, weight: 1, karat: 18, wage: 10, costWage: 5, productId: "X" }] }) };
  const G = FD.profit(st2, M.s, M.e), s = G.suppliers.find(x => x.id === "S");
  check("a returned piece: S nets 5,847,953 − 5,847,953 = 0, month = 11,500,000", s.marginR === 0 && G.R.marginR === 11500000 && G.check.sup && G.check.cust, JSON.stringify([s.marginR, G.R.marginR])); }

// ---------- cash ----------
const K = FD.cash(st, accounts, transfers, M.s, M.e), A = Object.fromEntries(K.list.map(x => [x.a.id, x]));
check("cash box: opens 5,000,000; in 50,000,000; out 2,000,000 (rent); transfer out 10,000,000; closes 43,000,000",
  A.cash.open === 5000000 && A.cash.in === 50000000 && A.cash.out === 2000000 && A.cash.xout === 10000000 && A.cash.close === 43000000, JSON.stringify(A.cash, ["open", "in", "out", "xin", "xout", "close"]));
check("bank: the card pay lands here at once (30,000,000) + transfer in 10,000,000 → 40,000,000",
  A.b1.in === 30000000 && A.b1.xin === 10000000 && A.b1.close === 40000000 && A.pos.in === 0, JSON.stringify(A.b1, ["in", "xin", "close"]));
check("totals: in 80,000,000, out 2,000,000; the transfer is not income (xin = xout = 10,000,000)", K.T.in === 80000000 && K.T.out === 2000000 && K.T.xin === 10000000 && K.T.xout === 10000000);
const till = C.tillCalc(invoices, expenses, accounts, 0, transfers).list;
check("closing balances = the till screen's (tillCalc) → ok", K.ok && till.find(a => a.id === "cash").bal === 43000000 && till.find(a => a.id === "b1").bal === 40000000);
check("drill-down: cash lists by day s1 (+50M), e1 (−2M), x1 (−10M)", JSON.stringify(A.cash.src.map(x => [x.k, x.id, x.v])) === JSON.stringify([["inv", "s1", 50000000], ["exp", "e1", -2000000], ["xfer", "x1", -10000000]]), JSON.stringify(A.cash.src.map(x => [x.k, x.id, x.v])));

// ---------- receivables vs payables ----------
// C: 111,111,111 − 80,000,000 = 31,111,111; C2: 62,500,000 − 1,000,000 = 61,500,000 → owed to us 92,611,111
// S: we owe 105,263,158.  Z paid 5,000,000 with nothing bought: we owe Z 5,000,000 → we owe 110,263,158
const Q = FD.position(st, D);
check("owed to us 92,611,111 (2 parties); we owe 110,263,158 (2); net −17,652,047", Q.r.dr === 92611111 && Q.r.cr === 110263158 && Q.r.nDr === 2 && Q.r.nCr === 2 && Q.r.net === -17652047, JSON.stringify(Q.r));

console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
