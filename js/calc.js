// Money and gold arithmetic. Rials are whole numbers; grams keep 3 decimals and are 750 (18 karat) grams unless said
// otherwise. Prices are for one gram of 18 karat. A party's balance has three parts that never convert into each other:
// rials, grams and each currency or coin. Positive = the party owes the shop (بدهکار); negative = the shop owes them.
import * as J from "./jalali.js";

const FA = "۰۱۲۳۴۵۶۷۸۹", AR = "٠١٢٣٤٥٦٧٨٩";
export const latin = s => String(s ?? "").replace(/[۰-۹]/g, c => FA.indexOf(c)).replace(/[٠-٩]/g, c => AR.indexOf(c));
export const num = v => { const n = +latin(v).replace(/[٬,\s]/g, "").replace(/[٫/]/g, "."); return Number.isFinite(n) ? n : 0; };
export const digits = s => latin(s).replace(/\D/g, "");
export const faDigits = s => String(s ?? "").replace(/\d/g, d => FA[d]);
export const fa = (n, dec = 0) => (+n || 0).toLocaleString("fa-IR", { minimumFractionDigits: 0, maximumFractionDigits: dec });
export const gr = n => fa(n, 3);
export const r0 = n => Math.round(+n || 0);
export const g3 = n => Math.round((+n || 0) * 1000) / 1000;

/** fineness out of 1000: 18 → 750; a number above 24 is already out of 1000 */
export const lab = k => { k = +k || 18; return k <= 24 ? k * 1000 / 24 : k; };
export const to750 = (w, k) => g3((+w || 0) * lab(k) / 750);

/** currencies and coins: each kept as its own count */
export const FX = { usd: { n: "دلار", d: 2 }, eur: { n: "یورو", d: 2 }, aed: { n: "درهم", d: 2 }, try: { n: "لیر ترکیه", d: 0 }, cny: { n: "یوآن", d: 2 },
  emami: { n: "سکه امامی", d: 0 }, bahar: { n: "سکه بهار آزادی", d: 0 }, half: { n: "نیم سکه", d: 0 }, quarter: { n: "ربع سکه", d: 0 }, grami: { n: "سکه گرمی", d: 0 }, silver: { n: "شمش نقره", d: 0 } };
export const fxName = k => (FX[k] || { n: k }).n;
export const fxFmt = (k, n) => fa(n, (FX[k] || { d: 2 }).d);

// ---------- one invoice line by line ----------
/** a percentage added the way the shop's Casio DS-3B adds it (owner 2026-12-06): amount ÷ (1 − p/100), not × (1 + p/100).
 *  Several percentages go one after another, each on the result before it; nothing is rounded until the end. */
export const addPct = (a, p) => { p = +p || 0; return p > 0 && p < 100 ? a / (1 - p / 100) : a; };
export const pctOk = p => !(+p >= 100) && !(+p < 0);
/** goods: out = sold to the party, in = received from them (a supplier's work, into stock). Rial mode: gold = weight × gram
 *  price, then the wage % and then the profit % each added on the result before it (Casio-style); tax on wage + profit.
 *  Gram mode: weight in 750 grams with the wage % added the same way. Only the final figures are rounded. */
