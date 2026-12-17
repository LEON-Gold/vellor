// v63 lane C: «پی»ها (pay services) and the report's gram split. Every expected number is worked out in the comment beside it.
// node tests/paysvc.test.mjs
import * as C from "../js/calc.js";
import * as PS from "../js/paysvc.js";
import * as FD from "../js/fi-d.js";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };
const P = 100000000, D = 600000;   // gram price 100,000,000; a day number
const accounts = [{ id: "cash", k: "cash", name: "صندوق", open: 0 }, { id: "b1", k: "bank", name: "بانک", open: 0 }];
const invoices = [
  // C buys a piece for cash 20,000,000 + snapp 30,000,000 + tara 10,000,000
  { id: "i1", no: 1, partyId: "C", day: D, price: P, items: [{ dir: "out", mode: "r", qty: 1, weight: 0.5, karat: 18, wage: 10 }],
    pays: [{ dir: "in", method: "cash", amount: 20000000 }, { dir: "in", method: "snapp", amount: 30000000, rcpt: { no: "۱۲۳" } }, { dir: "in", method: "tara", amount: 10000000 }] },
  // next day: C2 pays 50,000,000 through a service the owner added, then 5,000,000 of the snapp is refunded
  { id: "i2", no: 2, partyId: "C2", day: D + 1, price: P / 2, pays: [{ dir: "in", method: "ps:x1", amount: 50000000 }, { dir: "out", method: "snapp", amount: 5000000 }] },
  // melt sold 2 g (750) and melt bought 1 g, old gold bought 3 g 18k: all raw
  { id: "i3", no: 3, partyId: "M", day: D + 1, price: P, melt: [{ dir: "out", weight: 2, purity: 750, mode: "g" }, { dir: "in", weight: 1, purity: 750, mode: "g" }],
    buys: [{ weight: 3, karat: 18, mode: "r" }], items: [{ dir: "in", mode: "g", qty: 1, weight: 4, karat: 18, wage: 5 }] },
];
const rec = { id: "paysvc", list: [{ id: "ps:x1", name: "پس" }], settles: [{ id: "s1", svc: "snapp", amount: 20000000, acct: "b1", day: D + 2 }] };

check("isSvc: built-in and owner's own, not cash/pos/card", C.isSvc("snapp") && C.isSvc("ps:x1") && !C.isSvc("cash") && !C.isSvc("card") && !C.isSvc("pos") && !C.isSvc(""));
check("services(): 5 built-in + «پس»", PS.services(rec).length === 6 && PS.services(rec).some(v => v.id === "ps:x1" && v.name === "پس"));

// till: only the cash 20,000,000 lands; services stay out. With the settlement as a transfer, b1 gets 20,000,000 on D+2
const T0 = C.tillCalc(invoices, [], accounts, D, []);
check("till: pay services are not the shop's money", T0.list[0].bal === 20000000 && T0.list[1].bal === 0, JSON.stringify(T0.list.map(a => a.bal)));
const T1 = C.tillCalc(invoices, [], accounts, D + 2, PS.asTransfers(rec));
check("till: a settlement enters the account it was paid to", T1.list[1].bal === 20000000 && T1.list[1].today.in === 20000000);

// ledger: snapp in 30M, out 5M, settled 20M → owes 5M. grams: +30M/100M = 0.3, −5M/50M = 0.1 → 0.2 g; owed 5M at the
// service's average (25M ÷ 0.2 g = 125M/g) = 0.04 g. tara owes 10M = 0.1 g. «پس» 50M at 50M/g = 1 g.
const L = PS.ledger(invoices, rec);
const sn = L.list.find(x => x.id === "snapp"), ta = L.list.find(x => x.id === "tara"), ps = L.list.find(x => x.id === "ps:x1");
check("ledger snapp: in, refund, settled, owed", sn.inR === 30000000 && sn.outR === 5000000 && sn.settled === 20000000 && sn.owedR === 5000000 && sn.g === 0.2 && sn.owedG === 0.04, JSON.stringify({ ...sn, rows: 0, settles: 0 }));
check("ledger: tracking number kept", sn.rows.some(r => r.track === "۱۲۳"));
check("ledger tara and «پس»", ta.owedR === 10000000 && ta.owedG === 0.1 && ps.owedR === 50000000 && ps.g === 1);
check("ledger total owed: 5M + 10M + 50M", L.owedR === 65000000, L.owedR);
check("ledger: a period filter", PS.ledger(invoices, rec, i => +i.price, D, D).list.find(x => x.id === "snapp").owedR === 30000000);

// report: money in = cash 20M only; services 90M in, 5M out apart; customer balances still settled by the service pays
const st = { invoices, payments: [], prices: [{ id: "p", day: D - 1, gram: P }], expenses: [] };
const R = C.report(st, D, D + 1);
check("report: services out of money in", R.inR === 20000000 && R.outR === 0 && R.svcIn === 90000000 && R.svcOut === 5000000, `${R.inR} ${R.outR} ${R.svcIn} ${R.svcOut}`);
check("report: bySvc apart from byMethod", !R.byMethod.snapp && R.bySvc.snapp.in === 30000000 && R.bySvc.snapp.out === 5000000 && !!R.byMethod.cash);
const b = C.balance("C", invoices, [], { id: "C" });
const owed = C.invCalc(invoices[0]).goodsR;
check("party balance: the service pay still settles the customer", b.r === owed - 60000000, `${b.r} vs ${owed - 60000000}`);
// grams: sold with wage 0.5 g; raw sold = melt 2 g; bought raw = melt 1 + old gold 3 g 18k (3 g at 750) = 4; with wage 4 g received
check("report: sold with wage / raw", R.soldG === 0.5 && R.rawSoldG === 2, `${R.soldG} ${R.rawSoldG}`);
check("report: bought with wage / raw", R.wageBuyG === 4 && R.rawBuyG === 4, `${R.wageBuyG} ${R.rawBuyG}`);

// cash flow (FI D): the settlement is money in on b1, and the month still checks out
const Cf = FD.cash(st, accounts, PS.asTransfers(rec), D, D + 2);
const B = Cf.list.find(x => x.a.id === "b1");
check("cash(): settlement counts as in, totals reconcile", B.in === 20000000 && B.xin === 0 && Cf.ok, JSON.stringify({ in: B.in, xin: B.xin, ok: Cf.ok }));

console.log(fails ? `${fails} FAIL` : "ALL OK"); process.exit(fails ? 1 : 0);
