// Vellor FI phase E (owner «تایید» 2026-12-09): audit alerts and the owner's dashboard. Read-only: no check ever changes an
// invoice, a party or a payment. The only thing written is the owner's own «بررسی شد» mark and the «N days» setting, both in
// the settings record "fiaudit", which the change log (phase A) records like every other save: who marked what, and when.
//
// The checks (each finding: id, kind, sev, party, inv, r/g/fx impact, day, text):
//   dup   possible duplicate: same party, same day, same totals (goods in rials and grams, and the effect on the account).
//   due   overdue: an invoice still open after its due date (phase B FIFO: payments settle the oldest documents first).
//   edit  an invoice edited or deleted more than N days after it was made (N in settings, default 1). From the change log.
//   big   unusually large: an invoice of a party with at least 5 earlier invoices whose size (rials of goods, or grams moved)
//         is over 3 × the median of those earlier ones. Over 5 × is «زیاد», otherwise «متوسط». Nothing more clever than that.
//   neg   negative stock: from phase C's stock function when it is merged (setStockSource), else calc.js stock() per model.
// A finding's id comes from what it is about (the invoice ids, the log entry id, the product), so a «بررسی شد» mark stays
// on it as long as the finding exists.
import * as DB from "./store.js";
import * as J from "./jalali.js";
import * as FI from "./fi.js?v=1";
import { fa, gr, r0, g3, faDigits, FX, fxName, fxFmt, invCalc, balance, stock } from "./calc.js?v=25";

export const SET_ID = "fiaudit";
export const BIG = { min: 5, x: 3, high: 5 };
const DAY = 864e5;
const KIND = { dup: "فاکتور تکراری؟", due: "سررسید گذشته", edit: "ویرایش یا حذف دیرهنگام", big: "مبلغ غیرعادی", neg: "موجودی منفی" };
const KSHORT = { dup: "تکراری", due: "سررسید", edit: "ویرایش دیر", big: "مبلغ بالا", neg: "موجودی منفی" };
const SEV = { high: "مهم", mid: "متوسط", low: "کم" }, SEVN = { high: 0, mid: 1, low: 2 };
export { KIND, SEV };

let stockSource = null;
/** phase C hook: fn(st) → [{ pid, vid, qty, name }] (qty below zero = negative). Until then calc.js stock() is used. */
export const setStockSource = fn => { stockSource = typeof fn === "function" ? fn : null; };

// ---------- the checks (pure: everything comes in through st) ----------
const gMoved = i => g3([...i.items.map(l => Math.abs(l.totalG || 0)), ...i.buys.map(l => Math.abs(l.totalG || 0)), ...i.melt.filter(l => l.mode !== "r").map(l => l.w750), ...i.misc.map(l => l.w750)].reduce((a, v) => a + v, 0));
const sizeOf = i => ({ r: Math.abs(r0(i.goodsR)), g: gMoved(i) });
const fxKey = o => Object.keys(o || {}).filter(k => Math.abs(o[k]) > 1e-9).sort().map(k => k + ":" + Math.round(o[k] * 100)).join(",");
const effDiff = (a, b) => { const fx = {}; for (const k of new Set([...Object.keys(a.fxd || {}), ...Object.keys(b.fxd || {})])) { const v = (b.fxd[k] || 0) - (a.fxd[k] || 0); if (Math.abs(v) > 1e-9) fx[k] = v; }
  return { r: r0(b.r - a.r), g: g3(b.g - a.g), fx }; };