export function itemCalc(l, price, taxPct) {
  const q = Math.max(1, r0(l.qty) || 1), w = to750(l.weight, l.karat);
  if (l.mode === "g" && l.wt !== "r") {
    const total = addPct(w, l.wage), margin = l.dir === "out" ? total - addPct(w, l.costWage) : 0;
    return { ...l, qty: q, w750: w, totalG: g3(total), amount: 0, marginG: g3(margin), marginR: 0 };
  }
  // a rial wage (owner 2026-12-07: «اجرت ریالی خرید و فروش»): some pieces carry a fixed rial wage a piece instead of a percent,
  // e.g. a bracelet of 0.100 g + 6,000,000 rials; bought the same way (costRial). Gold by weight as usual, no profit percent.
  if (l.wt === "r") {
    const wr = r0(+l.wageRial || 0) * q, cr = r0(+l.costRial || 0) * q;
    if (l.mode === "g") return { ...l, qty: q, w750: w, totalG: g3(w), amount: wr, wageR: wr, profitR: 0, tax: 0, marginG: 0, marginR: l.dir === "out" ? wr - cr : 0 };
    const gold = r0(w * price);
    if (l.dir === "in") return { ...l, qty: q, w750: w, gold, wageR: wr, profitR: 0, tax: 0, amount: gold + wr, marginR: 0, marginG: 0 };
    const tx = r0(wr * (+taxPct || 0) / 100);
    return { ...l, qty: q, w750: w, gold, wageR: wr, profitR: 0, tax: tx, amount: gold + wr + tx, marginR: wr - cr, marginG: 0 };
  }
  const G = w * price, A1 = addPct(G, l.wage), gold = r0(G);
  if (l.dir === "in") { const amount = r0(A1); return { ...l, qty: q, w750: w, gold, wageR: amount - gold, profitR: 0, tax: 0, amount, marginR: 0, marginG: 0 }; }
  const A2 = addPct(A1, l.profit), T = (A2 - G) * (+taxPct || 0) / 100, amount = r0(A2 + T), wage = r0(A1) - gold, profit = r0(A2) - r0(A1);
  const cost = addPct(G, l.costWage) - G;
  return { ...l, qty: q, w750: w, gold, wageR: wage, profitR: profit, tax: amount - r0(A2), amount, marginR: r0(A2 - G - cost), marginG: 0 };
}
/** «پی»ها (v63): buy-now-pay-later services. Their pays settle the customer but are not the shop's money until the service
 *  pays: they stay out of the till and the money in (js/paysvc.js keeps what each service owes). "ps:<id>" = one the owner added. */
export const SVC = { snapp: "اسنپ‌پی", digi: "دیجی‌پی", tara: "تارا", azki: "ازکی‌پی", torob: "ترب‌پی" };
export const SVC_PREFIX = "ps:";
export const isSvc = m => !!m && (Object.hasOwn(SVC, m) || String(m).startsWith(SVC_PREFIX));
/** the shop's money accounts (owner 2026-12-07: «صندوق»): each balance = opening + the invoices' rial pays on it − expenses
 * paid from it. Cash goes to the cash box, a card-reader pay to the bank chosen on the invoice at once (dep), other methods to
 * the bank chosen (acct). Without a choice: the first open account of that kind. Discounts and accumulated P&L move no money. */
export function tillCalc(invoices, expenses, accounts, today, transfers = []) {
  const A = {}, pos = {}, t = today || 0;
  for (const a of accounts) A[a.id] = { ...a, bal: r0(+a.open || 0), today: { in: 0, out: 0 } };
  const def = k => (accounts.find(a => a.k === k && !a.off) || {}).id;
  const add = (id, v, d) => { const a = A[id]; if (!a) return false; a.bal += v; if (d === t) a.today[v < 0 ? "out" : "in"] += Math.abs(v); return true; };
  for (const i of invoices) for (const p of i.pays || []) {
    if (!(+p.amount > 0) || p.method === "disc" || p.method === "pl" || p.method === "pct" || p.method === "fx" || isSvc(p.method)) continue;   // no rials move here (fx: the currency itself; pay services: not the shop's money yet)
    const v = (p.dir === "out" ? -1 : 1) * r0(p.amount), m = p.method || "cash";
    if (m === "cash") { add(A[p.acct] ? p.acct : def("cash"), v, i.day); continue; }
    if (m === "pos") { const pid = A[p.acct] ? p.acct : def("pos"), to = A[p.dep] && A[p.dep].k === "bank" ? p.dep : def("bank");
      const P = (pos[pid] || (pos[pid] = {}))[i.day] || (pos[pid][i.day] = { sum: 0, to: {} }); P.sum += v;
      if (to && add(to, v, i.day)) P.to[to] = (P.to[to] || 0) + v; else { add(pid, v, i.day); P.to["-"] = (P.to["-"] || 0) + v; } continue; }
    add(A[p.acct] ? p.acct : def("bank"), v, i.day);
  }
  for (const x of expenses) add(A[x.acct] ? x.acct : def("cash"), -r0(x.amount), x.day);
  // moving money between the shop's own accounts (owner 2026-12-08): out of one, into the other, the total stays the same
  for (const x of transfers) { add(x.from, -r0(x.amount), x.day); add(x.to, r0(x.amount), x.day); }
  return { list: accounts.map(a => A[a.id]), pos };
}
/** old gold bought from a customer: by weight, paid in rials at a gram price, or credited in grams */
export function buyCalc(l, price) {
  const w = to750(l.weight, l.karat);
  return l.mode === "g" ? { ...l, w750: w, totalG: w, amount: 0 } : { ...l, w750: w, price: +l.price || price, amount: r0(w * (+l.price || price)), totalG: 0 };
}
/** melt (آبشده) and miscellaneous gold (متفرقه): weight × fineness, in 750 grams. Melt can also be bought or sold for rials
 *  (mode "r", owner 2026-12-06): the 750 grams × a price per gram of 18 karat, or a price per mithqal (4.3318 grams of 750). */
