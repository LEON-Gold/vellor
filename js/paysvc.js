// «پی»ها (v63 item 5, owner 2026-12-17): buy-now-pay-later services (اسنپ‌پی، تارا، …). A customer pays the shop through one;
// the customer's account is settled at once, but the money is NOT the shop's yet: the service owes it and pays it later.
// So these pays stay out of the till and out of the day's and month's money in, and get their own page: what each service owes,
// in rials and in grams (rials ÷ the invoice's gram price), and the settlements the shop records when a service pays.
// Pure: no DOM, no store. Settings record "paysvc" = { list: [{ id, name, off }], settles: [{ id, svc, amount, acct, day, note }] }.
import { r0, g3, SVC as BUILTIN, SVC_PREFIX as PREFIX, isSvc } from "./calc.js?v=27";
export { BUILTIN, PREFIX, isSvc };

export const SET_ID = "paysvc";

/** every service by method key: the built-in ones (the owner may switch them off) and the owner's own */
export function services(rec = {}) {
  const L = rec.list || [], over = Object.fromEntries(L.filter(x => Object.hasOwn(BUILTIN, x.id)).map(x => [x.id, x]));
  const out = Object.entries(BUILTIN).map(([id, name]) => ({ id, name: (over[id] && over[id].name) || name, off: !!(over[id] && over[id].off), builtin: true }));
  for (const x of L) if (!Object.hasOwn(BUILTIN, x.id) && x.name) out.push({ id: x.id.startsWith(PREFIX) ? x.id : PREFIX + x.id, name: x.name, off: !!x.off });
  return out;
}

/** settlements as till transfers into the shop's account they were paid to (from nowhere: money that arrives) */
export const asTransfers = (rec = {}) => (rec.settles || []).filter(x => +x.amount > 0).map(x => ({ id: "ps-" + x.id, from: null, to: x.acct, amount: r0(x.amount), day: x.day }));

/** per service: pays received through it (rials, grams), refunds sent through it, settlements, and what it still owes.
 *  invoices: raw invoice records; priceOf(inv) → the gram price used for the gram figure (the invoice's own price, else that day's). */
export function ledger(invoices, rec = {}, priceOf = i => +i.price || 0, s = -Infinity, e = Infinity) {
  const S = {};
  for (const v of services(rec)) S[v.id] = { ...v, n: 0, inR: 0, outR: 0, g: 0, settled: 0, owedR: 0, owedG: 0, rows: [], settles: [] };
  const get = m => S[m] || (S[m] = { id: m, name: m, off: false, n: 0, inR: 0, outR: 0, g: 0, settled: 0, owedR: 0, owedG: 0, rows: [], settles: [] });
  for (const i of invoices) {
    if (i.del || !(i.day >= s && i.day <= e)) continue;
    const pr = priceOf(i);
    for (const p of i.pays || []) {
      if (!isSvc(p.method) || !(+p.amount > 0)) continue;
      const X = get(p.method), a = r0(p.amount), sg = p.dir === "out" ? -1 : 1, g = pr ? g3(a / pr) : 0;
      X.n++; if (sg > 0) X.inR += a; else X.outR += a; X.g = g3(X.g + sg * g);
      X.rows.push({ inv: i.id, no: i.no, day: i.day, partyId: i.partyId, dir: p.dir === "out" ? "out" : "in", amount: a, g, track: (p.rcpt || {}).no || "" });
    }
  }
  for (const x of rec.settles || []) {
    if (!(x.day >= s && x.day <= e) || !(+x.amount > 0)) continue;
    const X = get(x.svc); X.settled += r0(x.amount); X.settles.push(x);
  }
  for (const X of Object.values(S)) {
    X.owedR = X.inR - X.outR - X.settled;
    // the grams still owed: the received grams less the settled share, at the service's own average gram price
    const avg = X.g && X.inR - X.outR ? (X.inR - X.outR) / X.g : 0;
    X.owedG = avg ? g3(X.owedR / avg) : 0;
    X.rows.sort((a, b) => b.day - a.day); X.settles.sort((a, b) => b.day - a.day);
  }
  const list = Object.values(S).filter(X => !X.off || X.n || X.settled);
  return { list, owedR: list.reduce((a, X) => a + X.owedR, 0), owedG: g3(list.reduce((a, X) => a + X.owedG, 0)) };
}
