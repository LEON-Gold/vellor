// Money and gold arithmetic. Rials are whole numbers; grams keep 3 decimals. Prices are for one gram of 18 karat (750).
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

/** a sale line: gold at the day's price, then wage on the gold, profit on gold + wage, tax on wage + profit */
export function saleLine(l, price, taxPct) {
  const w = to750(l.weight, l.karat), gold = r0(w * price), wage = r0(gold * (+l.wage || 0) / 100);
  const profit = r0((gold + wage) * (+l.profit || 0) / 100), tax = r0((wage + profit) * (+taxPct || 0) / 100);
  const cost = r0(gold * (+l.costWage || 0) / 100);
  return { ...l, w750: w, gold, wageR: wage, profitR: profit, tax, amount: gold + wage + profit + tax, margin: profit + wage - cost };
}
/** a purchase from a customer: grams (as 750) at the price paid for one gram */
export function buyLine(l, price) {
  const w = to750(l.weight, l.karat), p = +l.price || price;
  return { ...l, w750: w, price: p, amount: r0(w * p) };
}
export function invoiceTotals(inv) {
  const sub = (inv.lines || []).reduce((s, l) => s + (l.amount || 0), 0), disc = r0(inv.discount);
  const total = Math.max(0, sub - disc), paid = (inv.pays || []).reduce((s, p) => s + r0(p.amount), 0);
  return { sub, disc, total, paid, remain: total - paid };
}

/** a party's balance: positive = owes the shop (بدهکار), negative = the shop owes them (بستانکار) */
export function balance(partyId, invoices, payments, party) {
  let r = r0(party && party.openR), g = g3(party && party.openG);
  for (const i of invoices) if (i.partyId === partyId) { const t = invoiceTotals(i); r += i.type === "buy" ? -t.remain : t.remain; }
  for (const p of payments) if (p.partyId === partyId) { const s = p.dir === "in" ? -1 : 1; if (p.unit === "g") g += s * (+p.amount || 0); else r += s * r0(p.amount); }
  return { r, g: g3(g) };
}

/** the gram price that applied on a day: the latest one set on or before it */
export function priceOn(prices, day) {
  let best = null; for (const p of prices) if (p.day <= day && (!best || p.day > best.day || (p.day === best.day && p.u > best.u))) best = p;
  return best ? +best.gram : 0;
}

export function period(kind, off, day = J.today()) { const P = period0(kind, off, day); return { ...P, label: faDigits(P.label) }; }
function period0(kind, off, day) {
  if (kind === "d") { const d = day + off; return { s: d, e: d, label: (off === 0 ? "امروز، " : off === -1 ? "دیروز، " : "") + J.longStr(d) }; }
  if (kind === "w") { const s = J.weekStart(day) + off * 7; return { s, e: s + 6, label: `هفته‌ی ${J.str(s)} تا ${J.str(s + 6)}` }; }
  let [y, m] = J.d2j(day); m += off; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; }
  const [s, e] = J.monthRange(J.j2d(y, m, 1)); return { s, e, label: `${J.MONTHS[m - 1]} ${y}` };
}

/** profit and the rest for days s..e; grams are each amount at its own day's price */
export function report(st, s, e) {
  const R = { sales: 0, saleR: 0, profitR: 0, profitG: 0, buys: 0, buyR: 0, buyG: 0, expR: 0, expG: 0, inR: 0, outR: 0, noCost: 0, sellers: {} };
  for (const i of st.invoices) {
    if (i.day < s || i.day > e) continue;
    const t = invoiceTotals(i), pr = +i.price || priceOn(st.prices, i.day);
    if (i.type === "buy") { R.buys++; R.buyR += t.total; R.buyG += (i.lines || []).reduce((a, l) => a + (l.w750 || 0), 0); continue; }
    const m = (i.lines || []).reduce((a, l) => a + (l.margin || 0), 0) - t.disc;
    R.noCost += (i.lines || []).filter(l => !(+l.costWage)).length;
    R.sales++; R.saleR += t.total; R.profitR += m; if (pr) R.profitG += m / pr;
    const k = i.seller || "—", S = R.sellers[k] || (R.sellers[k] = { n: 0, total: 0, profit: 0 }); S.n++; S.total += t.total; S.profit += m;
  }
  for (const x of st.expenses) if (x.day >= s && x.day <= e) { R.expR += r0(x.amount); const pr = priceOn(st.prices, x.day); if (pr) R.expG += r0(x.amount) / pr; }
  for (const p of st.payments) if (p.day >= s && p.day <= e && p.unit !== "g") { if (p.dir === "in") R.inR += r0(p.amount); else R.outR += r0(p.amount); }
  R.netR = R.profitR - R.expR; R.netG = R.profitG - R.expG; R.buyG = g3(R.buyG);
  return R;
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