export const MITHQAL = 4.3318;
export const meltCalc = (l, price = 0) => { const w = g3((+l.weight || 0) * lab(l.type === "sh" ? 750 : l.purity || 750) / 750);
  if (l.mode !== "r") return { ...l, w750: w, amount: 0 };
  const p = +l.price ? (l.unit === "m" ? +l.price / MITHQAL : +l.price) : +price || 0;
  return { ...l, w750: w, gram: r0(p), amount: r0(w * p) }; };

/** «خرید و فروش طلا» the way the Leon ledger does it (owner 2026-12-07): no gold changes hands here; the party's gold account
 *  turns into rials or back. Selling gold to the party: their gold account goes down by the 750 grams and their rial account
 *  up by the amount; buying: the other way. «مبنا» is by weight (amount = grams × price) or by amount (grams = amount ÷ price).
 *  A coin or a silver bar: count × price per piece, against that coin's own account. */
export function tradeCalc(l, price = 0) {
  if (l.u) { const n = +l.n || 0, each = +l.price || 0; return { ...l, n, w750: 0, gram: each, amount: r0(n * each) }; }
  const p = +l.price || +price || 0;
  if (l.basis === "a") { const a = r0(+l.amt || 0); return { ...l, w750: p ? g3(a / p) : 0, gram: r0(p), amount: a }; }
  const w = g3(+l.weight || 0); return { ...l, w750: w, gram: r0(p), amount: r0(w * p) };
}
/** a whole invoice: each part, and what it does to the party's balance (r, g, fx) */
export function invCalc(inv, opts = {}) {
  const price = +inv.price || 0, tax = +inv.tax || 0, I = normalize(inv);
  /* «مرجوعی» (owner 2026-12-07, as in Leon): a piece the party brings back (in) is priced as it was sold and comes off the sales;
     a piece we give back to a supplier (out) is priced as it was received and is not a sale */
  const items = (I.items || []).filter(l => +l.weight > 0).map(l => l.ret ? { ...itemCalc({ ...l, dir: l.dir === "in" ? "out" : "in" }, price, tax), dir: l.dir } : itemCalc(l, price, tax));
  const buys = (I.buys || []).filter(l => +l.weight > 0).map(l => buyCalc(l, price));
  const melt = (I.melt || []).filter(l => +l.weight > 0).map(l => meltCalc(l, price)), misc = (I.misc || []).filter(l => +l.weight > 0).map(l => meltCalc({ ...l, purity: lab(l.karat) }));
  /* v63 (owner 1405-09-26): a currency settled at a rate («ارز به نرخ»): count × the buy or sell price typed, counted as rials
     paid; the shop's own holding of that currency moves too. A percentage row («درصد»): see below. */
  const P0 = (I.pays || []).map(p => p.method === "fx" ? { ...p, amount: r0((+p.n || 0) * (+p.rate || 0)) } : p);
  const pctRows = P0.filter(p => p.method === "pct" && +p.pct > 0 && +p.pct < 100);
  const fx = (I.fx || []).filter(l => +l.n > 0), all = P0.filter(p => p.method !== "pct" && +p.amount > 0);
  const trade = (I.trade || []).map(l => tradeCalc(l, price)).filter(l => l.amount > 0 || l.w750 > 0);
  // a rial discount written among the money rows (owner 2026-12-06) is a discount, not money that came in
  // «سود و زیان انباشته» (owner 2026-12-07): a customer pays 20,500,000 on a 20,000,000 invoice; 20,000,000 settles it and the
  // 500,000 goes to the shop's accumulated profit and loss instead of staying on the customer's account (out = a loss: less taken)
  const pays = all.filter(p => p.method !== "disc" && p.method !== "pl"), discRows = all.filter(p => p.method === "disc"), plRows = all.filter(p => p.method === "pl");
  const accR = plRows.reduce((a, p) => a + (p.dir === "out" ? -1 : 1) * r0(p.amount), 0);
  let r = 0, g = 0; const fxd = {};
  for (const l of items) { const s = l.dir === "in" ? -1 : 1; r += s * l.amount; g += s * (l.totalG || 0); }
  for (const l of buys) { r -= l.amount; g -= l.totalG; }
  for (const l of melt) if (l.mode === "r") r += (l.dir === "in" ? -1 : 1) * l.amount; else g += (l.dir === "in" ? -1 : 1) * l.w750;
  for (const l of misc) g += (l.dir === "in" ? -1 : 1) * l.w750;
  for (const l of fx) fxd[l.cur] = (fxd[l.cur] || 0) + (l.dir === "in" ? -1 : 1) * (+l.n || 0);
  for (const l of trade) { const s = l.dir === "in" ? 1 : -1; r -= s * l.amount; if (l.u) fxd[l.u] = (fxd[l.u] || 0) + s * l.n; else g += s * l.w750; }
  /* «درصد ریالی / طلایی، دریافتی / پرداختی» (owner 1405-09-26): a percentage of this invoice's own rial or gold total (goods,
     gold bought and sold, before discounts and money), received (the party owes it) or paid (the shop owes it). Plain percent. */
  const baseR = Math.abs(r), baseG = Math.abs(g);
  const pcts = pctRows.map(p => { const gU = p.u === "g", amt = gU ? g3(baseG * +p.pct / 100) : r0(baseR * +p.pct / 100); return { ...p, amount: gU ? 0 : amt, grams: gU ? amt : 0 }; });
  let pctR = 0, pctG = 0;
  for (const p of pcts) { const s = p.dir === "out" ? -1 : 1; pctR += s * p.amount; pctG += s * p.grams; }
  r += pctR; g += pctG; pctG = g3(pctG);
  // a discount in grams (Leon's «تخفیف (گرم)»): off the gold account on a wholesale invoice, at the invoice's price on a retail one
  const discG = g3(+I.discG || 0), gWhole = I.kind === "g";
  if (discG > 0 && gWhole) g -= discG;
  const disc = r0(I.discount) + discRows.reduce((a, p) => a + r0(p.amount), 0) + (discG > 0 && !gWhole ? r0(discG * price) : 0);
  const goodsR = r, paidIn = pays.filter(p => p.dir !== "out").reduce((a, p) => a + r0(p.amount), 0), paidOut = pays.filter(p => p.dir === "out").reduce((a, p) => a + r0(p.amount), 0);
  r = r - disc - paidIn + paidOut + accR;
  const sold = items.filter(l => l.dir !== "in" && !l.ret), back = items.filter(l => l.dir === "in" && l.ret), sum = (L, k) => L.reduce((a, l) => a + (l[k] || 0), 0);
  /* grams bought on this invoice (owner 1405-09-26: «جمع کل گرم خریداری‌شده با اجرت و بدون اجرت»), in 750 grams: with a wage =
     goods received into stock; without a wage = old gold, melt and miscellaneous taken in, gold bought by weight */
  const w7 = L => g3(L.reduce((a, l) => a + (l.w750 || 0), 0));
  const boughtWageG = w7(items.filter(l => l.dir === "in" && !l.ret));
  const boughtRawG = g3(w7(buys) + w7(melt.filter(l => l.dir === "in")) + w7(misc.filter(l => l.dir === "in")) + w7(trade.filter(l => !l.u && l.dir === "in")));
  const fxPay = P0.filter(p => p.method === "fx" && +p.amount > 0);
  const mr = d => melt.filter(l => l.mode === "r" && (l.dir === "in") === d).concat(trade.filter(l => !l.u && (l.dir === "in") === d));
  return { ...I, items, buys, melt, misc, fx, pays, pcts, pctR, pctG, fxPay, boughtWageG, boughtRawG, trade, discG, disc, meltBuyR: mr(true).reduce((a, l) => a + l.amount, 0), meltSellR: mr(false).reduce((a, l) => a + l.amount, 0),
    meltBuyG: g3(mr(true).reduce((a, l) => a + l.w750, 0)), meltSellG: g3(mr(false).reduce((a, l) => a + l.w750, 0)), goodsR: goodsR - disc, paidIn, paidOut, accR, r: r0(r), g: g3(g), fxd,
    saleR: sum(sold, "amount") - sum(back, "amount"), saleG: g3(sum(sold, "totalG") - sum(back, "totalG")), retR: sum(back, "amount"), retG: g3(sum(back, "totalG")),
    marginR: sum(sold, "marginR") - sum(back, "marginR") - disc, marginG: g3(sum(sold, "marginG") - sum(back, "marginG") - (gWhole ? discG : 0)), noCost: sold.filter(l => l.wt === "r" ? !(+l.costRial) : !(+l.costWage)).length };
}
/** invoices saved before the single invoice (a sale or a purchase with `lines`) read as the new shape */
export function normalize(inv) {
  if (!inv.lines) return inv;
  const lines = inv.lines;
  return inv.type === "buy" ? { ...inv, buys: lines.map(l => ({ ...l, mode: "r" })), pays: (inv.pays || []).map(p => ({ ...p, dir: "out" })), lines: undefined }
    : { ...inv, items: lines.map(l => ({ ...l, dir: "out", mode: "r", qty: 1 })), pays: (inv.pays || []).map(p => ({ ...p, dir: p.dir || "in" })), lines: undefined };
}