const NONE = { r: 0, g: 0, fxd: {} };
const median = L => { const s = [...L].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const invNo = i => faDigits(String(i.no ?? ""));

/** st: { parties, invoices, payments, products, log (entries), today, days (N) } → findings, most serious first */
export function audit(st) {
  const T = st.today, N = st.days ?? 1, out = [], name = id => (st.parties.find(p => p.id === id) || {}).name || "";
  const C = st.invoices.map(raw => ({ raw, i: invCalc(raw) }));

  // dup
  const groups = {};
  for (const { raw, i } of C) { const s = sizeOf(i); if (!raw.partyId || (!s.r && !s.g && !i.r && !i.g && !fxKey(i.fxd))) continue; // money-only invoices count too
    const k = [raw.partyId, raw.day, s.r, s.g, i.r, i.g, fxKey(i.fxd)].join("|"); (groups[k] || (groups[k] = [])).push(i); }
  for (const L of Object.values(groups)) if (L.length > 1) { L.sort((a, b) => (a.c || a.u || 0) - (b.c || b.u || 0)); const f = L[0], s = sizeOf(f);
    out.push({ id: "dup:" + L.map(x => x.id).sort().join("+"), kind: "dup", sev: "high", party: f.partyId, inv: f.id, invs: L.map(x => ({ id: x.id, no: x.no })), day: f.day,
      r: (s.r || Math.abs(f.r)) * (L.length - 1), g: g3((s.g || Math.abs(f.g)) * (L.length - 1)), fx: Object.fromEntries(Object.entries(f.fxd || {}).filter(([, v]) => v).map(([k, v]) => [k, Math.abs(v) * (L.length - 1)])),
      text: `${fa(L.length)} فاکتور برای ${name(f.partyId) || "یک طرف‌حساب"} در یک روز با مبلغ یکسان: ${L.map(invNo).join("، ")}. اگر یکی اشتباهی دو بار ثبت شده، حذفش کنید.` }); }

  // due (phase B)
  for (const x of FI.parties({ parties: st.parties, invoices: st.invoices, payments: st.payments }, T)) for (const [u, a] of Object.entries(x.A)) for (const it of a.items) {
    if (!it.due || it.due >= T || !it.inv) continue; const late = T - it.due, ours = a.sign < 0, amt = u === "r" || u === "g" ? { [u]: it.left } : { fx: { [u]: it.left } };
    out.push({ id: `due:${it.inv}:${u}`, kind: "due", sev: late > 60 ? "high" : late > 30 ? "mid" : "low", party: x.p.id, inv: it.inv, invs: [{ id: it.inv, no: it.no }], day: it.due, r: 0, g: 0, fx: {}, ...amt, late, ours,
      text: ours ? `${fa(late)} روز از سررسید پرداخت ما به ${x.p.name || "این طرف‌حساب"} گذشته و هنوز تسویه نشده.` : `${fa(late)} روز از سررسید گذشته و ${x.p.name || "این طرف‌حساب"} هنوز پرداخت نکرده.` }); }

  // edit / delete (phase A log): the record after each step is the next step's `prev`, or today's record
  const live = Object.fromEntries(st.invoices.map(i => [i.id, i])), byRid = {};
  for (const e of st.log) if (e.col === "invoices" && e.k !== "restore") (byRid[e.rid] || (byRid[e.rid] = [])).push(e);
  for (const [rid, L] of Object.entries(byRid)) { L.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    const made = L.find(e => e.act === "n");
    L.forEach((e, k) => { if ((e.act !== "e" && e.act !== "d") || !e.prev) return;
      const b = e.prev, after = e.act === "d" ? null : k + 1 < L.length ? L[k + 1].prev : live[rid] || null;
      const born = b.c || (made && made.at) || null, age = born ? Math.floor((e.at - born) / DAY) : J.dayOf(new Date(e.at)) - b.day;
      if (age <= N) return;
      const d = effDiff(invCalc(b), after ? invCalc(after) : NONE), moved = d.r || d.g || Object.keys(d.fx).length;
      out.push({ id: "edit:" + e.id, kind: "edit", sev: e.act === "d" || (moved && age > 7) ? "high" : moved ? "mid" : "low", party: b.partyId, inv: rid, gone: !live[rid], invs: [{ id: rid, no: b.no }],
        day: J.dayOf(new Date(e.at)), at: e.at, by: e.by, act: e.act, age, r: d.r, g: d.g, fx: d.fx,
        text: `فاکتور ${invNo(b)} ${fa(age)} روز بعد از ثبت ${e.act === "d" ? "حذف شد" : "ویرایش شد"}${e.act === "e" && !moved ? "؛ مانده‌ی حساب عوض نشد" : ""}.` }); }); }

  // big
  const byParty = {};
  for (const x of C) if (x.raw.partyId) (byParty[x.raw.partyId] || (byParty[x.raw.partyId] = [])).push(x);
  for (const L of Object.values(byParty)) { L.sort((a, b) => a.raw.day - b.raw.day || (a.raw.c || a.raw.u || 0) - (b.raw.c || b.raw.u || 0));
    L.forEach((x, k) => { const s = sizeOf(x.i);
      for (const u of ["r", "g"]) { const prev = L.slice(0, k).map(y => sizeOf(y.i)[u]).filter(v => v > 0); if (prev.length < BIG.min || !s[u]) continue;
        const m = median(prev), times = s[u] / m; if (!(m > 0) || times <= BIG.x) continue;
        out.push({ id: `big:${x.i.id}:${u}`, kind: "big", sev: times > BIG.high ? "high" : "mid", party: x.raw.partyId, inv: x.i.id, invs: [{ id: x.i.id, no: x.i.no }], day: x.raw.day,
          r: u === "r" ? s.r : 0, g: u === "g" ? s.g : 0, fx: {}, times,
          text: `فاکتور ${invNo(x.i)} حدود ${fa(times, 1)} برابر فاکتورهای معمول ${name(x.raw.partyId) || "این طرف‌حساب"} است (معمولاً ${u === "r" ? fa(r0(m)) + " ریال" : gr(g3(m)) + " گرم"}). اگر درست است، «بررسی شد» بزنید.` }); } }); }

  // neg
  const negs = stockSource ? (stockSource(st) || []) : negFromCalc(st);
  for (const n of negs) if (n.qty < 0) out.push({ id: `neg:${n.pid}:${n.vid || ""}`, kind: "neg", sev: "high", party: "", inv: n.inv || "", invs: n.inv ? [{ id: n.inv, no: n.no }] : [], pid: n.pid, day: n.day || T, r: 0, g: 0, fx: {}, qty: n.qty,
    text: `از «${n.name || "کالا"}» ${fa(-n.qty)} عدد بیشتر از موجودی فروش ثبت شده. ورودی‌ها یا موجودی اول دوره را ببینید.` });

  return out.sort((a, b) => SEVN[a.sev] - SEVN[b.sev] || b.day - a.day);
}
function negFromCalc(st) {
  const S = stock(st.products || [], st.invoices), L = [];
  for (const p of st.products || []) { const X = S[p.id]; if (!X) continue;
    for (const v of p.variants || []) { const q = X.v[v.id] || 0; if (q >= 0) continue; const m = X.moves.find(x => x.dir !== "in");
      L.push({ pid: p.id, vid: v.id, qty: q, name: [p.code && faDigits(p.code), p.name, v.size && "سایز " + faDigits(v.size)].filter(Boolean).join(" "), inv: m && m.inv, no: m && m.no, day: m && m.day }); } }
  return L;
}

/** the dashboard's numbers: what others owe the shop and what the shop owes, in rials, grams and each currency (the same
 *  balance() the party pages use), with the parties behind each; this month's sales invoices */
export function totals(st) {
  const T = st.today, U = {}, add = (u, side, p, v) => { const X = (U[u] || (U[u] = { dr: { sum: 0, L: [] }, cr: { sum: 0, L: [] } }))[side]; X.sum += v; X.L.push({ p, v }); };
  for (const p of st.parties) { const b = balance(p.id, st.invoices, st.payments, p);
    if (Math.abs(b.r) >= 1) add("r", b.r > 0 ? "dr" : "cr", p, Math.abs(b.r));
    if (Math.abs(b.g) >= 0.0005) add("g", b.g > 0 ? "dr" : "cr", p, Math.abs(b.g));
    for (const [k, v] of Object.entries(b.fx)) if (Math.abs(v) >= 0.005) add(k, v > 0 ? "dr" : "cr", p, Math.abs(v)); }
  for (const [u, X] of Object.entries(U)) for (const s of ["dr", "cr"]) { X[s].sum = u === "r" ? r0(X[s].sum) : u === "g" ? g3(X[s].sum) : Math.round(X[s].sum * 100) / 100; X[s].L.sort((a, b) => b.v - a.v); }
  const [ms] = J.monthRange(T), sales = st.invoices.map(r => invCalc(r)).filter(i => i.day >= ms && i.day <= T && (i.saleR > 0 || i.saleG > 0)).sort((a, b) => b.day - a.day || (b.c || b.u || 0) - (a.c || a.u || 0));
  return { U, sales, ms };
}

// ---------- the owner's marks ----------
const setRec = () => DB.get("settings", SET_ID) || { id: SET_ID, days: 1, rev: {} };
export const days = () => { const d = +setRec().days; return Number.isFinite(d) && d >= 0 ? d : 1; };
export const reviewed = () => setRec().rev || {};
/** marks or unmarks one finding; saved in settings, so the change log keeps who did it and when */
export function toggleReview(fid, by) { const s = setRec(), rev = { ...(s.rev || {}) };
  if (rev[fid]) delete rev[fid]; else rev[fid] = { by: by || "", at: Date.now() };
  DB.save("settings", { ...s, id: SET_ID, rev }); }
export const setDays = n => DB.save("settings", { ...setRec(), id: SET_ID, days: Math.max(0, Math.round(+n || 0)) });

// ---------- screens (owner only; app.js routes #/fi/home, #/fi/audit, #/fi/who, #/fi/sales here) ----------
let UI = null;
/** app.js hands over its page frame and helpers once: { shell, toast, me } */
export const ui = o => { UI = o; };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const dstr = d => faDigits(J.str(d));
const uAmt = (u, v) => u === "r" ? `${fa(v)} ریال` : u === "g" ? `${gr(v)} گرم` : `${fxFmt(u, v)} ${fxName(u)}`;
const uName = u => u === "r" ? "ریال" : u === "g" ? "طلا (گرم ۷۵۰)" : fxName(u);
const signed = (u, v) => `${v > 0 ? "+" : "−"}${uAmt(u, Math.abs(v))}`;
const impact = f => { const L = [];
  if (f.kind === "neg") return `کسری ${fa(-f.qty)} عدد`;
  if (f.r) L.push(f.kind === "edit" ? signed("r", f.r) : uAmt("r", f.r)); if (f.g) L.push(f.kind === "edit" ? signed("g", f.g) : uAmt("g", f.g));
  for (const [k, v] of Object.entries(f.fx || {})) L.push(f.kind === "edit" ? signed(k, v) : uAmt(k, v));
  return L.join(" · ") || "—"; };
const st = () => ({ parties: DB.all("parties"), invoices: DB.all("invoices"), payments: DB.all("payments"), products: DB.all("products"), log: DB.logEntries(), today: J.today(), days: days() });
const who = id => (DB.get("users", id) || {}).name || "";
const tag = f => `<em class="tag ${f.sev === "high" ? "ret" : f.sev === "mid" ? "buy" : ""}">${SEV[f.sev]}</em>`;

function findingHTML(f, R) {
  const p = f.party && DB.get("parties", f.party), r = R[f.id];
  const links = f.invs.map(x => f.gone ? `<a href="#/hist/invoices/${esc(x.id)}">تاریخچه‌ی فاکتور ${esc(faDigits(String(x.no ?? "")))}</a>` : `<a href="#/inv/${esc(x.id)}">فاکتور ${esc(faDigits(String(x.no ?? "")))}</a>`);
  if (f.kind === "edit" && !f.gone) links.push(`<a href="#/hist/invoices/${esc(f.inv)}">تاریخچه</a>`);
  if (f.kind === "neg") links.push(`<a href="#/product/${esc(f.pid)}">کالا</a>`);
  return `<section class="card${r ? " done" : ""}"><div class="kv"><span>${KIND[f.kind]} ${tag(f)}</span><b>${dstr(f.day)}</b></div>
    <p>${esc(f.text)}</p>
    ${p ? `<div class="kv"><span>طرف‌حساب</span><b><a href="#/fi/p/${esc(p.id)}">${esc(p.name)}</a></b></div>` : ""}
    <div class="kv"><span>${f.kind === "edit" ? "اثر روی مانده" : "مبلغ"}</span><b>${impact(f)}</b></div>
    ${f.kind === "edit" && f.by ? `<div class="kv"><span>کاربر</span><b>${esc(who(f.by) || "—")}</b></div>` : ""}
    <p class="note">${links.join(" · ")}</p>
    <div class="actions"><button type="button" class="btn sm${r ? "" : " pri"}" data-fe="rev" data-id="${esc(f.id)}" aria-pressed="${!!r}">${r ? "✓ بررسی شد" : "بررسی شد"}</button>
      ${r ? `<small class="sub">${esc(who(r.by) || "")} · ${dstr(J.dayOf(new Date(r.at)))}</small>` : ""}</div></section>`;
}
let AF = { k: "all", done: 0 };
export function auditView(q) {
  if (q && q.get("k")) AF.k = q.get("k");
  const F = audit(st()), R = reviewed(), open = F.filter(f => !R[f.id]);
  const L = F.filter(f => (AF.k === "all" || f.kind === AF.k) && (AF.done || !R[f.id]));
  const n = k => open.filter(f => k === "all" || f.kind === k).length;
  UI.shell("هشدارها", `<p class="note">برنامه فاکتورها را می‌گردد و موارد مشکوک را نشان می‌دهد. هیچ چیزی را خودش عوض نمی‌کند. هر مورد را دیدید، «بررسی شد» بزنید.</p>
    <div class="seg wide">${[["all", "همه"], ...Object.entries(KSHORT)].map(([k, t]) => `<button type="button" data-fe="k" data-k="${k}" class="${AF.k === k ? "on" : ""}">${t} <small>${fa(n(k))}</small></button>`).join("")}</div>
    <div class="actions"><button type="button" class="btn sm ghost" data-fe="done">${AF.done ? "فقط بررسی‌نشده‌ها" : "نمایش بررسی‌شده‌ها هم"}</button></div>
    ${L.length ? L.map(f => findingHTML(f, R)).join("") : `<p class="empty">${open.length ? "در این دسته موردی نیست." : "موردی برای بررسی نیست."}</p>`}
    <form class="card" id="fedays"><h2>تنظیم</h2><p class="note">ویرایش یا حذف فاکتوری که بیشتر از این تعداد روز از ثبتش گذشته، هشدار می‌دهد.</p>
      <div class="grid"><label class="f"><span>روز</span><input name="d" class="num" inputmode="numeric" value="${fa(days())}"></label></div><button class="btn wide">ذخیره</button></form>
    <p class="note">مبلغ غیرعادی یعنی فاکتوری بیش از ${fa(BIG.x)} برابر فاکتورهای معمول همان طرف‌حساب (وقتی دست‌کم ${fa(BIG.min)} فاکتور قبلی دارد).</p>`, { back: 1 });
  const f = document.getElementById("fedays"); if (f) f.onsubmit = e => { e.preventDefault(); const v = +String(f.d.value).replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c));
    if (!Number.isFinite(v) || v < 0) return UI.toast("یک عدد بنویسید", 1); setDays(v); UI.toast("ذخیره شد"); auditView(); };
}
export function home() {
  const S = st(), Tt = totals(S), F = audit(S), R = reviewed(), open = F.filter(f => !R[f.id]), c = k => open.filter(f => f.sev === k).length;
  const units = Object.keys(Tt.U).sort((a, b) => (a === "r" ? -2 : a === "g" ? -1 : 0) - (b === "r" ? -2 : b === "g" ? -1 : 0));
  const box = (u, s) => { const X = Tt.U[u][s]; return X.L.length ? `<a class="row" href="#/fi/who?u=${u}&s=${s}"><span class="t">${s === "dr" ? "طلب ما" : "بدهی ما"}</span><span class="v"><span class="bal ${s}">${uAmt(u, X.sum)}</span></span><span class="s">${fa(X.L.length)} طرف‌حساب</span></a>` : ""; };
  UI.shell("داشبورد مدیر", `<p class="note">فقط خواندنی. روی هر عدد بزنید تا جزئیاتش را ببینید.</p>
    <section class="card"><h2>هشدارهای باز</h2><a class="row" href="#/fi/audit"><span class="t">${open.length ? `${fa(open.length)} مورد بررسی‌نشده` : "موردی نیست"}</span>
      <span class="s">${open.length ? [["high", "مهم"], ["mid", "متوسط"], ["low", "کم"]].filter(([k]) => c(k)).map(([k, t]) => `${t} ${fa(c(k))}`).join(" · ") : "همه بررسی شده"}</span></a></section>
    <section class="card"><h2>فروش این ماه</h2><a class="row" href="#/fi/sales"><span class="t">${fa(Tt.sales.length)} فاکتور فروش</span><span class="s">از ${dstr(Tt.ms)} تا امروز</span></a></section>
    ${units.length ? units.map(u => `<section class="card"><h2>${uName(u)}</h2><div class="list">${box(u, "dr")}${box(u, "cr")}</div></section>`).join("") : `<section class="card"><p class="empty">همه‌ی حساب‌ها تسویه است.</p></section>`}
    <div class="actions"><a class="btn sm ghost" href="#/fi">سن بدهی‌ها</a><a class="btn sm ghost" href="#/log">تاریخچه‌ی تغییرات</a></div>`);
}
export function whoView(q) {
  const u = q.get("u") || "r", s = q.get("s") === "cr" ? "cr" : "dr", X = ((totals(st()).U[u] || {})[s]) || { sum: 0, L: [] };
  UI.shell(`${s === "dr" ? "طلب ما" : "بدهی ما"} · ${uName(u)}`, `<section class="card"><div class="kv big"><span>جمع</span><b class="${s}">${uAmt(u, X.sum)}</b></div>
    ${X.L.length ? `<div class="list">${X.L.map(x => `<a class="row" href="#/fi/p/${esc(x.p.id)}"><span class="t">${esc(x.p.name || "—")}</span><span class="v"><span class="bal ${s}">${uAmt(u, x.v)}</span></span></a>`).join("")}</div>` : `<p class="empty">موردی نیست.</p>`}</section>`, { back: 1 });
}
export function salesView() {
  const Tt = totals(st());
  UI.shell("فروش این ماه", `<p class="note">فاکتورهایی که در آن‌ها کالا فروخته شده، از ${dstr(Tt.ms)} تا امروز.</p>
    <section class="card">${Tt.sales.length ? `<div class="list">${Tt.sales.map(i => `<a class="row" href="#/inv/${esc(i.id)}"><span class="t">فاکتور ${esc(faDigits(String(i.no ?? "")))} · ${esc((DB.get("parties", i.partyId) || {}).name || "—")}</span>
      <span class="s">${dstr(i.day)}</span><span class="v">${[i.saleR ? uAmt("r", i.saleR) : "", i.saleG ? uAmt("g", i.saleG) : ""].filter(Boolean).join(" · ")}</span></a>`).join("")}</div>` : `<p class="empty">این ماه هنوز فروشی ثبت نشده.</p>`}</section>`, { back: 1 });
}
if (typeof document !== "undefined") document.addEventListener("click", e => {
  const b = e.target.closest("[data-fe]"); if (!b || !UI) return;
  if (b.dataset.fe === "rev") { toggleReview(b.dataset.id, (UI.me() || {}).id); auditView(); }
  else if (b.dataset.fe === "k") { AF.k = b.dataset.k; auditView(); }
  else if (b.dataset.fe === "done") { AF.done = AF.done ? 0 : 1; auditView(); }
});
