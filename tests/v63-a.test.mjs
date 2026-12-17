// v63 lane A (invoice form): percentage rows, a currency settled at a rate, grams bought with / without wage.
// Every expected number is worked out by hand next to it. node tests/v63-a.test.mjs
import * as C from "../js/calc.js?v=26";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x && !ok ? "  " + x : "")); if (!ok) fails++; };
const P = 100000000; // 18k gram 100,000,000

// a sale of 2 g 18k, wage 10 %: 200,000,000 ÷ 0.9 = 222,222,222
const sale = { dir: "out", mode: "r", weight: 2, karat: 18, wage: 10, qty: 1 };
let I = C.invCalc({ price: P, kind: "r", items: [sale], pays: [{ method: "pct", u: "r", dir: "in", pct: 2 }] });
check("2 % rial received: 222,222,222 × 2 % = 4,444,444 added to what the party owes", I.pctR === 4444444 && I.r === 222222222 + 4444444, JSON.stringify([I.pctR, I.r]));
I = C.invCalc({ price: P, kind: "r", items: [sale], pays: [{ method: "pct", u: "r", dir: "out", pct: 1.5 }] });
check("1.5 % rial paid: 3,333,333 taken off", I.pctR === -3333333 && I.r === 222222222 - 3333333, JSON.stringify([I.pctR, I.r]));
check("a percentage is not money: no paidIn, no till move", I.paidIn === 0 && C.tillCalc([{ day: 1, pays: [{ method: "pct", u: "r", dir: "in", pct: 2, amount: 5 }] }], [], [{ id: "cash", k: "cash", open: 0 }], 1).list[0].bal === 0);

// wholesale: 10 g 750 with wage 5 %: 10 ÷ 0.95 = 10.526 g
const gsale = { dir: "out", mode: "g", weight: 10, karat: 18, wage: 5, qty: 1 };
I = C.invCalc({ price: P, kind: "g", items: [gsale], pays: [{ method: "pct", u: "g", dir: "in", pct: 1 }, { method: "pct", u: "g", dir: "out", pct: 0.5 }] });
check("gold 1 % in and 0.5 % out of 10.526 g: +0.105 −0.053 = +0.052 g", I.pctG === 0.052 && I.g === C.g3(10.526 + 0.052) && I.r === 0, JSON.stringify([I.pctG, I.g, I.r]));
check("a percentage of 100 or more is ignored", C.invCalc({ price: P, kind: "r", items: [sale], pays: [{ method: "pct", u: "r", dir: "in", pct: 100 }] }).pctR === 0);

// currency at a rate: 10 USD received at 1,000,000 = 10,000,000 rials paid by the party
I = C.invCalc({ price: P, kind: "r", items: [sale], pays: [{ method: "fx", dir: "in", cur: "usd", n: 10, rate: 1000000 }] });
check("10 $ × 1,000,000 received settles 10,000,000 rials", I.paidIn === 10000000 && I.r === 222222222 - 10000000 && !Object.keys(I.fxd).length, JSON.stringify([I.paidIn, I.r, I.fxd]));
I = C.invCalc({ price: P, kind: "r", pays: [{ method: "fx", dir: "out", cur: "eur", n: 5, rate: 2000000 }] });
check("5 € paid out at 2,000,000: the shop owes 10,000,000 less (r = +10,000,000)", I.paidOut === 10000000 && I.r === 10000000, JSON.stringify([I.paidOut, I.r]));
const H = C.holdings([{ price: P, pays: [{ method: "fx", dir: "in", cur: "usd", n: 10, rate: 1 }, { method: "fx", dir: "out", cur: "usd", n: 3, rate: 1 }] }]);
check("the shop's dollars: +10 −3 = 7", H.fx.usd === 7, JSON.stringify(H.fx));
check("a currency row moves no rials in the till", C.tillCalc([{ day: 1, pays: [{ method: "fx", dir: "in", cur: "usd", n: 10, rate: 5, amount: 50 }] }], [], [{ id: "cash", k: "cash", open: 0 }], 1).list[0].bal === 0);

// grams bought: goods received 4 g 18k (wage) ; old gold 3 g 18k + melt 2 g at 740 (in) + misc 1 g 18k (in) + trade bought 1.5 g
I = C.invCalc({ price: P, kind: "g", items: [{ dir: "in", mode: "g", weight: 4, karat: 18, wage: 3, qty: 1 }, gsale],
  buys: [{ weight: 3, karat: 18, mode: "g" }], melt: [{ dir: "in", mode: "g", type: "ab", weight: 2, purity: 740 }, { dir: "out", mode: "g", type: "ab", weight: 9, purity: 750 }],
  misc: [{ dir: "in", weight: 1, karat: 18 }], trade: [{ dir: "in", u: "", basis: "w", weight: 1.5, price: P }] });
check("bought with wage = the 4 g received into stock", I.boughtWageG === 4, String(I.boughtWageG));
// 3 + 2 × 740 / 750 (1.973) + 1 + 1.5 = 7.473; the melt given out does not count
check("bought without wage = 3 + 1.973 + 1 + 1.5 = 7.473 g", I.boughtRawG === 7.473, String(I.boughtRawG));
check("a sale alone buys nothing", C.invCalc({ price: P, kind: "r", items: [sale] }).boughtRawG === 0);

// QA fix: the report counts a currency at a rate as currency, not as rials in (the till gives 0 rials for it)
{ const t = (await import("../js/jalali.js")).today();
  const R = C.report({ invoices: [{ day: t, price: P, kind: "r", items: [sale], pays: [{ method: "fx", dir: "in", cur: "usd", n: 10, rate: 1000000 }, { method: "cash", dir: "in", amount: 5000000 }] },
    { day: t, price: P, kind: "r", pays: [{ method: "fx", dir: "out", cur: "eur", n: 2, rate: 3000000 }] }], payments: [], prices: [], expenses: [] }, t, t);
  check("report: rials in = 5,000,000 cash only, rials out = 0", R.inR === 5000000 && R.outR === 0, JSON.stringify([R.inR, R.outR]));
  check("report: no «fx» method row", !R.byMethod.fx && R.byMethod.cash.in === 5000000, JSON.stringify(R.byMethod));
  check("report: 10 $ in, 2 € out with the currencies", R.fxIn.usd === 10 && R.fxOut.eur === 2, JSON.stringify([R.fxIn, R.fxOut])); }
console.log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