// ---------- balances ----------
export function addBal(b, inv) { b.r += inv.r; b.g = g3(b.g + inv.g); for (const [k, v] of Object.entries(inv.fxd || {})) b.fx[k] = (b.fx[k] || 0) + v; return b; }
/** a party's balance, optionally only from documents before a given invoice (by day, then by when it was made) */
export function balance(partyId, invoices, payments, party, before) {
  const b = { r: r0(party && party.openR), g: g3(party && party.openG), fx: { ...((party && party.openFx) || {}) } };
  const earlier = d => !before || d.day < before.day || (d.day === before.day && (d.c || d.u) < (before.c || before.u));
  for (const i of invoices) if (i.partyId === partyId && (!before || (i.id !== before.id && earlier(i)))) addBal(b, invCalc(i));
  for (const p of payments) if (p.partyId === partyId && earlier(p)) { const s = p.dir === "in" ? -1 : 1;
    if (p.unit === "g") b.g = g3(b.g + s * (+p.amount || 0)); else if (FX[p.unit]) b.fx[p.unit] = (b.fx[p.unit] || 0) + s * (+p.amount || 0); else b.r += s * r0(p.amount); }
  for (const k of Object.keys(b.fx)) if (Math.abs(b.fx[k]) < 1e-9) delete b.fx[k];
  return b;
}

/** the gram price that applied on a day: the latest one set on or before it */
export function priceOn(prices, day) {
  let best = null; for (const p of prices) if (p.day <= day && (!best || p.day > best.day || (p.day === best.day && p.u > best.u))) best = p;
  return best ? +best.gram : 0;
}

function period0(kind, off, day) {
  if (kind === "d") { const d = day + off; return { s: d, e: d, label: (off === 0 ? "امروز، " : off === -1 ? "دیروز، " : "") + J.longStr(d) }; }
  if (kind === "w") { const s = J.weekStart(day) + off * 7; return { s, e: s + 6, label: `هفته‌ی ${J.str(s)} تا ${J.str(s + 6)}` }; }
  let [y, m] = J.d2j(day); m += off; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; }
  const [s, e] = J.monthRange(J.j2d(y, m, 1)); return { s, e, label: `${J.MONTHS[m - 1]} ${y}` };
}
export function period(kind, off, day = J.today()) { const P = period0(kind, off, day); return { ...P, label: faDigits(P.label) }; }

/** profit and the rest for days s..e, in total and for each person who made the invoices (seller or manager) */
export function report(st, s, e) {
  const R = { n: 0, saleR: 0, saleG: 0, marginR: 0, marginG: 0, buyR: 0, buyG: 0, buyGg: 0, soldW: 0, soldG: 0, soldQty: 0, buyW: 0, byDay: {}, byMethod: {}, discR: 0, accR: 0, meltIn: 0, meltOut: 0, meltBuyR: 0, meltSellR: 0, meltBuyG: 0, meltSellG: 0, miscIn: 0, miscOut: 0, fxIn: {}, fxOut: {}, expR: 0, expG: 0, inR: 0, outR: 0, noCost: 0, people: {}, recvG: 0, svcIn: 0, svcOut: 0, svcSettled: 0, bySvc: {}, rawSoldG: 0, rawBuyG: 0, wageBuyG: 0, recvR: 0 };
  let priceSum = 0, priceN = 0;
  for (const raw of st.invoices) {
    if (raw.day < s || raw.day > e) continue;
    const i = invCalc(raw), pr = +i.price || priceOn(st.prices, i.day);
    if (pr) { priceSum += pr; priceN++; }
    R.n++; R.saleR += i.saleR; R.saleG += i.saleG; R.marginR += i.marginR; R.marginG += i.marginG; R.noCost += i.noCost;
    const D = R.byDay[i.day] || (R.byDay[i.day] = { soldW: 0, soldG: 0, buyW: 0, buyG: 0 });
    for (const l of i.items) if (l.ret && l.dir === "in") { R.soldW -= +l.weight || 0; R.soldG -= l.w750; R.soldQty -= l.qty; D.soldW -= +l.weight || 0; D.soldG -= l.w750; }
    else if (l.dir !== "in" && !l.ret) { R.soldW += +l.weight || 0; R.soldG += l.w750; R.soldQty += l.qty; D.soldW += +l.weight || 0; D.soldG += l.w750; }
    for (const l of i.buys) { R.buyR += l.amount; R.buyG += l.w750; R.buyW += +l.weight || 0; D.buyW += +l.weight || 0; D.buyG += l.w750; if (l.mode === "g") R.buyGg += l.w750; }
    for (const l of i.items) if (l.dir === "in" && !l.ret) R.recvG += l.w750;
    for (const l of i.melt) R[l.dir === "in" ? "meltIn" : "meltOut"] += l.w750;
    R.meltBuyR += i.meltBuyR; R.meltSellR += i.meltSellR; R.meltBuyG += i.meltBuyG; R.meltSellG += i.meltSellG;
    for (const l of i.misc) R[l.dir === "in" ? "miscIn" : "miscOut"] += l.w750;
    for (const l of i.fx) { const o = l.dir === "in" ? R.fxIn : R.fxOut; o[l.cur] = (o[l.cur] || 0) + (+l.n || 0); }
    // v63: a currency taken or given at a rate is currency, not rials in the till: its count goes with the currencies
    for (const p of i.fxPay) { const o = p.dir === "out" ? R.fxOut : R.fxIn; o[p.cur] = (o[p.cur] || 0) + (+p.n || 0); }
    const fxR = d => i.fxPay.filter(p => (p.dir === "out") === d).reduce((a, p) => a + r0(p.amount), 0);
    R.inR += i.paidIn - fxR(false); R.outR += i.paidOut - fxR(true); R.discR += i.disc || 0; R.accR += i.accR || 0;
    for (const p of i.pays) { if (p.method === "fx") continue; const k = p.method || "cash", a = r0(p.amount), o = p.dir === "out" ? "out" : "in";
      if (isSvc(k)) { const M = R.bySvc[k] || (R.bySvc[k] = { in: 0, out: 0, g: 0 }); M[o] += a; if (pr) M.g = g3(M.g + (o === "out" ? -1 : 1) * a / pr);
        if (o === "out") { R.svcOut += a; R.outR -= a; } else { R.svcIn += a; R.inR -= a; } continue; }   // not the shop's money yet
      const M = R.byMethod[k] || (R.byMethod[k] = { in: 0, out: 0 }); M[o] += a; }
    // grams sold and bought (v63 item 6): «خام» = no wage (melt, misc, old gold from customers); «با اجرت» = pieces
    for (const l of i.melt) if (l.dir !== "in") R.rawSoldG += l.w750; else R.rawBuyG += l.w750;
    for (const l of i.misc) if (l.dir !== "in") R.rawSoldG += l.w750; else R.rawBuyG += l.w750;
    for (const l of i.buys) R.rawBuyG += l.w750;
    for (const l of i.trade) if (!l.u) { if (l.dir === "in") R.rawBuyG += l.w750; else R.rawSoldG += l.w750; }   // «خرید و فروش طلا»: raw gold
    for (const l of i.items) if (l.dir === "in" && !l.ret) { R.wageBuyG += l.w750; R.recvR += l.amount || 0; }
    const k = i.seller || "—", P = R.people[k] || (R.people[k] = { n: 0, saleR: 0, saleG: 0, marginR: 0, marginG: 0, totalG: 0 });
    P.n++; P.saleR += i.saleR; P.saleG += i.saleG; P.marginR += i.marginR; P.marginG += i.marginG; P.totalG += i.marginG + (pr ? i.marginR / pr : 0);
  }
  // a pay service settling (js/paysvc.js asTransfers): that is when its money comes in to the shop
  for (const x of st.settles || []) if (x.day >= s && x.day <= e) { R.inR += r0(x.amount); R.svcSettled += r0(x.amount); }
  for (const x of st.expenses) if (x.day >= s && x.day <= e) { R.expR += r0(x.amount); const pr = priceOn(st.prices, x.day); if (pr) R.expG += r0(x.amount) / pr; }
  for (const p of st.payments) if (p.day >= s && p.day <= e && (!p.unit || p.unit === "r")) { if (p.dir === "in") R.inR += r0(p.amount); else R.outR += r0(p.amount); }
  const avg = priceN ? priceSum / priceN : priceOn(st.prices, e);
  R.price = avg; R.profitG = g3(R.marginG + (avg ? R.marginR / avg : 0)); R.profitR = r0(R.marginR + R.marginG * avg);
  R.netR = R.profitR - R.expR; R.netG = g3(R.profitG - R.expG);
  // profit and loss (owner 2026-12-06): rials and gold kept apart. Rials: the sales profit, less what was paid for customers'
  // old gold and for melt, plus melt sold, less the shop's costs. Gold: the gram sales profit, plus the gold bought from
  // customers (less what went to their gram accounts) and melt bought, less melt sold. Each also shown in the other unit.
  const pr = avg || 0, pl = { r: r0(R.marginR - R.buyR - R.meltBuyR + R.meltSellR - R.expR + R.accR), g: g3(R.marginG + R.buyG - R.buyGg + R.meltBuyG - R.meltSellG) };
  pl.rInG = pr ? g3(pl.r / pr) : 0; pl.gInR = r0(pl.g * pr); pl.totalR = pl.r + pl.gInR; pl.totalG = pr ? g3(pl.g + pl.r / pr) : pl.g; R.pl = pl;
  for (const k of ["saleG", "marginG", "buyG", "buyGg", "soldW", "soldG", "buyW", "meltIn", "meltOut", "meltBuyG", "meltSellG", "miscIn", "miscOut", "recvG", "rawSoldG", "rawBuyG", "wageBuyG"]) R[k] = g3(R[k]);
  return R;
}

// ---------- stock ----------
/** each product's pieces now, per model (variant): opening count + received − sold, and every movement with its invoice */
export function stock(products, invoices) {
  const S = {};
  for (const p of products) { S[p.id] = { qty: 0, weight: 0, v: {}, moves: [] }; for (const v of p.variants || []) S[p.id].v[v.id] = r0(v.open); }
  for (const raw of invoices) { const i = normalize(raw);
    for (const l of i.items || []) { if (!l.productId || !S[l.productId] || !(+l.weight > 0)) continue; const X = S[l.productId], q = Math.max(1, r0(l.qty) || 1), s = l.dir === "in" ? 1 : -1;
      if (l.variantId) X.v[l.variantId] = (X.v[l.variantId] || 0) + s * q;
      X.moves.push({ ret: l.ret, inv: raw.id, no: raw.no, day: raw.day, u: raw.u, partyId: raw.partyId, dir: l.dir, qty: q, weight: +l.weight, size: l.size || "", wage: l.wage }); } }
  for (const p of products) { const X = S[p.id]; X.qty = Object.values(X.v).reduce((a, n) => a + n, 0);
    X.weight = g3((p.variants || []).reduce((a, v) => a + (X.v[v.id] || 0) * (+v.weight || 0), 0)); X.moves.sort((a, b) => b.day - a.day || b.u - a.u);
    X.low = (+p.minQty || 0) > 0 && X.qty <= +p.minQty; }
  return S;
}
/** what the shop holds besides pieces: melt (with old gold bought from customers), miscellaneous gold, currencies and coins */
export function holdings(invoices, opening = {}) {
  const H = { melt: g3(opening.melt), misc: g3(opening.misc), oldGold: 0, fx: { ...(opening.fx || {}) } };
  for (const raw of invoices) { const i = invCalc(raw);
    /* old gold bought from customers is «متفرقه» (owner 2026-12-07): it never goes back on sale; it is melted or paid out
       against an account. So it adds to the miscellaneous gold, and a «متفرقه» row given out takes from it. */
    for (const l of i.melt) if (l.type === "mt") H.misc += (l.dir === "in" ? 1 : -1) * l.w750; else H.melt += (l.dir === "in" ? 1 : -1) * l.w750;
    for (const l of i.misc) H.misc += (l.dir === "in" ? 1 : -1) * l.w750;
    for (const l of i.buys) { H.misc += l.w750; H.oldGold += l.w750; }
    for (const l of i.fx) H.fx[l.cur] = (H.fx[l.cur] || 0) + (l.dir === "in" ? 1 : -1) * (+l.n || 0);
    for (const p of i.fxPay) H.fx[p.cur] = (H.fx[p.cur] || 0) + (p.dir === "out" ? -1 : 1) * (+p.n || 0); }
  H.melt = g3(H.melt); H.misc = g3(H.misc); H.oldGold = g3(H.oldGold); return H;
}

/** 10-digit Iranian national id with its check digit */
export function nidOk(v) {
  const d = digits(v); if (!/^\d{10}$/.test(d) || /^(\d)\1{9}$/.test(d)) return false;
  const s = [...d.slice(0, 9)].reduce((a, c, i) => a + +c * (10 - i), 0) % 11, c = +d[9];
  return s < 2 ? c === s : c === 11 - s;
}
/** 16-digit bank card with its Luhn check */
export function cardOk(v) {
  const d = digits(v); if (!/^\d{16}$/.test(d)) return false;
  let s = 0; for (let i = 0; i < 16; i++) { let x = +d[i]; if (i % 2 === 0) { x *= 2; if (x > 9) x -= 9; } s += x; } return s % 10 === 0;
}
