// Vellor gallery accounting: screens. Data lives in store.js, arithmetic in calc.js.
import * as DB from "./store.js";
import * as J from "./jalali.js";
import * as FI from "./fi.js?v=1";
import * as FC from "./fi-c.js?v=1";
import * as FD from "./fi-d.js?v=2";
import * as FE from "./fi-e.js?v=1";
import { HELP, helpKey } from "./help.js?v=4";
import * as GL from "./glass.js?v=2";
import * as PS from "./paysvc.js?v=2";
import { num, digits, fa, gr, r0, g3, faDigits, lab, MITHQAL, pctOk, FX, fxName, fxFmt, itemCalc, buyCalc, meltCalc, tradeCalc, invCalc, normalize, addBal, balance, priceOn, period, report, stock, holdings, nidOk, cardOk, latin, tillCalc } from "./calc.js?v=27";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const main = () => $("#main");
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
const day = () => J.today();
const dstr = d => faDigits(J.str(d));
const money = n => `${fa(n)} <small>ریال</small>`;
const moneyC = n => `${cnt(n)} <small>ریال</small>`;
const bal = (v, u) => { const z = u === "g" ? Math.abs(v) < 0.0005 : Math.abs(v) < 1; if (z) return `<span class="bal zero">تسویه</span>`;
  return `<span class="bal ${v > 0 ? "dr" : "cr"}">${u === "g" ? gr(Math.abs(v)) + " گرم" : fa(Math.abs(v)) + " ریال"} ${v > 0 ? "بدهکار" : "بستانکار"}</span>`; };

const PLDIR = { in: "سود (بیشتر گرفتیم)", out: "زیان (کمتر گرفتیم)" };
export const PAY = { cash: "نقد", pos: "کارتخوان", card: "کارت به کارت", check: "چک", snapp: "اسنپ‌پی", digi: "دیجی‌پی", tara: "تارا", azki: "ازکی‌پی", torob: "ترب‌پی" };
const RECEIPT = new Set(["pos", "card"]);
// buy now, pay later services (owner, 2026-11-29): the order or tracking number is kept, no card details
const TRACK = new Set(["snapp", "digi", "tara", "azki", "torob"]);
// «پی»ها (v63 item 5): the owner's own services join the method list as "ps:<id>"; render() keeps PAY, PAYX and TRACK in step
const psRec = () => DB.get("settings", PS.SET_ID) || { id: PS.SET_ID, list: [], settles: [] };
function syncSvc() { for (const v of PS.services(psRec())) { PAY[v.id] = v.name; PAYX[v.id] = v.name; TRACK.add(v.id); } }
// the till's transfers: the owner's moves between accounts, plus each service's settlement arriving in the account it was paid to
const tillXf = () => xfers().concat(PS.asTransfers(psRec()));
export const XCAT = { rent: "اجاره", wage: "حقوق و دستمزد", bills: "قبض‌ها", repair: "تعمیر و ساخت", pack: "بسته‌بندی", ads: "تبلیغات", tax: "مالیات و عوارض", bank: "کارمزد بانک", other: "سایر" };

// ---------- state ----------
const st = () => ({ invoices: DB.all("invoices"), payments: DB.all("payments"), prices: DB.all("prices"), expenses: DB.all("expenses"), settles: PS.asTransfers(psRec()) });
// the shop's money accounts (owner 2026-12-07: «بخش صندوق»): the cash box, bank accounts the owner adds, edits or removes, and the card reader
const ACCT0 = [{ id: "cash", k: "cash", name: "صندوق نقدی مغازه", open: 0 }, { id: "pos", k: "pos", name: "کارتخوان", open: 0 }];
const accts = () => (DB.get("settings", "accounts") || {}).list || ACCT0;
const actOf = k => accts().filter(a => a.k === k && !a.off);
const saveAccts = list => DB.save("settings", { id: "accounts", list });
const xfers = () => (DB.get("settings", "xfers") || {}).list || [];
function acctFields(l, f) {
  if (l.method === "disc" || l.method === "pl" || l.method === "pct" || l.method === "fx") return "";
  const O = L => Object.fromEntries(L.map(a => [a.id, a.name])), b = actOf("bank");
  if (l.method === "cash") { const c = actOf("cash"); return c.length > 1 ? f("acct", "صندوق", { opts: O(c) }) : ""; }
  if (l.method === "pos") { const p = actOf("pos"); return (p.length > 1 ? f("acct", "کدام کارتخوان", { opts: O(p) }) : "") + (b.length ? f("dep", "مبلغ کارتخوان به کدام حساب واریز می‌شود", { opts: O(b), wide: 1 }) : ""); }
  return b.length ? f("acct", "به کدام حساب بانکی", { opts: O(b) }) : "";
}
const shop = () => DB.get("settings", "shop") || { name: "گالری ولور", tax: 0, wage: 0, profit: 0, terms: "" };
const todayPrice = () => priceOn(DB.all("prices"), day());
const me = () => { const u = DB.get("users", lsGet("vellor.user") || ""); return u && !u.off ? u : null; };
const isOwner = () => (me() || {}).role === "owner";
DB.setWho(() => (me() || {}).id || ""); // the change log records who made each step
const partyName = id => (DB.get("parties", id) || {}).name || "—";

// ---------- small UI ----------
export function toast(msg, bad) {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = msg; t.className = "show" + (bad ? " bad" : ""); clearTimeout(t._h); t._h = setTimeout(() => t.className = "", 2800);
}
const field = (label, name, val = "", o = {}) => `<label class="f${o.wide ? " wide" : ""}"><span>${esc(label)}</span><input name="${name}" value="${esc(val)}"${o.num ? ' inputmode="decimal" class="num"' : ""}${o.tel ? ' inputmode="numeric" class="num"' : ""}${o.ph ? ` placeholder="${esc(o.ph)}"` : ""}${o.req ? " required" : ""}${o.type ? ` type="${o.type}"` : ""}></label>`;
const select = (label, name, opts, val, o = {}) => `<label class="f${o.wide ? " wide" : ""}"><span>${esc(label)}</span><select name="${name}">${Object.entries(opts).map(([k, v]) => `<option value="${esc(k)}"${k === val ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
const moneyIn = v => v ? fa(v) : "";
// typed money keeps its thousands separators
document.addEventListener("input", e => { const t = e.target; if (!t.matches || !t.matches("input.money")) return;
  const raw = digits(t.value); const n = raw ? (+raw).toLocaleString("fa-IR") : ""; if (t.value !== n) { t.value = n; } });
async function hydratePhotos(root = document) { for (const img of $$("img[data-photo]", root)) { const u = await DB.photoUrl(img.dataset.photo); if (u) img.src = u; else img.closest(".ph")?.classList.add("none"); } }
const back = () => history.length > 1 ? history.back() : go("#/");
const go = h => { if (location.hash === h) render(); else location.hash = h; };

// ---------- the emblem (owner, 2026-11-29: the shop's paper invoice) ----------
function emblem(cls = "") { return `<img class="emb ${cls}" src="logo.jpg" alt="ولور" width="120" height="120">`; } // the shop's own seal, cut from its paper invoice

// ---------- layout ----------
// [href, label, icon path, managers only, where: "" both · "m" phone tabs only · "d" side menu only]
const NAV = [["#/", "خانه", "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z", 0, ""], ["#/invoices", "فاکتورها", "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5", 0, ""],
  ["#/parties", "طرف‌حساب‌ها", "M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 19v-1a3 3 0 0 0-2-2.8M17 5.2a3 3 0 0 1 0 5.6", 0, ""],
  ["#/report", "سود و گزارش", "M4 20V10M10 20V4M16 20v-7M22 20H2", 1, ""],
["#/products", "موجودی کالا", "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8", 0, "d"], ["#/market", "بازار", "M4 19h16M6 16l4-5 3 3 5-7", 0, "d"], ["#/melt", "خرید و فروش آبشده", "M5 17h14l-2-6H7zM8 11l1.5-4h5L16 11M4 20h16", 0, "d"],
  ["#/till", "صندوق و حساب‌ها", "M3 6h18v13H3zM3 10h18M7 15h3M15 15h2", 1, "d"], ["#/expenses", "هزینه‌های مغازه", "M3 7h18v12H3zM3 11h18M16 15h2", 1, "d"], ["#/paysvc", "پی‌ها (اسنپ‌پی، تارا…)", "M3 7h18v10H3zM7 12h4M15 10v4", 1, "d"], ["#/prices", "تعیین قیمت", "M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6", 1, "d"],
  ["#/users", "پنل مدیر", "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z", 1, "d"], ["#/settings", "تنظیمات چاپ", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z", 1, "d"],
  ["#/fi/home", "داشبورد مدیر", "M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 4v3h6V4z", 1, "d"], ["#/fi/audit", "هشدارها", "M12 4l9 16H3zM12 10v4M12 17v.5", 1, "d"], ["#/fi", "تحلیل مالی", "M4 20h16M7 16v-4M12 16V8M17 16v-7", 1, "d"], ["#/fi/profit", "سود و نقدینگی", "M4 17l5-5 4 4 7-8M15 8h5v5", 1, "d sub"], ["#/metal", "گردش طلا و انبارگردانی", "M4 18h16M6 18l2-6h8l2 6M9 12l1.5-5h3L15 12", 1, "d"], ["#/log", "تاریخچه‌ی تغییرات", "M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4", 1, "d"],
  ["#/sync", "همگام‌سازی و پشتیبان", "M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3M20 4v4h-4M4 20v-4h4", 0, "d"], ["#/cats", "دسته‌های کالا", "M4 4h7l9 9-7 7-9-9zM8 8h.01", 1, "d"],
  ["#/apps", "دانلود برنامه‌ها", "M12 4v11M7 10l5 5 5-5M5 20h14", 0, "d"],
  ["#/help", "راهنما", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.01", 0, "d"], ["#/more", "بیشتر", "M4 6h16M4 12h16M4 18h16", 0, "m"]];
/* the menu in groups (owner 2026-12-09: «همه بخش‌ها رو مرتب کن»): the 1366 side menu and the 390 «بیشتر» list use the same
   groups in the same order; the 390 bottom bar keeps its four places (items without "d"). Owner-only items stay hidden from sellers. */
const NAVG = [["کار روزانه", ["#/", "#/invoices", "#/parties"]], ["کالا و طلا", ["#/products", "#/cats", "#/prices", "#/market", "#/melt", "#/metal"]],
  ["پول", ["#/till", "#/paysvc", "#/expenses", "#/report"]], ["مدیر", ["#/fi/home", "#/fi/audit", "#/fi", "#/fi/profit", "#/log", "#/users"]], ["تنظیمات و راهنما", ["#/settings", "#/sync", "#/apps", "#/help"]]];
const navItem = href => NAV.find(n => n[0] === href), navSeen = n => n && (!n[3] || isOwner());
const MORE_T = { "#/users": "پنل مدیر: کاربران و دستگاه‌ها", "#/products": "موجودی" };
const PAYX = { ...PAY, fx: "ارز به نرخ", disc: "تخفیف ریالی", pl: "سود و زیان انباشته", pct: "درصد" };
const SYNC = { ok: "همگام", sync: "در حال همگام‌سازی", offline: "بدون اینترنت", error: "خطا", auth: "کلید نامعتبر", local: "فقط این دستگاه" };
const DOT = { ok: "ok", sync: "busy", offline: "warn", error: "bad", auth: "bad", local: "off" };
let animate = true; // a new page slides in and its numbers count up; a repaint for another device's change stays still
// light or dark by hand (kept on this device), else as the phone is; the browser bar follows
function setTheme(t) {
  lsSet("vellor.theme", t || null); if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) { if (!m.dataset.c) m.dataset.c = m.content; m.content = t ? (t === "dark" ? "#0A0F0B" : "#E6EADF") : m.dataset.c; }
}
function shell(title, body, o = {}) {
  const i = DB.info(), h = location.hash || "#/", u = me() || {};
  const on = href => href === "#/" ? h === "#/" || h === "" : (h.startsWith(href) && !(href === "#/fi" && /^#\/fi\/(profit|home|audit|who|sales)/.test(h))) || (href === "#/invoices" && h.startsWith("#/inv/")) || (href === "#/parties" && h.startsWith("#/party/")) || (href === "#/payments" && h.startsWith("#/pay/")) || (href === "#/products" && h.startsWith("#/product/")) || (href === "#/expenses" && h.startsWith("#/expense/")) || (href === "#/fi/home" && /^#\/fi\/(who|sales)/.test(h));
  main().innerHTML = `<nav class="side${o.noNav ? " nonav" : ""}" aria-label="بخش‌ها"><div class="sbrand">${emblem("sm")}<div><b>VELOR GOLD</b><span>${esc(shop().name || "گالری ولور")}</span></div></div>
      <button class="btn pri snew" data-act="newdoc">+ سند جدید</button>
      <div class="snav">${NAVG.concat([["", ["#/more"]]]).map(([g, L]) => { const V = L.map(navItem).filter(navSeen); return (V.length && g ? `<span class="sgrp d">${g}</span>` : "")
        + V.map(([href, t, d, , w]) => `<a href="${href}" class="${w}${on(href) ? " on" : ""}"${on(href) ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24"><path d="${d}"/></svg><span>${t}</span></a>`).join(""); }).join("")}</div>
      <div class="sfoot"><span>${esc(u.name || "")} · ${u.role === "owner" ? "مدیر" : "فروشنده"}</span><button class="lnk" data-act="logout">خروج</button></div></nav>
    <div class="page"><header class="top"><div class="ttl">${o.back ? `<button class="ic back" data-act="back" aria-label="بازگشت"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>` : `<span class="mark m" aria-hidden="true">${emblem("sm")}</span>`}<div><h1>${esc(title)}</h1>${o.sub ? `<p>${o.sub}</p>` : ""}</div></div>
      <div class="tacts">${(k => k ? `<button class="ic hbtn" data-act="help" data-k="${k}" aria-label="راهنمای این صفحه" title="راهنما">؟</button>` : "")(pageHelp(h))}<button class="ic thm" data-act="theme" aria-label="حالت روشن یا تیره"><svg class="moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg><svg class="sun" viewBox="0 0 24 24"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>
      <button class="sync ${DOT[i.status]}" data-act="syncinfo" aria-label="همگام‌سازی: ${SYNC[i.status]}"><i></i><span>${SYNC[i.status]}</span></button></div></header>
    <div class="body${animate ? " enter" : ""}${o.wide ? " wide" : ""}">${body}</div></div>
    ${o.noNav ? "" : `<button class="fab" data-act="newdoc" aria-label="سند جدید"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>`}`;
  hydratePhotos(main());
  if (animate) countUp(main());
  animate = false;
}
// numbers roll up to their value: short, only the few headline ones, nothing when the system asks for less motion
const cnt = (n, kind) => `<span class="cnt" data-n="${+n || 0}" data-k="${kind || "r"}">${kind === "g" ? gr(n) : fa(n)}</span>`;
function countUp(root) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const els = $$(".cnt", root).filter(e => Math.abs(+e.dataset.n) > 0); if (!els.length) return;
  const t0 = performance.now(), dur = 600, ease = t => 1 - Math.pow(1 - t, 3);
  const step = now => { const t = Math.min(1, (now - t0) / dur), k = ease(t);
    for (const e of els) { const v = +e.dataset.n * k; e.textContent = e.dataset.k === "g" ? gr(t < 1 ? Math.round(v * 1000) / 1000 : +e.dataset.n) : fa(t < 1 ? Math.round(v) : +e.dataset.n); }
    if (t < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// ---------- first run: connection, owner, sign-in ----------
function connectView(msg = "") {
  main().innerHTML = `<div class="gate"><div class="brand">${emblem("big")}<span>حسابداری ولور</span></div>
    <form id="rl" class="card" autocomplete="on"><h2>ورود</h2><p class="note">نام کاربری و رمز خودتان را بنویسید؛ اطلاعات مغازه روی این دستگاه می‌آید و همگام می‌ماند.</p>
    <label class="f wide"><span>نام کاربری</span><input name="n" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label><label class="f wide"><span>رمز</span><input name="p" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off"></label>
    <p class="err" id="rle"></p><button class="btn pri wide">ورود</button></form>
    <details class="card adv"><summary>مدیر: اتصال با کلید گیت‌هاب</summary><form id="cn"><p class="note">اطلاعات همه‌ی دستگاه‌های مغازه در یک مخزن خصوصی گیت‌هاب نگه داشته می‌شود. کلید گیت‌هاب را بچسبانید، یا لینکی را که از دستگاه دیگر گرفته‌اید باز کنید.</p>
    <label class="f wide"><span>کلید گیت‌هاب</span><input name="k" type="password" dir="ltr" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
    <p class="err">${esc(msg)}</p><button class="btn pri wide">اتصال</button>
    <button type="button" class="btn ghost wide" data-act="localonly">فعلاً فقط روی همین دستگاه</button></form></details>
    <section class="card"><h2>بالا آوردن از پشتیبان</h2><p class="note">کامپیوتر یا دستگاه تازه است؟ فایل پشتیبان ولور را از فلش یا هارد انتخاب کنید؛ همه‌ی اطلاعات بدون اینترنت برمی‌گردد و بعد با نام و رمز خودتان وارد می‌شوید.</p>
      <label class="btn wide"><input type="file" accept=".json,application/json" id="imp0" hidden>انتخاب فایل پشتیبان</label></section></div>`;
  $("#imp0").onchange = e => e.target.files[0] && restoreFrom(e.target.files[0], () => { lsSet("vellor.local", "1"); go("#/"); render(); });
  if (msg) $(".adv").open = true;
  $("#rl").onsubmit = async e => { e.preventDefault(); const f = e.target, b = $("button", f), er = $("#rle"), n = normName(f.n.value), pass = pw(f.p.value); er.textContent = "";
    if (!n || !pass) { er.textContent = "نام و رمز را بنویسید."; return; }
    b.disabled = true; b.textContent = "در حال ورود…";
    const fail = (t, soft) => { er.className = soft ? "note" : "err"; er.textContent = t; b.disabled = false; b.textContent = "ورود"; };
    let L; try { L = await (await fetch("p/k.json?t=" + Date.now(), { cache: "no-store" })).json(); } catch { return fail("به سایت وصل نشد؛ اینترنت را بررسی کنید."); }
    const en = (L || []).find(x => normName(x.n).toLowerCase() === n.toLowerCase()); if (!en) return fail("این دستگاه هنوز اطلاعات مغازه را ندارد: فایل پشتیبان یا لینک مدیر", 1);
    let k = null; for (const x of [...new Set([pass, f.p.value])]) { try { k = await openKey(en, x); break; } catch {} }
    if (!k) return fail("رمز درست نیست.");
    try { await DB.connect(k); } catch (x) { return fail(x.status === 401 || x.status === 403 ? "کلید مغازه عوض شده؛ از مدیر بخواهید رمزتان را دوباره بگذارد." : "به گیت‌هاب وصل نشد؛ اینترنت را بررسی کنید."); }
    lsSet("vellor.lastUser", en.u); lsSet("vellor.user", en.u); go("#/"); render(); };
  $("#cn").onsubmit = async e => { e.preventDefault(); const b = $("button", e.target); b.disabled = true; b.textContent = "در حال اتصال…";
    try { await DB.connect(e.target.k.value); render(); } catch (x) { connectView(x.status === 401 || x.status === 403 ? "این کلید اجازه‌ی خواندن و نوشتن مخزن vellor-data را ندارد." : x.status === 0 ? "کلید را بنویسید." : "به گیت‌هاب وصل نشد؛ اینترنت را بررسی کنید."); } };
}
/* signing in on a new device with a name and a password (owner 2026-12-06: «کسی که یوزر پس می‌زنه وارد میشه اطلاعات براش بیاد»):
   for each user the owner allows, the GitHub key is locked with that user's own long password (PBKDF2 600,000 rounds, AES-GCM)
   and published as p/k.json; a new device fetches it, unlocks the key with the name and password typed and joins. The daily
   4–8 digit PIN never locks anything public: it is too short for that. */
const b64 = u8 => btoa(String.fromCharCode(...u8)), unb64 = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
const normName = n => String(n || "").trim().replace(/\s+/g, " ").replace(/ي/g, "ی").replace(/ك/g, "ک");
const passOk = x => x.length >= 8 && /\p{L}/u.test(x) && /\d/.test(latin(x));
const pw = x => latin(x).trim(), pinOk = p => p.length > 0; // any length (owner 2026-12-14: «بدون هیچ اخطاری با رمز ورود وارد بشه»)
const PWHELP = "رمز را بنویسید";
async function savePass(u, p) { const v = DB.save("users", await setPin(u, p));
  if (passOk(p) && DB.info().connected) setKeys(keyList().filter(e => e.u !== v.id).concat(await sealKey(v, p))); else dropKey(v.id); return v; }
/* «نام و رمز» box (owner 2026-12-08: the plain prompt was too bare; suggest simple passwords built from what is typed, easy to remember) */
const FING = { "ا": "a", "آ": "a", "ب": "b", "پ": "p", "ت": "t", "ث": "s", "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ذ": "z", "ر": "r", "ز": "z", "ژ": "zh", "س": "s", "ش": "sh", "ص": "s", "ض": "z", "ط": "t", "ظ": "z", "ع": "", "غ": "gh", "ف": "f", "ق": "gh", "ک": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "و": "v", "ه": "h", "ی": "i", "ئ": "i", "ء": "" };
const fing = x => [...normName(x)].map(c => FING[c] ?? c).join("").toLowerCase().replace(/[^a-z]/g, "");
function passIdeas(name, typed) {
  const t = latin(typed || ""), tw = (t.match(/[a-z]+/gi) || []).join("").toLowerCase().slice(0, 10), td = (t.match(/\d+/g) || []).join("").slice(0, 6);
  const words = [...new Set([tw.length >= 3 && tw, fing(name).slice(0, 8), "vellor"].filter(w => w && w.length >= 2))], nums = [...new Set([td.length >= 2 && td, "1405", "123"].filter(Boolean))], out = [];
  for (const w of words) for (const n of nums) { let x = w + n; if (x.length < 8) x = "my" + x; while (x.length < 8) x += n; if (passOk(x) && !out.includes(x) && x !== t) out.push(x); }
  return out.slice(0, 4);
}
/* forgot password (owner 2026-12-08: no SMS/OTP; the app runs only on the shop's own machines): three personal questions set
   per user in «پنل مدیر»; answering all three sets a new password. Answers are kept only as hashes, ignoring case and spaces. */
const RQ = ["شهر محل تولد شما؟", "نام بهترین دوست دوران مدرسه؟", "غذای مورد علاقه‌ی شما؟", "نام اولین معلم شما؟", "مدل اولین ماشین یا موتور شما؟", "نام کوچه‌ی خانه‌ی دوران کودکی؟", "رنگ مورد علاقه‌ی شما؟", "تیم فوتبال مورد علاقه‌ی شما؟", "نام مادربزرگ شما؟", "اسم اولین حیوان خانگی شما؟"];
const normAns = x => normName(latin(x)).toLowerCase().replace(/\s+/g, "");
async function setAnswers(u, qs, ans) { const rsalt = DB.newId() + DB.newId(); return { ...u, rq: qs, rsalt, ra: await Promise.all(ans.map(a => hashPin(normAns(a), rsalt))) }; }
async function answersOk(u, ans) { if (!u.rq || !u.ra) return false; const h = await Promise.all(ans.map(a => hashPin(normAns(a), u.rsalt))); return h.every((x, i) => x === u.ra[i]); }
/* the device's password keeper: Chrome/Edge (Windows, Android) offer to save via PasswordCredential; Safari on iPhone/Mac
   offers it from the form itself (username + password fields, submitted, then the form goes away). */
async function rememberPass(name, p) { try { if (window.PasswordCredential && navigator.credentials) await navigator.credentials.store(new PasswordCredential({ id: name, password: p, name })); } catch {} }
const qSel = (i, cur) => `<select name="q${i}">${RQ.map((q, j) => `<option value="${j}"${j === cur ? " selected" : ""}>${esc(q)}</option>`).join("")}</select>`;
function userDlg(u) {
  const d = document.createElement("dialog"); d.className = "sheet-dlg udlg"; const hasKey = keyList().some(e => e.u === u.id);
  d.innerHTML = `<form class="stack" novalidate><div class="udh"><span class="uav">${esc([...u.name.trim()][0] || "؟")}</span><div><h2>نام و رمز</h2><small class="sub">${u.role === "owner" ? "مدیر" : "فروشنده"}${hasKey ? " · ✓ از هر دستگاهی" : ""}</small></div></div>
    <label class="f wide"><span>نام کاربری</span><input name="n" value="${esc(u.name)}" autocomplete="${u.id === me().id ? "username" : "off"}" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
    <label class="f wide"><span>رمز تازه <small class="sub">(برای نگه داشتن رمز فعلی خالی بماند)</small></span><span class="pwrow"><input name="p" type="password" dir="ltr" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"><button type="button" class="eye" data-eye>نمایش</button></span></label>
    <div class="pwbar" data-l="0"><i></i><i></i><i></i></div><p class="pwmsg"></p>
    <div class="ideas"><small class="sub">پیشنهاد ساده و به‌یادماندنی؛ بزنید تا بنشیند</small><div class="chips-row"></div></div>
    <label class="f wide p2"><span>تکرار رمز</span><input name="p2" type="password" dir="ltr" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
    <details class="rqbox"${u.rq ? "" : " open"}><summary>سؤال‌های فراموشی رمز <small class="sub">${u.rq ? "✓ تنظیم شده" : "تنظیم نشده"}</small></summary>
      <p class="note">اگر رمز یادش رفت، با جواب این سه سؤال در صفحه‌ی ورود رمز تازه می‌گذارد. جواب‌ها کوتاه و همیشگی باشد؛ بزرگی و کوچکی حروف و فاصله مهم نیست.${u.rq ? " برای نگه داشتن جواب‌های فعلی خالی بماند." : ""}</p>
      ${[0, 1, 2].map(i => `<div class="rqrow">${qSel(i, u.rq ? u.rq[i] : i * 2)}<input name="a${i}" placeholder="جواب" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></div>`).join("")}</details>
    <p class="err"></p><div class="actions"><button type="button" class="btn ghost" data-x>انصراف</button><button class="btn pri">ذخیره</button></div></form>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  const f = $("form", d), msg = $(".pwmsg", d), bar = $(".pwbar", d), chips = $(".ideas .chips-row", d);
  const upd = () => { const p = pw(f.p.value);
    bar.style.display = "none"; f.p2.closest("label").hidden = !p;
    msg.textContent = "";
    chips.innerHTML = passIdeas(f.n.value, f.p.value).map(x => `<button type="button" class="chip" data-idea="${esc(x)}" dir="ltr">${esc(x)}</button>`).join(""); };
  f.oninput = upd; upd();
  d.onclick = e => { const b = e.target.closest("button"); if (e.target === d || (b && b.dataset.x !== undefined)) return d.close();
    if (b && b.dataset.idea) { f.p.value = f.p2.value = b.dataset.idea; f.p.type = f.p2.type = "text"; $("[data-eye]", d).textContent = "پنهان"; upd(); }
    else if (b && b.dataset.eye !== undefined) { const t = f.p.type === "password" ? "text" : "password"; f.p.type = f.p2.type = t; b.textContent = t === "text" ? "پنهان" : "نمایش"; } };
  f.onsubmit = async e => { e.preventDefault(); const err = $(".err", d), n = normName(f.n.value), p = pw(f.p.value), ren = n !== normName(u.name);
    if (!n) return err.textContent = "نام کاربری را بنویسید.";
    if (DB.all("users").some(x => x.id !== u.id && normName(x.name).toLowerCase() === n.toLowerCase())) return err.textContent = "این نام را کاربر دیگری دارد.";
    if (p && !pinOk(p)) return err.textContent = "رمز کامل نیست: " + PWHELP + ".";
    if (p && pw(f.p2.value) !== p) return err.textContent = "تکرار رمز با خود رمز یکی نیست.";
    const ans = [0, 1, 2].map(i => f["a" + i].value.trim()), qs = [0, 1, 2].map(i => +f["q" + i].value), anyA = ans.some(Boolean);
    if (anyA && !ans.every(Boolean)) return err.textContent = "جواب هر سه سؤال را بنویسید.";
    if (anyA && new Set(qs).size < 3) return err.textContent = "سه سؤال باید با هم فرق داشته باشند.";
    if (!p && !ren && !anyA) return d.close();
    if (!p && ren && hasKey) return err.textContent = "برای عوض کردن نام، رمز را هم بنویسید (رمز قبلی هم می‌شود)؛ ورود از هر دستگاه با نام و رمز با هم قفل شده.";
    let v = { ...u, name: n }; if (anyA) v = await setAnswers(v, qs, ans); if (p) await savePass(v, p); else DB.save("users", v);
    if (p && u.id === me().id) rememberPass(n, p);
    d.close(); toast(p ? "ذخیره شد" : anyA ? "سؤال‌های فراموشی رمز ذخیره شد" : "نام عوض شد"); usersView(); };
}
async function keyFrom(pass, name, salt, it) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(normName(name) + "\n" + pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations: it }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function sealKey(u, pass) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16))), iv = crypto.getRandomValues(new Uint8Array(12)), it = 600000, k = await keyFrom(pass, u.name, salt, it);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(DB.key())));
  return { u: u.id, n: normName(u.name), s: salt, iv: b64(iv), ct: b64(ct), it };
}
async function openKey(e, pass) { const k = await keyFrom(pass, e.n, e.s, e.it); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv) }, k, unb64(e.ct))); }
const keyList = () => (DB.get("settings", "keys") || {}).list || [];
const setKeys = L => DB.save("settings", { id: "keys", list: L });
const dropKey = id => { if (keyList().some(e => e.u === id)) setKeys(keyList().filter(e => e.u !== id)); };
async function hashPin(pin, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 120000 }, k, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function setPin(u, pin) { const salt = DB.newId() + DB.newId(); return { ...u, salt, pin: await hashPin(pin, salt) }; }
function ownerSetup() {
  main().innerHTML = `<div class="gate"><div class="brand">${emblem("big")}<span>حسابداری ولور</span></div>
    <form id="ow" class="card"><h2>مدیر مغازه</h2><p class="note">اولین کاربر، مدیر است: همه‌ی بخش‌ها را می‌بیند و فروشنده‌ها را اضافه می‌کند.</p>
    ${field("نام", "n", "", { wide: 1, req: 1 })}${field("رمز", "p", "", { wide: 1, type: "password", ph: "رمز" })}<p class="err"></p><button class="btn pri wide">شروع</button></form></div>`;
  $("#ow").onsubmit = async e => { e.preventDefault(); const f = e.target, n = f.n.value.trim(), p = pw(f.p.value);
    if (!n || !pinOk(p)) { $(".err", f).textContent = "نام و رمز بنویسید: " + PWHELP + "."; return; }
    const u = await savePass({ name: n, role: "owner" }, p); lsSet("vellor.user", u.id);
    if (!DB.get("settings", "shop")) DB.save("settings", { id: "shop", name: "گالری ولور", tax: 0, wage: 0, profit: 0, terms: "" });
    go("#/"); };
}
// the sign-in page is repainted only when the list of users changes and nothing is typed (owner 2026-12-07: «صفحه ورودش همش رفرش میشه»)
const usersSig = () => DB.all("users").filter(u => !u.off).map(u => u.id + ":" + u.name).sort().join("|");
/* sign-in (owner 2026-12-07: «کیبورد این مدلی نداشته باشد؛ مثل لئون شیک و تمیز، همه چیز سر جای خودش؛ اسم کاربرها را
   ننویس»): a name and a password typed in, nothing listed or filled in. The fields are marked username / current-password,
   so the phone's password keeper saves the pair and offers to update it when a password changes. A wrong password first
   fetches the latest users from the other devices and tries again: a password changed elsewhere a moment ago still works. */
function loginView() {
  main().innerHTML = `<div class="gate login"><div class="brand">${emblem("big")}<b>VELLOR</b><span>حسابداری گالری ولور</span></div>
    <form id="lg" class="card" data-us="${esc(usersSig())}" autocomplete="on"><h2>ورود به حساب</h2>
      <label class="f wide lgf"><span>نام کاربری</span><input name="u" autocomplete="username" autocapitalize="off" spellcheck="false" enterkeyhint="next"></label>
      <label class="f wide lgf"><span>رمز</span><span class="pw"><input name="p" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" enterkeyhint="go"><button type="button" class="eye" aria-label="نمایش رمز"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>
      <p class="err" aria-live="polite"></p><button class="btn pri wide">ورود</button></form>
    <p class="gfoot"><button type="button" class="linkbtn" id="forgot">رمز را فراموش کرده‌اید؟</button></p></div>`;
  $("#forgot").onclick = () => forgotView(f.u.value);
  const f = $("#lg"), err = $(".err", f), btn = $(".btn.pri", f);
  $(".eye", f).onclick = () => { const on = f.p.type === "password"; f.p.type = on ? "text" : "password"; $(".eye", f).classList.toggle("on", on); f.p.focus(); };
  const who = () => { const n = normName(f.u.value).toLowerCase(); return DB.all("users").find(u => !u.off && (normName(u.name).toLowerCase() === n || u.id === f.u.value)); };
  const check = async () => { const u = who(), p = pw(f.p.value); return u && p.length > 0 && (await hashPin(p, u.salt)) === u.pin ? u : null; };
  const enter = u => { rememberPass(f.u.value.trim(), f.p.value); lsSet("vellor.lastUser", u.id); lsSet("vellor.user", u.id); go("#/"); };
  for (const x of [f.u, f.p]) x.oninput = () => { err.textContent = ""; f.classList.remove("bad"); };
  f.onsubmit = async e => { e.preventDefault(); err.textContent = "";
    if (!f.u.value.trim() || !f.p.value) { err.textContent = "نام کاربری و رمز را بنویسید."; return; }
    btn.disabled = true; btn.textContent = "در حال ورود…";
    let u = await check();
    if (!u && DB.info().connected) { try { await DB.sync(); } catch {} u = await check(); }
    // still not: this copy may be stale (a Mac Dock app keeps its own copy; its key may be old or it never joined): the password
    // also unlocks the shop's key in p/k.json when it is a long one, then this copy reconnects and takes the new password
    if (!u) { const n = normName(f.u.value).toLowerCase(), raw = f.p.value;
      try { const L = await (await fetch("p/k.json?t=" + Date.now(), { cache: "no-store" })).json(), en = (L || []).find(x => normName(x.n).toLowerCase() === n);
        let k = null; if (en) for (const x of [...new Set([pw(raw), raw])]) { try { k = await openKey(en, x); break; } catch {} }
        if (k) { await DB.connect(k); try { await DB.sync(); } catch {} u = DB.get("users", en.u) || await check(); } } catch {} }
    if (u) return enter(u);
    btn.disabled = false; btn.textContent = "ورود"; err.textContent = DB.info().status === "auth" ? "این دستگاه از اطلاعات مغازه جدا شده (کلید قدیمی). از «همگام‌سازی» یا لینک مدیر دوباره وصلش کنید."
      : "نام کاربری یا رمز درست نیست. اگر دستگاه رمز قبلی را خودش پر کرده، پاکش کنید و رمز تازه را بنویسید.";
    f.classList.remove("bad"); void f.offsetWidth; f.classList.add("bad"); f.p.select(); };
}

function forgotView(name0 = "") {
  main().innerHTML = `<div class="gate login"><div class="brand">${emblem("big")}<b>VELLOR</b><span>حسابداری گالری ولور</span></div>
    <form id="fg" class="card" autocomplete="on"><h2>فراموشی رمز</h2><p class="note">نام کاربری خودتان را بنویسید؛ بعد جواب سه سؤالی که مدیر برایتان گذاشته را می‌دهید و رمز تازه می‌گذارید.</p>
      <label class="f wide lgf"><span>نام کاربری</span><input name="u" value="${esc(name0)}" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
      <div id="fgq"></div><p class="err" aria-live="polite"></p><button class="btn pri wide">ادامه</button></form>
    <p class="gfoot"><button type="button" class="linkbtn" id="fgback">بازگشت به ورود</button></p></div>`;
  const f = $("#fg"), err = $(".err", f), btn = $(".btn.pri", f), box = $("#fgq"); let u = null;
  $("#fgback").onclick = () => loginView();
  const find = () => { const n = normName(f.u.value).toLowerCase(); return DB.all("users").find(x => !x.off && normName(x.name).toLowerCase() === n); };
  const ask = () => { f.u.readOnly = true; btn.textContent = "ذخیره‌ی رمز تازه و ورود";
    box.innerHTML = `${u.rq.map((q, i) => `<label class="f wide"><span>${esc(RQ[q] || "سؤال " + (i + 1))}</span><input name="a${i}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></label>`).join("")}
      <label class="f wide"><span>رمز تازه</span><span class="pwrow"><input name="p" type="password" dir="ltr" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"><button type="button" class="eye" data-eye>نمایش</button></span></label>
      <p class="pwmsg"></p><div class="ideas"><small class="sub">پیشنهاد ساده و به‌یادماندنی؛ بزنید تا بنشیند</small><div class="chips-row"></div></div>
      <label class="f wide"><span>تکرار رمز</span><input name="p2" type="password" dir="ltr" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label>`;
    const upd = () => { const p = pw(f.p.value);
      $(".ideas .chips-row", f).innerHTML = passIdeas(u.name, f.p.value).map(x => `<button type="button" class="chip" data-idea="${esc(x)}" dir="ltr">${esc(x)}</button>`).join(""); };
    f.p.oninput = upd; upd(); $("[name=a0]", f).focus();
    box.onclick = e => { const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.idea) { f.p.value = f.p2.value = b.dataset.idea; f.p.type = f.p2.type = "text"; upd(); }
      else if (b.dataset.eye !== undefined) { const t = f.p.type === "password" ? "text" : "password"; f.p.type = f.p2.type = t; b.textContent = t === "text" ? "پنهان" : "نمایش"; } }; };
  f.onsubmit = async e => { e.preventDefault(); err.textContent = "";
    if (!u) { if (!f.u.value.trim()) return err.textContent = "نام کاربری را بنویسید.";
      btn.disabled = true; u = find(); if (!u && DB.info().connected) { try { await DB.sync(); } catch {} u = find(); } btn.disabled = false;
      if (!u) return err.textContent = "این نام کاربری پیدا نشد.";
      if (!u.rq) { u = null; return err.textContent = "برای این کاربر سؤال فراموشی تنظیم نشده؛ از مدیر بخواهید در «پنل مدیر» رمز تازه بگذارد."; }
      return ask(); }
    const ans = u.rq.map((_, i) => f["a" + i].value), p = pw(f.p.value);
    if (ans.some(a => !a.trim())) return err.textContent = "جواب هر سه سؤال را بنویسید.";
    if (!pinOk(p)) return err.textContent = "رمز تازه: " + PWHELP + ".";
    if (pw(f.p2.value) !== p) return err.textContent = "تکرار رمز با خود رمز یکی نیست.";
    btn.disabled = true; btn.textContent = "در حال بررسی…";
    if (!(await answersOk(DB.get("users", u.id) || u, ans))) { btn.disabled = false; btn.textContent = "ذخیره‌ی رمز تازه و ورود"; return err.textContent = "دست‌کم یکی از جواب‌ها درست نیست."; }
    const v = await savePass(DB.get("users", u.id) || u, p); if (DB.info().connected) { try { await DB.sync(); } catch {} }
    await rememberPass(v.name, p); lsSet("vellor.lastUser", v.id); lsSet("vellor.user", v.id); toast("رمز تازه ذخیره شد"); go("#/"); };
}

// ---------- categories (owner, 2026-11-29: the shop makes its own; the defaults are the usual jewellery kinds) ----------
const CATS_DEFAULT = [["ring", "انگشتر"], ["necklace", "گردنبند"], ["bracelet", "دستبند"], ["earring", "گوشواره"], ["halfset", "نیم‌ست"], ["set", "سرویس"], ["medal", "مدال"], ["chain", "زنجیر"], ["anklet", "پابند"], ["bangle", "النگو"], ["pendant", "پلاک و آویز"]].map(([k, name]) => ({ k, name }));
/* lists with categories the owner makes himself (owner v63 #11a): product categories and expense categories. Each is a
   settings doc {list:[{k,name,off}]}; a removed one is only marked off, so old records still show its name */
const CSETS = { cats: { t: "دسته‌های کالا", def: () => CATS_DEFAULT, note: "حذف یک دسته کالاهایش را پاک نمی‌کند." },
  xcats: { t: "دسته‌های هزینه", def: () => Object.entries(XCAT).map(([k, name]) => ({ k, name })), note: "حذف یک دسته هزینه‌های ثبت‌شده‌اش را پاک نمی‌کند؛ با همان نام در فهرست می‌مانند." } };
const catAll = (set = "cats") => (DB.get("settings", set) || {}).list || CSETS[set].def();
const cats = (set = "cats") => catAll(set).filter(c => !c.off);
const catName = (k, set = "cats") => (catAll(set).find(c => c.k === k) || { name: k || "—" }).name;
const xcatName = k => catName(k, "xcats");
const KIND = { retail: "مشتری تک", colleague: "همکار", supplier: "تأمین‌کننده" };
const kindOf = p => p ? (p.kind === "customer" || !p.kind ? "retail" : p.kind === "both" ? "colleague" : p.kind) : "retail";
const balParts = b => [bal(b.r, "r"), Math.abs(b.g) >= 0.0005 ? bal(b.g, "g") : "", ...Object.entries(b.fx || {}).filter(([, v]) => Math.abs(v) > 1e-9).map(([k, v]) => `<span class="bal ${v > 0 ? "dr" : "cr"}">${fxFmt(k, Math.abs(v))} ${fxName(k)} ${v > 0 ? "بدهکار" : "بستانکار"}</span>`)].filter(Boolean).join("");
const effect = (r, g, fxd) => [r ? `${fa(Math.abs(r))} ریال ${r > 0 ? "بدهکار" : "بستانکار"}` : "", Math.abs(g) >= 0.0005 ? `${gr(Math.abs(g))} گرم ${g > 0 ? "بدهکار" : "بستانکار"}` : "",
  ...Object.entries(fxd || {}).filter(([, v]) => v).map(([k, v]) => `${fxFmt(k, Math.abs(v))} ${fxName(k)} ${v > 0 ? "بدهکار" : "بستانکار"}`)].filter(Boolean).join(" · ") || "تسویه";

// ---------- home ----------
/* home as a «glass ledger» dashboard (v59, owner 2026-12-13: Vellor in Grand Leon's glass look): the gold price with its last
   recorded prices, today's numbers as tiles with a 7-day line, stock as a half-ring, open accounts as a ring, 12 days of sales
   as slim bars with today bright. A seller sees the price, their own day, stock and the latest invoices. */
function homeView() {
  const d = day(), price = todayPrice(), S0 = st(), R = report(S0, d, d), mine = me(), own = isOwner(), PR = DB.all("products"), SK = stock(PR, DB.all("invoices"));
  const low = PR.filter(p => SK[p.id] && SK[p.id].low);
  const recent = DB.all("invoices").sort((a, b) => b.u - a.u).slice(0, 6);
  const P = R.people[mine.name] || { n: 0, saleR: 0, saleG: 0 };
  const days = Array.from({ length: 12 }, (_, k) => d - 11 + k), RD = days.map(x => x === d ? R : report(S0, x, x));
  const pick = f => RD.slice(-7).map(f), dom = x => faDigits(String(J.d2j(x)[2]));
  const pHist = DB.all("prices").sort((a, b) => a.day - b.day || a.u - b.u).slice(-14).map(x => +x.gram);
  const pieces = PR.reduce((a, p) => a + Math.max(0, (SK[p.id] || {}).qty || 0), 0), okPct = PR.length ? Math.round((PR.length - low.length) / PR.length * 100) : 0;
  let owed = 0, owe = 0, nDr = 0, nCr = 0;
  if (own) { const inv = DB.all("invoices"), pay = DB.all("payments"); for (const p of DB.all("parties")) { const b = balance(p.id, inv, pay, p);
    if (b.r > 0 || b.g > 0.0005) nDr++; if (b.r < 0 || b.g < -0.0005) nCr++; if (b.r > 0) owed += b.r; else owe -= b.r; } }
  const tile = (t, v, sub, sp, cls = "") => `<div class="gt${cls}"><small>${t}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ""}${sp || ""}</div>`;
  shell(shop().name || "گالری ولور", `
    <section class="card price ghero"><div><small>قیمت هر گرم طلای ۱۸ عیار امروز</small><b>${price ? moneyC(price) : "تعیین نشده"}</b></div>
      ${isOwner() ? `<a class="btn sm" href="#/prices">تعیین قیمت</a>` : `<a class="btn sm" href="#/market">بازار</a>`}${GL.line(pHist, 320, 44)}</section>
    <div class="quick home-q"><a class="btn pri" href="#/inv/new">+ فاکتور</a><a class="btn" href="#/party/new/edit">+ طرف‌حساب</a>${own ? `<a class="btn" href="#/expense/new">هزینه</a>` : ""}</div>
    ${low.length ? `<section class="card warnc"><h2>موجودی کم: سفارش بدهید</h2><div class="list">${low.map(p => `<a class="row" href="#/product/${p.id}"><span class="t">${esc(faDigits(p.code))} · ${esc(p.name)}</span><span class="v"><span class="dr">${fa(SK[p.id].qty)} عدد</span><small>حد سفارش ${fa(p.minQty)}</small></span></a>`).join("")}</div></section>` : ""}
    ${own ? `<section class="card gtoday"><h2>امروز</h2><div class="kpis gtiles">
      ${tile("فروش", moneyC(R.saleR), `<em class="pill">${fa(R.n)} فاکتور</em>${R.saleG ? " " + gr(R.saleG) + " گرم" : ""}`, GL.line(pick(x => x.saleR)))}
      ${tile("سود", moneyC(R.profitR), `${cnt(R.profitG, "g")} گرم`, GL.line(pick(x => x.profitR)))}
      ${tile("خرید از مشتری", `${cnt(R.buyG, "g")} <small>گرم</small>`, money(R.buyR), GL.line(pick(x => x.buyG)))}
      ${tile("هزینه‌ها", moneyC(R.expR), `${gr(R.expG)} گرم`, GL.line(pick(x => x.expR)))}</div></section>`
    : `<section class="card gtoday"><h2>امروزِ ${esc(mine.name)}</h2><div class="kpis gtiles">${tile("فروش من", money(P.saleR), `<em class="pill">${fa(P.n)} فاکتور</em>${P.saleG ? " " + gr(P.saleG) + " گرم" : ""}`)}</div></section>`}
    <div class="gpair">
      <a class="card gcard" href="#/products"><h2>موجودی</h2>${GL.half(okPct, `<b>${cnt(pieces)}</b><small>عدد در موجودی</small>`, "موجودی سالم " + okPct + "٪")}
        <div class="glegend"><span><i class="k1"></i>کالا ${fa(PR.length)}</span><span><i class="k2"></i>کم ${fa(low.length)}</span></div></a>
      ${own ? `<a class="card gcard" href="#/parties"><h2>حساب‌ها</h2>${GL.ring([{ v: owed, cls: "v1" }, { v: owe, cls: "v2" }], `<b>${cnt(nDr + nCr)}</b><small>حساب باز</small>`, "طلب و بدهی")}
        <div class="glegend"><span><i class="k1"></i>طلب ما ${moneyC(owed)}</span><span><i class="k2"></i>بدهی ما ${moneyC(owe)}</span></div></a>` : ""}
    </div>
    ${own ? `<section class="card gchart"><div class="ghd"><h2>فروش ۱۲ روز</h2><em class="pill">امروز ${moneyC(R.saleR)}</em></div>${GL.bars(RD.map(x => x.saleR), days.map(dom), 11, "فروش روزانه")}</section>` : ""}
    <section class="card"><h2>آخرین فاکتورها</h2>${recent.length ? `<div class="list">${recent.map(invRow).join("")}</div>` : `<p class="empty">هنوز فاکتوری ثبت نشده.</p>`}</section>`, { sub: dstr(d) });
}
const invRow = raw => { const i = invCalc(raw), parts = [i.items.some(l => l.dir !== "in" && !l.ret) && "فروش", i.items.some(l => l.dir === "in" && !l.ret) && "دریافت کالا", i.items.some(l => l.ret) && "مرجوعی", i.buys.length && "خرید از مشتری", i.melt.length && (i.meltBuyR && i.meltSellR ? "خرید و فروش آبشده" : i.meltBuyR ? "خرید آبشده" : i.meltSellR ? "فروش آبشده" : "آبشده"), i.misc.length && "متفرقه", i.fx.length && "ارز", (i.pays.length && !i.items.length && !i.buys.length) && "پول"].filter(Boolean);
  return `<a class="row" href="#/inv/${i.id}"><span class="t">${esc(partyName(i.partyId))}<em class="tag">${faDigits(i.no || "")}</em></span>
    <span class="s">${dstr(i.day)} · ${parts.join("، ") || "—"}${isOwner() && i.seller ? " · " + esc(i.seller) : ""}</span><span class="v"><small>${effect(i.r, i.g, i.fxd)}</small></span></a>`; };

// ---------- invoices ----------
const ISORT = { new: "تازه‌ترین", old: "قدیمی‌ترین", no: "شماره (بزرگ به کوچک)", no1: "شماره (کوچک به بزرگ)", big: "بیشترین مبلغ", party: "نام طرف‌حساب" };
/* invoices apart by kind (owner 2026-12-07): selling to / buying from a single customer, and wholesale selling / buying
   (a colleague or supplier, or rows in grams). An invoice with both a sale and a buy shows under both. */
const IKIND = { all: "همه", rs: "فروش به مشتری", rb: "خرید از مشتری", ws: "فروش عمده", wb: "خرید عمده" };
function invKinds(raw) { const i = invCalc(raw), w = kindOf(DB.get("parties", i.partyId)) !== "retail" || i.items.some(l => l.mode === "g") ? "w" : "r";
  const sell = i.items.some(l => l.dir !== "in" && !l.ret) || !!(i.meltSellR || i.meltSellG), buy = i.buys.length > 0 || i.items.some(l => l.dir === "in" && !l.ret) || !!(i.meltBuyR || i.meltBuyG);
  return [sell && w + "s", buy && w + "b"].filter(Boolean); }
function invoicesView() {
  const ik = S.ik || "all", KS = {}; DB.all("invoices").forEach(i => { KS[i.id] = invKinds(i); });
  const cnt = k => DB.all("invoices").filter(i => KS[i.id].includes(k)).length;
  const q = (S.iq || "").trim(), o = S.is || "new", amt = i => { const c = invCalc(i); return Math.abs(c.saleR) + Math.abs(c.buys.reduce((a, l) => a + l.amount, 0)) + Math.abs(c.paidIn) + Math.abs(c.paidOut); };
  const L = DB.all("invoices").filter(i => ik === "all" || KS[i.id].includes(ik)).filter(i => !q || (partyName(i.partyId) + " " + (i.no || "") + " " + (i.seller || "")).includes(latin(q)) || partyName(i.partyId).includes(q))
    .map(i => ({ i, a: o === "big" ? amt(i) : 0 })).sort((x, y) => { const a = x.i, b = y.i;
      return o === "old" ? a.day - b.day || a.u - b.u : o === "no" ? (+b.no || 0) - (+a.no || 0) : o === "no1" ? (+a.no || 0) - (+b.no || 0) : o === "big" ? y.a - x.a : o === "party" ? partyName(a.partyId).localeCompare(partyName(b.partyId), "fa") || b.day - a.day : b.day - a.day || b.u - a.u; }).map(x => x.i);
  shell("فاکتورها", `<div class="filters one"><input id="iq" type="search" placeholder="جستجو: نام، شماره" value="${esc(S.iq || "")}"><a class="btn pri" href="#/inv/new">+ فاکتور</a></div>
    <div class="seg ikind">${Object.entries(IKIND).map(([x, t]) => `<button data-act="ikind" data-k="${x}" class="${ik === x ? "on" : ""}">${t}${x === "all" ? "" : ` <small>${fa(cnt(x))}</small>`}</button>`).join("")}</div>
    <label class="f sortf"><span>ترتیب</span><select id="is">${Object.entries(ISORT).map(([x, l]) => `<option value="${x}"${o === x ? " selected" : ""}>${l}</option>`).join("")}</select></label>
    ${L.length ? `<div class="list">${L.slice(0, 300).map(invRow).join("")}</div>` : `<p class="empty">فاکتوری پیدا نشد.</p>`}`);
  const iq = $("#iq"); iq.oninput = () => { S.iq = iq.value; const p = iq.selectionStart; invoicesView(); const n = $("#iq"); n.focus(); n.setSelectionRange(p, p); };
  $("#is").onchange = e => { S.is = e.target.value; invoicesView(); };
}
const S = {}; // screen state that survives re-renders (filters, the invoice being typed)

/* one invoice for everything with a party (owner, 2026-11-29): goods sold, goods received from a supplier (into stock),
   old gold bought from a customer, melt, miscellaneous gold, currencies and coins, and money, each row in or out. Each
   goods row is in rials (a single customer) or in grams with wage (a colleague: wholesale). */
/* the invoice laid out like the Leon ledger's (owner 2026-12-07: «کل بخش فاکتورهای ولور رو دقیقاً مثل لئون بکن»): «خرده‌فروشی»
   or «عمده (گرمی)» at the top, a wholesale document «پرداختی» or «دریافتی», the document's details folded to one line, the gold
   price by the gram and by the mithqal, the goods, then each other part brought in from the bar at the top and closed again. */
const SEC = {
  sale: { t: "اقلام فاکتور", add: "+ کالا" }, recv: { t: "اقلام دریافتی (به موجودی)", add: "+ کالای دریافتی" },
  buys: { t: "خرید از مشتری (متفرقه)", add: "+ خرید از مشتری" }, melt: { t: "آبشده و متفرقه", add: "+ آبشده / متفرقه" },
  trade: { t: "خرید و فروش طلا", add: "+ خرید و فروش طلا" }, fx: { t: "ارز و سکه", add: "+ ارز و سکه" },
  misc: { t: "متفرقه", add: "+ متفرقه" }, pays: { t: "تسویه و مانده", add: "+ پرداخت، تخفیف و مانده" } };
const MODE = { r: "ریالی (تکی)", g: "گرمی با اجرت (عمده)" }, DIR = { in: "دریافت از او", out: "پرداخت به او" };
const MMODE = { r: "خرید و فروش ریالی", g: "به حساب گرمی" }, MDIR = { in: "خرید آبشده (از او)", out: "فروش آبشده (به او)" }, MUNIT = { g: "هر گرم ۱۸ عیار", m: "هر مثقال" };
const GXT = { ab: "آبشده", mt: "متفرقه", sh: "آبشده شرطی" }, GDIR = [["out", "پرداختی (ما می‌دهیم)"], ["in", "دریافتی (ما می‌گیریم)"]];
const TDIR = { out: "فروش طلا به طرف", in: "خرید طلا از طرف" }, TBASIS = { w: "به وزن", a: "به مبلغ" };
const TU = { "": "طلا", emami: "سکه طرح جدید", bahar: "سکه طرح قدیم", half: "نیم سکه", quarter: "ربع سکه", grami: "سکه گرمی", silver: "شمش نقره" };
const DELIV = { "": "—", done: "تحویل شد", wait: "تحویل نشده", part: "بخشی تحویل شد" };
const defMode = () => ["colleague", "supplier"].includes(kindOf(DB.get("parties", S.inv && S.inv.partyId))) ? "g" : "r";
function blankRow(sec) {
  const sh = shop(), m = (S.inv && S.inv.kind) || defMode();
  return { sale: { dir: "out", mode: m, qty: 1, karat: 18, wage: sh.wage || "", profit: m === "r" ? sh.profit || "" : "" }, recv: { dir: "in", mode: m, karat: 18, wage: "", grp: DB.newId(), models: [{ size: "", qty: 1, weight: "" }] },
    buys: { mode: m, karat: 18 }, melt: { dir: "in", mode: "g", type: "ab", purity: "" }, trade: { dir: "out", u: "", basis: "w" }, misc: { dir: "in", karat: 18 }, fx: { dir: "in", cur: "usd" }, pays: { dir: "in", method: "cash" } }[sec];
}
/* goods received: one row is one piece of work with any number of models (owner 2026-12-06: «موقع فاکتور زدن هم باید بتونیم
   مدل‌های مختلف رو ثبت کنیم»): each model has its size, count and total weight; saved as one item per model, tied by grp */
const recvLines = l => (l.models || [{ size: l.size, qty: l.qty, weight: l.weight, variantId: l.variantId }]).filter(m => +m.weight > 0)
  .map(m => { const x = { ...l, size: m.size || "", qty: Math.max(1, r0(m.qty) || 1), weight: +m.weight, variantId: m.variantId }; delete x.models; return x; });
function groupRecv(items) {
  const rows = [];
  for (const it of items) { const r = it.grp && rows.find(x => x.grp === it.grp), m = { size: it.size || "", qty: it.qty || 1, weight: it.weight, variantId: it.variantId };
    if (r) r.models.push(m); else { const x = { ...it, models: [m] }; delete x.size; delete x.qty; delete x.weight; delete x.variantId; rows.push(x); } }
  return rows;
}
function invState(old, params) {
  if (old) { const I = structuredClone(normalize(old)); I.sale = (I.items || []).filter(l => !l.grp && (l.dir !== "in" || l.ret)); I.recv = groupRecv((I.items || []).filter(l => l.dir === "in" && !(l.ret && !l.grp))); delete I.items;
    for (const k of ["buys", "melt", "trade", "misc", "fx", "pays"]) I[k] = I[k] || [];
    I.kind = I.kind || ([...I.sale, ...I.recv].some(l => l.mode === "g") || (!I.sale.length && !I.recv.length && I.melt.some(l => l.mode !== "r")) ? "g" : "r");
    I.doc = I.doc || (I.recv.length && !I.sale.length ? "rc" : "pd"); return I; }
  const u = me(), pid = params.get("party") || "", k = ["colleague", "supplier"].includes(kindOf(DB.get("parties", pid))) ? "g" : "r";
  // «+ خرید آبشده» / «+ فروش آبشده»: the melt that changes hands (grams) and its sale or purchase for rials, as in Leon
  const md = params.get("melt"), mo = md === "in" || md === "out";
  return { partyId: pid, kind: k, doc: "pd", day: day(), price: todayPrice(), tax: +shop().tax || 0, seller: u.name, discount: 0, note: "", sale: [], recv: [], buys: [],
    melt: mo ? [{ dir: md, mode: "g", type: "ab", purity: "" }] : [], trade: mo ? [{ dir: md, u: "", basis: "w", auto: 1 }] : [], misc: [], fx: [], pays: [] };
}
const fld = (sec, i, name, label, val, o = {}) => {
  const a = `name="${name}" data-s="${sec}" data-i="${i}"`;
  if (o.opts) return `<label class="f${o.wide ? " wide" : ""}"><span>${label}</span><select ${a}>${Object.entries(o.opts).map(([k, v]) => `<option value="${esc(k)}"${String(k) === String(val ?? "") ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
  const shown = val === "" || val == null ? "" : o.money ? fa(val) : faDigits(val);
  return `<label class="f${o.wide ? " wide" : ""}"><span>${label}</span><input ${a} value="${esc(shown)}"${o.money ? ' class="num money" inputmode="numeric"' : o.num ? ' class="num" inputmode="decimal"' : o.tel ? ' class="num" inputmode="numeric"' : ""}${o.ph ? ` placeholder="${esc(o.ph)}"` : ""}></label>`;
};
const NUMF = new Set(["qty", "weight", "karat", "wage", "profit", "costWage", "price", "purity", "n", "amount", "amt", "wageRial", "costRial", "rate", "pct"]);
const PCTDIR = { in: "دریافتی", out: "پرداختی" }, PCTU = { r: "ریالی", g: "طلایی (گرم)" };
const FXCUR = Object.fromEntries(["usd", "eur", "aed", "try", "cny"].map(k => [k, FX[k].n]));
// v63 item 9 (owner 1405-09-26: «سرچ باکس … مخصوص اقلام ردیف کالاها»): the goods menu narrowed by code, name or model as you type
const recvOpts = () => Object.fromEntries([["", "— کالای تازه (کد می‌گیرد) —"]].concat(DB.all("products").map(p => [p.id, faDigits(p.code + " · " + p.name)])));
const findIn = (txt, q) => { const a = latin(String(txt)).toLowerCase(), w = latin(q).toLowerCase().split(/\s+/).filter(Boolean); return w.every(x => a.includes(x)); };
function prodFilter(inp) {
  const sel = inp.closest(".line").querySelector("select[name=prod]"); if (!sel) return;
  const O = inp.dataset.s === "recv" ? recvOpts() : prodOpts(), q = inp.value.trim(), cur = sel.value;
  const L = Object.entries(O).filter(([k, v]) => !k || k === cur || !q || findIn(v, q));
  sel.innerHTML = L.map(([k, v]) => `<option value="${esc(k)}"${k === cur ? " selected" : ""}>${esc(v)}</option>`).join("");
  const n = L.filter(([k]) => k && k !== cur).length, m = inp.closest(".line").querySelector(".pfn"); if (m) m.textContent = q ? (n ? fa(n) + " کالا پیدا شد؛ از فهرست زیر انتخاب کنید" : "کالایی با این مشخصات نیست") : "";
}
const pfind = (sec, i) => `<label class="f wide pfind"><span>جستجوی کالا</span><input type="search" name="pfind" data-s="${sec}" data-i="${i}" placeholder="کد، نام یا سایز / مدل" aria-label="جستجوی کالا: کد، نام یا مدل" autocomplete="off"><small class="pfn" aria-live="polite"></small></label>`;
const WT = { "": "درصدی", r: "ریالی" };
function prodOpts() {
  const SK = stock(DB.all("products"), DB.all("invoices")), o = { "": "— کالای آزاد (نه از موجودی) —" };
  for (const p of DB.all("products").sort((a, b) => String(a.code).localeCompare(String(b.code), "fa", { numeric: true }))) for (const v of p.variants || [])
    o[p.id + "|" + v.id] = faDigits(`${p.code} · ${p.name}${v.size ? " · سایز " + v.size : ""} · ${gr(v.weight)} گرم · ${fa((SK[p.id] || { v: {} }).v[v.id] || 0)} عدد`);
  return o;
}
function rowHTML(sec, l, i) {
  const I = S.inv, f = (n, lab, o) => fld(sec, i, n, lab, l[n], o), catO = Object.fromEntries([["", "—"]].concat(cats().map(c => [c.k, c.name])));
  let body = "";
  if (sec === "sale") body = `${DB.all("products").length ? pfind(sec, i) + fld(sec, i, "prod", "از موجودی", l.productId ? l.productId + "|" + (l.variantId || "") : "", { opts: prodOpts(), wide: 1 }) : ""}
    ${f("desc", "شرح", { wide: 1 })}${f("cat", "دسته", { opts: catO })}${f("size", "سایز / مدل")}${f("qty", "تعداد", { num: 1 })}${f("weight", "وزن (گرم)", { num: 1 })}${f("karat", "عیار", { num: 1 })}
    ${f("wt", "نوع اجرت", { opts: WT })}${l.wt === "r" ? f("wageRial", "اجرت ریالی هر عدد (ریال)", { money: 1 }) + f("costRial", "اجرت خرید ریالی هر عدد (چاپ نمی‌شود)", { money: 1 })
      : f("wage", "اجرت ٪", { num: 1 }) + (l.mode === "r" ? f("profit", "سود ٪", { num: 1 }) : "") + f("costWage", "اجرت خرید ٪ (چاپ نمی‌شود)", { num: 1 })}${l.mode !== I.kind ? f("mode", "حساب", { opts: MODE }) : ""}`;
  if (sec === "recv") body = `${DB.all("products").length ? pfind(sec, i) : ""}${f("prod", "به کدام کالا اضافه شود", { opts: recvOpts(), wide: 1 })}
    ${l.productId ? "" : f("code", "کد کالا (خالی = خودکار)", { tel: 1 })}${f("desc", "نام کار", { wide: !l.productId })}${f("cat", "دسته", { opts: catO })}${f("karat", "عیار", { num: 1 })}
    ${f("wt", "نوع اجرت", { opts: WT })}${l.wt === "r" ? f("wageRial", "اجرت ریالی هر عدد (ریال)", { money: 1 }) : f("wage", "اجرت دریافتی ٪", { num: 1 })}${l.mode !== I.kind ? f("mode", "حساب", { opts: MODE }) : ""}
    <div class="models wide"><b class="mh">مدل‌ها</b>${(l.models || []).map((m, j) => { const a = `data-s="${sec}" data-i="${i}" data-m="${j}"`;
      return `<div class="vrow"><label class="f"><span>سایز / مدل</span><input name="m_size" ${a} value="${esc(faDigits(m.size || ""))}"></label><label class="f"><span>تعداد</span><input name="m_qty" ${a} class="num" inputmode="decimal" value="${esc(m.qty === "" || m.qty == null ? "" : faDigits(m.qty))}"></label>
        <label class="f"><span>وزن کل این مدل (گرم)</span><input name="m_weight" ${a} class="num" inputmode="decimal" value="${esc(m.weight === "" || m.weight == null ? "" : faDigits(m.weight))}"></label>${l.models.length > 1 ? `<button type="button" class="ic" data-act="delmodel" ${a} aria-label="حذف مدل">✕</button>` : ""}</div>`; }).join("")}
      <button type="button" class="btn ghost sm" data-act="addmodel" data-s="${sec}" data-i="${i}">+ مدل دیگر از همین کار</button></div>`;
  if (sec === "buys") body = `${f("desc", "شرح", { wide: 1, ph: "مثلاً النگو کهنه" })}${f("weight", "وزن (گرم)", { num: 1 })}${f("karat", "عیار", { num: 1 })}${l.mode === "r" ? f("price", "قیمت هر گرم ۱۸ (خالی = قیمت فاکتور)", { money: 1 }) : ""}${l.mode !== I.kind ? f("mode", "حساب", { opts: { r: "پرداخت ریالی", g: "به حساب گرمی" } }) : ""}`;
  const dseg = () => `<div class="seg dseg wide">${GDIR.map(([v, t]) => `<button type="button" data-act="rowdir" data-s="${sec}" data-i="${i}" data-v="${v}" class="${l.dir === v ? "on" : ""}" aria-pressed="${l.dir === v}">${t}</button>`).join("")}</div>`;
  if (sec === "melt" && l.mode !== "r") body = `${f("type", "نوع", { opts: GXT })}${f("weight", "وزن (گرم)", { num: 1 })}${l.type === "sh" ? `<label class="f"><span>عیار (ثابت ۷۵۰)</span><input value="۷۵۰" disabled></label>` : f("purity", "عیار آزمایشگاهی", { num: 1, ph: l.type === "mt" ? "۷۵۰" : "۷۴۰" })}
    ${l.type === "mt" ? "" : f("labName", "آزمایشگاه") + f("ang", "انگ", { tel: 1 }) + f("note", "توضیحات", { wide: 1 })}${dseg()}`;
  else if (sec === "trade") body = `${f("dir", "نوع معامله", { opts: TDIR })}${f("u", "کالا", { opts: TU })}${l.u ? f("n", "تعداد", { num: 1 }) + f("price", "قیمت هر عدد (ریال)", { money: 1 })
    : f("basis", "مبنا", { opts: TBASIS }) + (l.basis === "a" ? f("amt", "مبلغ (ریال)", { money: 1 }) : f("weight", "وزن (گرم ۷۵۰)", { num: 1 })) + f("price", "قیمت گرم ۱۸ (ریال)", { money: 1, ph: I.price ? fa(I.price) : "" })
      + fld(sec, i, "mq", "قیمت مثقال ۱۸ (ریال)", +l.price ? r0(+l.price * MITHQAL) : "", { money: 1, ph: I.price ? fa(r0(I.price * MITHQAL)) : "" })}${f("note", "توضیحات خرید یا فروش", { wide: 1 })}`;
  else if (sec === "melt") body = `${f("mode", "حساب", { opts: MMODE })}${f("dir", "", { opts: l.mode === "r" ? MDIR : DIR })}${f("weight", "وزن (گرم)", { num: 1 })}${f("purity", "عیار (از ۱۰۰۰)", { num: 1 })}
    ${l.mode === "r" ? f("unit", "قیمت بر اساس", { opts: MUNIT }) + f("price", l.unit === "m" ? "قیمت هر مثقال (ریال)" : "قیمت هر گرم ۱۸ (خالی = قیمت فاکتور)", { money: 1 }) : ""}${f("labName", "آزمایشگاه / انگ")}${f("note", "توضیح", { wide: 1 })}`;
  if (sec === "misc") body = `${f("dir", "", { opts: DIR })}${f("desc", "شرح")}${f("weight", "وزن (گرم)", { num: 1 })}${f("karat", "عیار", { num: 1 })}`;
  if (sec === "fx") body = `${f("dir", "", { opts: DIR })}${f("cur", "ارز یا سکه", { opts: Object.fromEntries(Object.entries(FX).map(([k, v]) => [k, v.n])) })}${f("n", "تعداد / مبلغ", { num: 1 })}`;
  if (sec === "pays" && l.method === "pct") body = `${I.kind === "g" || l.u === "g" ? f("u", "درصد از", { opts: PCTU }) : ""}${f("dir", "", { opts: PCTDIR })}${f("pct", "درصد ٪", { num: 1, ph: "مثلاً ۲" })}`;
  else if (sec === "pays" && l.method === "fx") body = `${f("dir", "", { opts: { in: "دریافت ارز (می‌خریم)", out: "پرداخت ارز (می‌فروشیم)" } })}${f("method", "روش", { opts: PAYX })}${f("cur", "ارز", { opts: FXCUR })}${f("n", "مقدار ارز", { num: 1 })}
    ${f("rate", l.dir === "out" ? "قیمت فروش هر واحد (ریال)" : "قیمت خرید هر واحد (ریال)", { money: 1 })}`;
  else if (sec === "pays") { const r = l.rcpt || {}; body = `${l.method === "disc" ? "" : f("dir", "", { opts: l.method === "pl" ? PLDIR : DIR })}${f("method", "روش", { opts: PAYX })}${f("amount", "مبلغ (ریال)", { money: 1 })}${acctFields(l, f)}
    ${TRACK.has(l.method) ? fld(sec, i, "rno", "شماره سفارش / پیگیری", r.no, { tel: 1 }) : ""}${RECEIPT.has(l.method) ? fld(sec, i, "rno", "شماره رسید / پیگیری", r.no, { tel: 1 }) + fld(sec, i, "rcard", "شماره کارت", r.card, { tel: 1, ph: "۱۶ رقم" }) + fld(sec, i, "rname", "نام صاحب کارت", r.name) + fld(sec, i, "rnid", "کد ملی صاحب کارت", r.nid, { tel: 1 }) : ""}`; }
  if (sec === "sale" || sec === "recv") { const h = sec === "recv" ? "طرف کالایی را که از ما خریده بود پس آورده؛ به موجودی برمی‌گردد و از فروش کم می‌شود."
      : I.kind === "g" ? "کالایی را که خریده بودیم به تأمین‌کننده پس می‌دهیم؛ از موجودی کم می‌شود و فروش حساب نمی‌شود." : "مشتری کالایی را که خریده بود پس آورده؛ به موجودی برمی‌گردد و از فروش کم می‌شود.";
    body += `<label class="retck wide"><input type="checkbox" name="ret" data-s="${sec}" data-i="${i}"${l.ret ? " checked" : ""}><span><b>مرجوعی</b><small>${h}</small></span></label>`; }
  return `<div class="line${l.ret ? " isret" : ""}" data-s="${sec}" data-i="${i}"><div class="lh"><b>ردیف ${fa(i + 1)}${l.ret ? ` <em class="tag ret">مرجوعی</em>` : ""}</b><button type="button" class="ic" data-act="delrow" data-s="${sec}" data-i="${i}" aria-label="حذف ردیف">✕</button></div><div class="grid">${body}</div><p class="lsum" id="ls-${sec}-${i}"></p></div>`;
}
// each part: its name, one line of what is in it when closed, and «بستن» / «باز کردن»; an empty part closed goes back to the bar
const TONE = { meta: "doc", sale: "items", recv: "items", buys: "buy", melt: "melt", trade: "trade", fx: "fx", misc: "melt", pays: "pay", note: "note" };
const ROWSEC = ["sale", "recv", "buys", "melt", "trade", "fx", "misc", "pays"], SLOTS = ["meta", "sale", "recv", "buys", "melt", "trade", "fx", "misc", "pays", "note"];
const primary = () => S.inv.kind === "g" && S.inv.doc === "rc" ? "recv" : "sale";
// a part with something typed in it (an empty row does not count)
function secUsedFilled(k) { const I = S.inv; if (k === "note" || k === "pays") return secUsed(k) && (k === "note" || I.pays.some(p => +p.amount > 0 || +p.pct > 0 || +p.n > 0) || !!+I.discG || !!I.deliv || !!+I.discount);
  if (k === "recv") return I.recv.some(l => recvLines(l).length); if (k === "trade") return I.trade.some(l => +l.weight > 0 || +l.amt > 0 || +l.n > 0); if (k === "fx") return I.fx.some(l => +l.n > 0);
  return (I[k] || []).some(l => +l.weight > 0); }
function secUsed(k) { const I = S.inv;
  if (k === "note") return !!I.note; if (k === "pays") return I.pays.length > 0 || !!+I.discG || !!I.deliv || !!+I.discount;
  return (I[k] || []).length > 0; }
const secShown = k => k === "meta" || k === primary() || (k === "misc" ? S.inv.misc.length > 0 : secUsed(k) || !!S.secOn[k]);
function secBody(k) { const I = S.inv, g = I.kind === "g";
  if (k === "meta") return `<div class="grid">${field("شماره سند (خالی = خودکار)", "no", I.no ? faDigits(I.no) : "", { tel: 1 }).replace("<input", `<input placeholder="${faDigits(S.invFor !== "new" ? (DB.get("invoices", S.invFor) || {}).no || "" : nextNo(I.day))}"`)}${field("تاریخ", "date", dstr(I.day), { tel: 1 })}
    ${g ? field("سررسید", "due", I.due || "", { tel: 1, ph: "۱۴۰۵/۱۰/۰۱" }) : field("ساعت", "time", I.time || "", { tel: 1, ph: "۱۴:۳۰" })}${field("درصد مالیات (بر اجرت و سود)", "tax", I.tax ? fa(I.tax, 2) : "", { num: 1 })}
    ${select("ثبت‌کننده (روی چاپ نمی‌آید)", "seller", Object.fromEntries([["", "— انتخاب —"]].concat(DB.all("users").filter(u => !u.off).map(u => [u.name, u.name + (u.role === "owner" ? " (مدیر)" : "")]))), I.seller)}</div>`;
  if (k === "note") return `<div class="grid">${field("توضیحات (اختیاری)", "note", I.note, { wide: 1 })}</div>`;
  const rows = I[k].map((l, i) => rowHTML(k, l, i)).join("");
  if (k === "pays") return `<p class="note">هر پولی که در همین سند گرفتید یا دادید یک ردیف؛ تخفیف ریالی هم یک ردیف است و پول دریافتی حساب نمی‌شود.</p>${rows}
    <div class="adds"><button type="button" class="btn ghost sm" data-act="addrow" data-s="pays">+ دریافت / پرداخت ریالی</button><button type="button" class="btn ghost sm" data-act="addrow" data-s="pays" data-d="disc">+ تخفیف ریالی</button><button type="button" class="btn ghost sm" data-act="addrow" data-s="pays" data-d="fx">+ ارز به نرخ</button><button type="button" class="btn ghost sm" data-act="addrow" data-s="pays" data-d="pctr">+ درصد ریالی</button>${g ? `<button type="button" class="btn ghost sm" data-act="addrow" data-s="pays" data-d="pctg">+ درصد طلایی</button>` : ""}<button type="button" class="btn ghost sm" data-act="settle">تسویه</button></div>
    <div class="grid" style="margin-top:12px">${+I.discount ? field("تخفیف (ریال)", "discount", moneyIn(I.discount), { num: 1 }).replace('class="num"', 'class="num money"') : ""}${field(g ? "تخفیف (گرم)" : "تخفیف (گرم، به قیمت همین فاکتور)", "discG", I.discG ? faDigits(I.discG) : "", { num: 1 })}${select("وضعیت تحویل کالا", "deliv", DELIV, I.deliv || "")}</div>`;
  const note = k === "melt" ? `<p class="note">عیار را با عدد آزمایشگاهی بنویسید (مثلاً ۷۴۰). آبشده شرطی همیشه ۷۵۰ حساب می‌شود. هر ردیف دریافتی یا پرداختیِ خودش است.</p>`
    : k === "trade" ? `<p class="note">فروش طلا: گرمِ طرف‌حساب به بدهی ریالی تبدیل می‌شود. خرید طلا: برعکس. وزن را بنویسید یا مبلغ را (مبنا)؛ دیگری خودکار حساب می‌شود.</p>` : "";
  return `${note}${rows}<button type="button" class="btn ghost sm" data-act="addrow" data-s="${k}">${SEC[k].add.replace("+ ", "+ ردیف ")}</button>`;
}
function secHTML(k) { if (!secShown(k)) return "";
  const t = k === "meta" ? "مشخصات سند" : k === "note" ? "توضیحات" : k === "sale" && S.inv.kind === "g" && S.inv.recv.length + S.inv.sale.length && primary() === "recv" ? "اقلام پرداختی (فروش)" : SEC[k].t, shut = !!(S.secShut || {})[k];
  return `<section class="card isec${shut ? " shut" : ""}" id="sec-${k}" data-tone="${TONE[k]}"><div class="ihead"><h2>${t}</h2><span class="isum">${shut ? esc(secSum(k)) : ""}</span><button type="button" class="itog" data-act="sectog" data-s="${k}" aria-expanded="${!shut}">${shut ? "باز کردن" : "بستن"}</button></div><div class="ibody">${secBody(k)}</div></section>`;
}
function secSum(k) { const I = S.inv;
  if (k === "meta") return [I.no ? "شماره " + faDigits(I.no) : "شماره خودکار", dstr(I.day), I.time ? "ساعت " + faDigits(I.time) : "", I.due ? "سررسید " + faDigits(I.due) : "", I.tax ? "مالیات " + fa(I.tax, 2) + "٪" : "", I.seller].filter(Boolean).join(" · ");
  if (k === "note") return I.note || "خالی";
  if (k === "sale" || k === "recv") { const L = k === "recv" ? I.recv.flatMap(recvLines) : I.sale.filter(l => +l.weight > 0); return L.length ? `${fa(L.length)} کالا · ${gr(g3(L.reduce((a, l) => a + +l.weight, 0)))} گرم` : "هنوز کالایی نوشته نشده"; }
  if (k === "pays") { const C = calcForm(); return [C.pcts.length && fa(C.pcts.length) + " درصد", C.paidIn && "دریافت " + fa(C.paidIn), C.paidOut && "پرداخت " + fa(C.paidOut), C.disc && "تخفیف " + fa(C.disc), C.discG && "تخفیف " + gr(C.discG) + " گرم", I.deliv && DELIV[I.deliv]].filter(Boolean).join(" · ") || "خالی"; }
  const n = I[k].length; return n ? fa(n) + " ردیف" : "خالی"; }
function paintSec(k) { const el = $("#slot-" + k); if (el) el.innerHTML = secHTML(k); paintAdds(); paintTotals(); }
function paintAdds() { const b = $("#adds"); if (!b || !S.inv) return; const g = S.inv.kind === "g";
  const L = (g ? ["melt", "trade", "pays", "fx", primary() === "recv" ? "sale" : "recv", "buys", "note"] : ["buys", "melt", "trade", "pays", "fx", "recv", "note"]);
  b.innerHTML = `<b>افزودن به فاکتور</b>${L.map(k => { const on = secShown(k), t = k === "note" ? "توضیحات" : SEC[k].add.replace("+ ", ""); return `<button type="button" class="btn${on ? " on" : ""}" data-act="secadd" data-s="${k}" aria-pressed="${on}">${t}</button>`; }).join("")}`; }
function invFormView(id, params) {
  const old = id !== "new" ? DB.get("invoices", id) : null;
  if (old && !isOwner()) return invView(id);
  const key = id + "?" + params.toString();
  if (!S.inv || S.invKey !== key) { S.inv = invState(old, params); S.invFor = id; S.invKey = key; S.secOn = {}; S.secShut = { meta: 1 };
    // «فاکتور بزن» on a product page (owner v63 #11b): the new invoice opens with that product's row already in it
    const pp = !old && DB.get("products", params.get("product") || ""); if (pp) { S.inv.sale.push(blankRow("sale")); pickProduct("sale", 0, pp.id + "|" + (params.get("variant") || "")); } }
  S.invParams = params;
  const I = S.inv, g = I.kind === "g";
  if (!I[primary()].length) I[primary()].push(blankRow(primary()));
  const seg = (act, cur, L) => L.map(([k, t]) => `<button type="button" data-act="${act}" data-k="${k}" class="${cur === k ? "on" : ""}" aria-pressed="${cur === k}">${t}</button>`).join("");
  shell(old ? `ویرایش فاکتور ${faDigits(old.no)}` : "فاکتور جدید", `<form id="inv" class="inv-form" autocomplete="off"><div class="stack inv-main">
    <div class="seg kindbar">${seg("ikindset", I.kind, [["r", "خرده‌فروشی"], ["g", "عمده (گرمی)"]])}</div>
    <div class="addbar" id="adds"></div>
    <section class="card isec" data-tone="cust"><h2>طرف‌حساب</h2>${partyPicker(I.partyId)}</section>
    ${g ? `<section class="card isec" data-tone="doc"><h2>نوع سند</h2><div class="seg">${seg("idoc", I.doc, [["pd", "سند پرداختی"], ["rc", "سند دریافتی"]])}</div>
      <p class="note">${I.doc === "rc" ? "سند دریافتی: جنس را از طرف مقابل گرفته‌ایم و باید تسویه کنیم؛ جمع سند به نفع او (بستانکار) ثبت می‌شود." : "سند پرداختی: جنس را به طرف مقابل داده‌ایم؛ جمع سند به عهده‌ی او (بدهکار) ثبت می‌شود."}</p></section>` : ""}
    <div id="slot-meta"></div>
    <section class="card isec" data-tone="price"><h2>قیمت طلا</h2><div class="grid">${field("قیمت یک گرم طلای ۱۸ عیار (ریال)", "price", moneyIn(I.price), { num: 1 }).replace('class="num"', 'class="num money"')}${field("قیمت مثقال طلای ۱۸ عیار (ریال)", "mq", I.price ? fa(r0(I.price * MITHQAL)) : "", { num: 1 }).replace('class="num"', 'class="num money"')}</div></section>
    ${SLOTS.filter(k => k !== "meta").map(k => `<div id="slot-${k}"></div>`).join("")}
    <div class="totbar" id="totbar"></div></div>
    <aside class="inv-side"><section class="card totals" id="tot"></section>
    <div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old ? `<button type="button" class="btn danger" data-act="delinv" data-id="${old.id}">حذف</button>` : ""}</div></aside></form>`, { back: 1, noNav: 1, wide: 1 });
  for (const k of SLOTS) $("#slot-" + k).innerHTML = secHTML(k);
  paintAdds();
  bindPartyPicker(pid => { I.partyId = pid; paintTotals(); });
  const f = $("#inv");
  f.addEventListener("input", e => { if (e.target.name === "pfind") return prodFilter(e.target); readField(e.target); paintTotals(); });
  f.addEventListener("change", e => { const t = e.target; readField(t);
    if (t.dataset.s && ["prod", "mode", "method", "dir", "unit", "type", "u", "basis", "ret", "wt", "acct"].includes(t.name)) { if (t.name === "prod") pickProduct(t.dataset.s, +t.dataset.i, t.value); paintSec(t.dataset.s); } else paintTotals(); });
  f.onsubmit = e => { e.preventDefault(); saveInvoice(old); };
  paintTotals();
}
// the whole form again, where it was (the kind or the document's type changed)
function reInv() { const y = scrollY; invFormView(S.invFor, S.invParams || new URLSearchParams()); scrollTo(0, y); }
function setKind(k) { const I = S.inv; if (!I || I.kind === k) return; I.kind = k;
  for (const l of [...I.sale, ...I.recv, ...I.buys]) l.mode = k;
  for (const l of I.sale) l.profit = k === "r" ? (l.profit || shop().profit || "") : "";
  if (k === "r") I.doc = "pd"; }
function readField(t) {
  const I = S.inv, n = t.name;
  const twin = (other, v) => { const e = t.closest("form, .line").querySelector(`[name=${other}]${t.dataset.s ? `[data-i="${t.dataset.i}"]` : ":not([data-s])"}`); if (e && e !== document.activeElement) e.value = v ? fa(v) : ""; };
  if (!t.dataset.s) { if (n === "date") { const d = J.parse(t.value); if (d) I.day = d; } else if (n === "price" || n === "discount" || n === "tax") { I[n] = num(t.value); if (n === "price") twin("mq", r0(I.price * MITHQAL)); }
    else if (n === "mq") { I.price = r0(num(t.value) / MITHQAL); twin("price", I.price); } else if (n === "discG") I.discG = t.value.trim() === "" ? "" : num(t.value);
    else if (n === "note") I.note = t.value.trim(); else if (n === "no") I.no = digits(t.value); else if (n === "seller" || n === "deliv") I[n] = t.value; else if (n === "time" || n === "due") I[n] = faDigits(t.value.trim()); return; }
  const l = I[t.dataset.s][+t.dataset.i]; if (!l) return;
  if (n === "pfind") return;
  if (n === "rno" || n === "rcard" || n === "rname" || n === "rnid") { l.rcpt = l.rcpt || {}; l.rcpt[n.slice(1) === "card" ? "card" : n === "rno" ? "no" : n === "rname" ? "name" : "nid"] = n === "rname" ? t.value.trim() : digits(t.value); return; }
  if (n === "prod") return;
  if (n === "ret") { l.ret = t.checked ? 1 : 0; return; }
  if (n === "mq") { l.price = t.value.trim() === "" ? "" : r0(num(t.value) / MITHQAL); twin("price", l.price); return; }
  if (n === "ang") { l.ang = digits(t.value); return; }
  if (t.dataset.s === "trade" && n === "price" && !l.u) twin("mq", +l.price ? r0(l.price * MITHQAL) : 0);
  if (t.dataset.s === "trade" && n === "weight") delete l.auto;
  if (t.dataset.m != null) { const m = l.models[+t.dataset.m]; if (m) m[n.slice(2)] = n === "m_size" ? latin(t.value.trim()) : t.value.trim() === "" ? "" : num(t.value); return; }
  l[n] = NUMF.has(n) ? (t.value.trim() === "" ? "" : num(t.value)) : n === "code" ? latin(t.value.trim()) : t.value;
  if (n === "method" && !RECEIPT.has(l.method) && !TRACK.has(l.method)) delete l.rcpt;
}
function pickProduct(sec, i, v) {
  const l = S.inv[sec][i], [pid, vid] = String(v || "").split("|"), p = DB.get("products", pid);
  if (!p) { delete l.productId; delete l.variantId; return; }
  l.productId = p.id;
  if (sec === "recv") { Object.assign(l, { desc: p.name, cat: p.cat || "", karat: p.karat || 18 }); delete l.code; return; }
  const va = (p.variants || []).find(x => x.id === vid) || (p.variants || [])[0] || {};
  Object.assign(l, { variantId: va.id || "", desc: (p.code ? p.code + " " : "") + p.name, cat: p.cat || "", size: va.size || "", qty: 1, weight: +va.weight || "", karat: p.karat || 18, wage: p.wage ?? l.wage, costWage: p.costWage || "", wt: p.wt || "", wageRial: p.wt === "r" ? p.wageRial || "" : "", costRial: p.wt === "r" ? p.costRial || "" : "" });
}
const saleDir = l => l.ret && S.inv.kind !== "g" ? "in" : "out";
function calcForm() { const I = S.inv; return invCalc({ ...I, items: I.sale.map(l => ({ ...l, dir: saleDir(l) })).concat(I.recv.flatMap(recvLines).map(l => ({ ...l, dir: "in" }))) }); }
function paintTotals() {
  const I = S.inv;
  // a gold trade opened with «+ خرید / فروش آبشده» takes the melt's 750 grams until its own weight is typed
  I.trade.forEach((l, i) => { if (!l.auto || l.u || l.basis === "a") return; const w = g3(I.melt.filter(m => m.mode !== "r" && m.dir === l.dir).reduce((a, m) => a + meltCalc(m).w750, 0));
    l.weight = w || ""; const e = $(`#sec-trade [name=weight][data-i="${i}"]`); if (e && e !== document.activeElement) e.value = w ? faDigits(w) : ""; });
  const C = calcForm(), P = DB.get("parties", I.partyId);
  for (const sec of Object.keys(SEC)) I[sec].forEach((l, i) => { const el = $(`#ls-${sec}-${i}`); if (!el) return; let t = "";
    if (sec === "recv") { const L = recvLines(l).map(x => itemCalc({ ...x, dir: "in" }, I.price, I.tax)); if (L.length) { const q = L.reduce((a, c) => a + c.qty, 0), w = g3(L.reduce((a, c) => a + c.weight, 0));
      t = `${fa(L.length)} مدل · ${fa(q)} عدد · ${gr(w)} گرم · ` + (l.mode === "g" ? `<b>${gr(g3(L.reduce((a, c) => a + c.totalG, 0)))} گرم</b>` : `<b>${fa(L.reduce((a, c) => a + c.amount, 0))} ریال</b>`); } }
    else if (sec === "sale") { if (+l.weight > 0) { const c = itemCalc({ ...l, dir: sec === "sale" ? "out" : "in" }, I.price, I.tax); t = c.wt === "r" && c.mode === "g" ? `<b>${gr(c.totalG)} گرم</b> + اجرت ریالی <b>${fa(c.amount)} ریال</b>` : c.mode === "g" ? `${gr(c.w750)} گرم ۷۵۰ + اجرت = <b>${gr(c.totalG)} گرم</b>` : `طلا ${fa(c.gold)} + اجرت ${fa(c.wageR)}${c.profitR ? " + سود " + fa(c.profitR) : ""}${c.tax ? " + مالیات " + fa(c.tax) : ""} = <b>${fa(c.amount)} ریال</b>`; } }
    else if (sec === "buys") { if (+l.weight > 0) { const c = buyCalc(l, I.price); t = c.mode === "g" ? `<b>${gr(c.w750)} گرم</b> به حساب او` : `${gr(c.w750)} گرم × ${fa(c.price)} = <b>${fa(c.amount)} ریال</b>`; } }
    else if (sec === "trade") { const c = tradeCalc(l, I.price), nm = TU[l.u || ""], sell = l.dir === "out";
      if (c.amount > 0 || c.w750 > 0) t = l.u ? `${sell ? "فروش" : "خرید"} ${fa(c.n)} عدد ${nm} × ${fa(c.gram)} = <b>${fa(c.amount)} ریال</b> ← حساب ${nm} طرف ${fa(c.n)} عدد ${sell ? "بستانکار" : "بدهکار"} و حساب ریالی ${fa(c.amount)} ریال ${sell ? "بدهکار" : "بستانکار"} می‌شود`
        : !c.gram ? "قیمت گرم یا مثقال را بنویسید" : `${sell ? "فروش" : "خرید"} ${gr(c.w750)} گرم × ${fa(c.gram)} = <b>${fa(c.amount)} ریال</b> ← حساب طلایی طرف ${gr(c.w750)} گرم ${sell ? "بستانکار" : "بدهکار"} و حساب ریالی ${fa(c.amount)} ریال ${sell ? "بدهکار" : "بستانکار"} می‌شود`; }
    else if (sec === "melt" && l.mode === "r") { if (+l.weight > 0) { const c = meltCalc(l, I.price); t = `${gr(c.w750)} گرم ۷۵۰ × ${fa(c.gram)} = <b>${fa(c.amount)} ریال</b> ${l.dir === "in" ? "به او" : "از او"}`; } }
    else if (sec === "pays" && l.method === "pct") { const ok = x => x.method === "pct" && +x.pct > 0 && +x.pct < 100, c = ok(l) && C.pcts[I.pays.slice(0, i).filter(ok).length];
      if (c) t = `${fa(l.pct, 2)}٪ از ${l.u === "g" ? "جمع گرمی" : "جمع ریالی"} = <b>${l.u === "g" ? gr(c.grams) + " گرم" : fa(c.amount) + " ریال"}</b> ${l.dir === "out" ? "به نفع او (بستانکار)" : "به عهده‌ی او (بدهکار)"}`;
      else if (+l.pct >= 100) t = "درصد باید کمتر از ۱۰۰ باشد"; }
    else if (sec === "pays" && l.method === "fx") { if (+l.n > 0) t = +l.rate > 0 ? `${fxFmt(l.cur, l.n)} ${fxName(l.cur)} × ${fa(l.rate)} = <b>${fa(r0(l.n * l.rate))} ریال</b> ${l.dir === "out" ? "پرداخت" : "دریافت"}` : (l.dir === "out" ? "قیمت فروش" : "قیمت خرید") + " هر واحد را بنویسید"; }
    else if (sec === "melt" || sec === "misc") { if (+l.weight > 0) t = `<b>${gr(meltCalc(sec === "misc" ? { ...l, purity: lab(l.karat) } : l).w750)} گرم ۷۵۰</b>${sec === "melt" ? " · " + (l.dir === "in" ? "دریافتی" : "پرداختی") : ""}`; }
    el.innerHTML = t; });
  const before = P ? balance(P.id, DB.all("invoices"), DB.all("payments"), P, S.invFor !== "new" ? DB.get("invoices", S.invFor) : null) : { r: 0, g: 0, fx: {} };
  const after = addBal({ r: before.r, g: before.g, fx: { ...before.fx } }, C);
  const tr = (label, b, big) => `<div class="tr${big ? " big" : ""}"><span>${label}</span><b>${effectHTML(b)}</b></div>`;
  $("#tot").innerHTML = `<h2>جمع فاکتور</h2>${C.saleR ? `<div class="tr"><span>فروش ریالی</span><b>${money(C.saleR)}</b></div>` : ""}${C.saleG ? `<div class="tr"><span>فروش گرمی</span><b>${gr(C.saleG)} گرم</b></div>` : ""}${C.meltBuyR ? `<div class="tr"><span>خرید طلا</span><b>${money(C.meltBuyR)}</b></div>` : ""}${C.meltSellR ? `<div class="tr"><span>فروش طلا</span><b>${money(C.meltSellR)}</b></div>` : ""}
    ${C.disc ? `<div class="tr"><span>تخفیف</span><b>${money(C.disc)}</b></div>` : ""}${C.discG && I.kind === "g" ? `<div class="tr"><span>تخفیف</span><b>${gr(C.discG)} گرم</b></div>` : ""}${C.paidIn ? `<div class="tr"><span>دریافت پول</span><b>${money(C.paidIn)}</b></div>` : ""}${C.paidOut ? `<div class="tr"><span>پرداخت پول</span><b>${money(C.paidOut)}</b></div>` : ""}
    ${C.accR ? `<div class="tr"><span>سود و زیان انباشته</span><b>${money(C.accR)}</b></div>` : ""}
    ${C.pctR ? `<div class="tr"><span>درصد ریالی</span><b>${fa(Math.abs(C.pctR))} ریال ${C.pctR > 0 ? "دریافتی" : "پرداختی"}</b></div>` : ""}${C.pctG ? `<div class="tr"><span>درصد طلایی</span><b>${gr(Math.abs(C.pctG))} گرم ${C.pctG > 0 ? "دریافتی" : "پرداختی"}</b></div>` : ""}
    ${boughtHTML(C, "tr")}
    ${tr("این فاکتور", { r: C.r, g: C.g, fx: C.fxd }, 1)}${P ? tr("مانده قبلی", before) + tr("مانده نهایی", after, 1) : ""}
    ${Math.abs(after.r) >= 1 ? `<button type="button" class="btn sm wide settlebtn" data-act="settle">تسویه: ${fa(Math.abs(after.r))} ریال ${after.r > 0 ? "دریافت از او" : "پرداخت به او"}</button>` : ""}
    ${C.r <= -1 && C.paidIn > 0 ? `<button type="button" class="btn sm wide accbtn" data-act="toacc" data-v="${-C.r}">${fa(-C.r)} ریال بیشتر گرفته شد ← سود و زیان انباشته</button>` : ""}`;
  const tb = $("#totbar"); if (tb) tb.innerHTML = `<div><small>${I.kind === "g" ? "جمع این سند" : "مبلغ این فاکتور"}</small><b>${effectHTML({ r: C.r, g: C.g, fx: C.fxd })}</b></div>${P ? `<div><small>مانده حساب</small><b>${effectHTML(after)}</b></div>` : ""}`;
}
// v63 item 8: grams bought on the invoice, with a wage (goods into stock) and without (old gold, melt, misc, gold bought)
const boughtHTML = (C, cls) => C.boughtWageG || C.boughtRawG ? `<div class="${cls}"><span>گرم خریداری‌شده با اجرت (۷۵۰)</span><b>${gr(C.boughtWageG)} گرم</b></div><div class="${cls}"><span>گرم خریداری‌شده بدون اجرت (۷۵۰)</span><b>${gr(C.boughtRawG)} گرم</b></div>` : "";
/* v63 item 4 «دکمه تسویه»: one money row for the rial left on the account after this invoice (مانده نهایی; without a party, this
   invoice's own rials): received when the party owes, paid when the shop owes. Gold and currency are settled with their own rows. */
function settleInv() {
  const I = S.inv, C = calcForm(), P = DB.get("parties", I.partyId);
  const before = P ? balance(P.id, DB.all("invoices"), DB.all("payments"), P, S.invFor !== "new" ? DB.get("invoices", S.invFor) : null) : { r: 0 };
  const left = r0(before.r + C.r); if (Math.abs(left) < 1) return toast("حساب ریالی تسویه است");
  I.pays.push({ ...blankRow("pays"), dir: left > 0 ? "in" : "out", amount: Math.abs(left) });
  S.secOn.pays = 1; if (S.secShut) S.secShut.pays = 0; paintSec("pays");
  const L = $$("#sec-pays .line"); if (L.length) L[L.length - 1].scrollIntoView({ block: "center", behavior: "smooth" });
  toast(`ردیف تسویه: ${fa(Math.abs(left))} ریال ${left > 0 ? "دریافت" : "پرداخت"}؛ روش را انتخاب کنید`);
}
const effectHTML = b => { const p = []; if (Math.abs(b.r) >= 1) p.push(`<span class="${b.r > 0 ? "dr" : "cr"}">${fa(Math.abs(b.r))} ریال ${b.r > 0 ? "بدهکار" : "بستانکار"}</span>`);
  if (Math.abs(b.g) >= 0.0005) p.push(`<span class="${b.g > 0 ? "dr" : "cr"}">${gr(Math.abs(b.g))} گرم ${b.g > 0 ? "بدهکار" : "بستانکار"}</span>`);
  for (const [k, v] of Object.entries(b.fx || {})) if (Math.abs(v) > 1e-9) p.push(`<span class="${v > 0 ? "dr" : "cr"}">${fxFmt(k, Math.abs(v))} ${fxName(k)} ${v > 0 ? "بدهکار" : "بستانکار"}</span>`);
  return p.length ? p.join("<br>") : `<span class="muted">تسویه</span>`; };
function partyPicker(pid) {
  const p = DB.get("parties", pid);
  return `<div class="picker" id="pp">${p ? `<div class="chosen"><b>${esc(p.name)}</b><span>${esc(faDigits(p.phone || ""))}${p.nid ? " · کد ملی " + faDigits(p.nid) : ""}</span><button type="button" class="btn sm ghost" data-act="pclear">تغییر</button></div>`
    : `<label class="f wide psearch"><span>جستجوی طرف‌حساب</span><input id="pq" type="search" placeholder="نام، تلفن یا کد ملی" aria-label="جستجوی طرف‌حساب: نام، تلفن یا کد ملی" autocomplete="off"></label><div id="pr" class="list mini"></div>${partyMenu()}`}</div>`;
}
// every party in one menu, by kind (owner 2026-12-06: «طرف حساب رو … منو بذار براش»)
// newest first (owner 2026-12-07: «طرف‌حساب ساخته‌شده‌ی جدید باید در سطر بالا باشد نه پایین»): ids start with the time made
const pMade = p => +(p.c || 0) || parseInt(String(p.id).slice(0, 8), 36) || 0;
const byNew = (a, b) => pMade(b) - pMade(a) || a.name.localeCompare(b.name, "fa");
function partyMenu() {
  const made = pMade;
  const P = DB.all("parties").sort((a, b) => made(b) - made(a) || a.name.localeCompare(b.name, "fa"));
  const V = P.filter(p => p.vip);
  return `<label class="f wide pmenu" style="margin-bottom:10px"><span>انتخاب از فهرست طرف‌حساب‌ها</span><select id="psel"><option value="">— انتخاب کنید (${fa(P.length)} طرف‌حساب) —</option>
    ${P.length > 1 ? `<optgroup label="تازه‌ترین‌ها">${P.slice(0, 5).map(p => `<option value="${p.id}">${esc(p.name)}${p.phone ? " · " + esc(faDigits(p.phone)) : ""}</option>`).join("")}</optgroup>` : ""}
    ${V.length ? `<optgroup label="VIP">${V.map(p => `<option value="${p.id}">★ ${esc(p.name)}${p.phone ? " · " + esc(faDigits(p.phone)) : ""}</option>`).join("")}</optgroup>` : ""}
    ${Object.entries(KIND).map(([k, t]) => { const L = P.filter(p => kindOf(p) === k); return L.length ? `<optgroup label="${t}">${L.map(p => `<option value="${p.id}">${esc(p.name)}${p.phone ? " · " + esc(faDigits(p.phone)) : ""}</option>`).join("")}</optgroup>` : ""; }).join("")}
    <option value="+">+ طرف‌حساب جدید</option></select></label>`;
}
let onPick = null;
function bindPartyPicker(cb) {
  onPick = cb; const q = $("#pq"); if (!q) return;
  const sel = $("#psel"); if (sel) sel.onchange = () => { const v = sel.value; if (!v) return; if (v === "+") { S.pickReturn = location.hash; return go("#/party/new/edit"); }
    const b = document.createElement("button"); b.dataset.act = "pick"; b.dataset.id = v; b.type = "button"; b.hidden = true; $("#pp").append(b); b.click(); };
  const paint = () => { if (!q.value.trim()) { $("#pr").innerHTML = ""; return; } // the parties are in the menu; the list shows only while searching
    const L = DB.all("parties").filter(p => findIn(p.name + " " + (p.phone || "") + " " + (p.nid || "") + " " + (p.code || ""), q.value.trim())).sort(byNew).slice(0, 8);
    $("#pr").innerHTML = L.map(p => `<button type="button" class="row" data-act="pick" data-id="${p.id}"><span class="t">${esc(p.name)}</span><span class="s">${esc(faDigits(p.phone || ""))}</span></button>`).join("")
      + `<button type="button" class="row add" data-act="pnew"><span class="t">+ طرف‌حساب جدید${q.value.trim() ? ": «" + esc(q.value.trim()) + "»" : ""}</span></button>`; };
  q.oninput = paint; paint();
}
// the next number: one after the largest (a number typed by hand counts too)
/* invoice numbers by month (owner 2026-12-07): the Persian month × 1000, then 1, 2, 3… in that month: آذر (9) 9001, 9002…, دی
   (10) 10001…, فروردین 1001… Each year starts again, so a number is unique within its own year. */
const jy = d => J.d2j(d)[0], jm = d => J.d2j(d)[1];
const nextNo = (d = day()) => { const y = jy(d), m = jm(d), base = m * 1000;
  return String(DB.all("invoices").filter(i => jy(i.day) === y && jm(i.day) === m && +i.no > base && +i.no < base + 1000).reduce((a, i) => Math.max(a, +i.no), base) + 1); };
function saveInvoice(old) {
  const I = S.inv, C = calcForm();
  if (!I.partyId) return toast("طرف‌حساب را انتخاب کنید", 1);
  if (!I.seller) { S.secShut.meta = 0; paintSec("meta"); return toast("ثبت‌کننده را انتخاب کنید (مشخصات سند)", 1); }
  const rows = C.items.length + C.buys.length + C.melt.length + C.trade.length + C.misc.length + C.fx.length + C.pays.length + C.pcts.length + (C.discG > 0 ? 1 : 0);
  if (I.trade.some(l => (l.u ? +l.n > 0 : +l.weight > 0 || +l.amt > 0) && !(+l.price > 0) && (l.u || !(I.price > 0)))) return toast("قیمت خرید و فروش طلا را بنویسید", 1);
  if (!rows) return toast("دست‌کم یک ردیف بنویسید", 1);
  if (I.no && DB.all("invoices").some(i => i.no === I.no && jy(i.day) === jy(I.day) && (!old || i.id !== old.id))) return toast(`فاکتور شماره‌ی ${faDigits(I.no)} قبلاً ثبت شده`, 1);
  if (C.items.some(l => !pctOk(l.wage) || !pctOk(l.profit) || !pctOk(l.costWage))) return toast("درصد اجرت و سود باید کمتر از ۱۰۰ باشد", 1);
  if (!(I.price > 0) && (C.items.some(l => l.mode === "r") || C.buys.some(l => l.mode === "r" && !(+l.price > 0)) || C.melt.some(l => l.mode === "r" && !(+l.price > 0)))) return toast("قیمت هر گرم را بنویسید", 1);
  if (I.pays.some(p => p.method === "fx" && +p.n > 0 && !(+p.rate > 0))) return toast("قیمت خرید یا فروش ارز را بنویسید", 1);
  if (I.pays.some(p => p.method === "pct" && +p.pct >= 100)) return toast("درصد باید کمتر از ۱۰۰ باشد", 1);
  for (const p of C.pays) if (p.rcpt) { if (p.rcpt.card && !cardOk(p.rcpt.card)) return toast("شماره کارت درست نیست (۱۶ رقم)", 1); if (p.rcpt.nid && !nidOk(p.rcpt.nid)) return toast("کد ملی صاحب کارت درست نیست", 1); }
  for (const l of I.recv) if (recvLines(l).length && !l.productId && l.code && DB.all("products").some(p => p.code === l.code)) return toast(`کد ${faDigits(l.code)} قبلاً هست؛ یا خالی بگذارید یا از «به کدام کالا اضافه شود» انتخابش کنید`, 1);
  // goods received become stock: a new product with its own code, or a new model of an existing one; the wage paid is kept
  let code = DB.all("products").reduce((m, p) => Math.max(m, +p.code || 0), 100);
  const recvItems = [];
  for (const l of I.recv) { const L = recvLines(l); if (!L.length) continue; l.grp = l.grp || DB.newId();
    let p = l.productId && DB.get("products", l.productId);
    if (!p) p = DB.save("products", { code: l.code || String(++code), name: l.desc || catName(l.cat) || "کالا", cat: l.cat || "", karat: +l.karat || 18, wage: shop().wage || "", costWage: l.wt === "r" ? "" : +l.wage || "", wt: l.wt || "", costRial: l.wt === "r" ? +l.wageRial || "" : "", supplierId: l.ret ? "" : I.partyId, minQty: 0, variants: [] });
    for (const x of L) { const each = g3(x.weight / x.qty);
      let va = (p.variants || []).find(v => (v.size || "") === x.size && Math.abs((+v.weight || 0) - each) < 0.0005);
      if (!va) { va = { id: DB.newId(), size: x.size, weight: each, open: 0 }; p = DB.save("products", { ...p, variants: [...(p.variants || []), va] }); }
      recvItems.push({ ...x, productId: p.id, variantId: va.id, grp: l.grp, code: undefined, dir: "in" }); }
    if (l.wt === "r" && +l.wageRial && !l.ret) p = DB.save("products", { ...p, wt: "r", costRial: +l.wageRial });
    else if (+l.wage && !l.ret) p = DB.save("products", { ...p, costWage: +l.wage }); }
  const no = I.no || (old ? old.no : nextNo(I.day));
  const items = I.sale.map(l => ({ ...l, dir: saleDir(l), ret: l.ret ? 1 : undefined })).filter(l => +l.weight > 0).concat(recvItems.map(l => ({ ...l, ret: l.ret ? 1 : undefined })));
  const clean = a => a.filter(l => +l.weight > 0 || +l.n > 0 || +l.amount > 0);
  const trade = I.trade.filter(l => tradeCalc(l, I.price).amount > 0).map(l => { const x = { ...l }; delete x.auto; if (x.u) { delete x.weight; delete x.amt; delete x.basis; } else if (x.basis === "a") delete x.weight; else delete x.amt; return x; });
  const rec = DB.save("invoices", { ...(old || {}), id: old && old.id, no, c: (old && old.c) || Date.now(), partyId: I.partyId, day: I.day, price: I.price, tax: I.tax, seller: I.seller, discount: I.discount, note: I.note,
    kind: I.kind, doc: I.kind === "g" ? I.doc : undefined, time: I.time || undefined, due: I.due || undefined, deliv: I.deliv || undefined, discG: +I.discG || undefined,
    items, buys: clean(I.buys), melt: clean(I.melt).map(l => l.type === "sh" ? { ...l, purity: 750 } : l), trade, misc: clean(I.misc), fx: clean(I.fx), pays: I.pays.map(p => p.method === "fx" ? { ...p, amount: r0((+p.n || 0) * (+p.rate || 0)) } : p).filter(p => p.method === "pct" ? +p.pct > 0 && +p.pct < 100 : +p.amount > 0), by: (old && old.by) || me().id, editedBy: old ? me().id : undefined, lines: undefined, type: undefined }); // FI A: the first maker stays
  S.inv = null; toast("ذخیره شد"); go("#/inv/" + rec.id);
}
function sectionsView(i, print) {
  const T = (head, rows) => rows.length ? `<table class="items"><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "";
  const H = t => print ? `<h3 class="ph3">${t}</h3>` : `<h2>${t}</h2>`, wrap = (t, html) => html ? (print ? H(t) + html : `<section class="card">${H(t)}<div class="tscroll">${html}</div></section>`) : "";
  const sold = i.items.filter(l => l.dir !== "in" && !l.ret), recv = i.items.filter(l => l.dir === "in" && !l.ret), rets = i.items.filter(l => l.ret), tax = sold.some(l => l.tax);
  // a single customer (owner 2026-12-06): the saved invoice shows each piece's whole price only; wage and profit are typed apart but not shown
  const one = kindOf(DB.get("parties", i.partyId)) === "retail" && sold.every(l => l.mode !== "g");
  return wrap("فروش کالا", one ? T(["#", "شرح", "تعداد", "وزن", "عیار", "مبلغ"], sold.map((l, n) => [fa(n + 1), esc(faDigits(l.desc || catName(l.cat))) + (l.size ? ` <small>سایز ${esc(faDigits(l.size))}</small>` : ""), fa(l.qty), gr(l.weight), fa(l.karat), fa(l.amount) + " ریال"]))
    : T(["#", "شرح", "تعداد", "وزن", "عیار", "اجرت", "سود", tax ? "مالیات" : null, "مبلغ"].filter(Boolean), sold.map((l, n) => [fa(n + 1), esc(faDigits(l.desc || catName(l.cat))) + (l.size ? ` <small>سایز ${esc(faDigits(l.size))}</small>` : ""), fa(l.qty), gr(l.weight), fa(l.karat),
      l.wt === "r" ? `${fa(l.wageR)}<small> ریالی</small>` : l.mode === "g" ? fa(l.wage || 0, 2) + "٪" : `${fa(l.wageR)}<small> (${fa(l.wage || 0, 2)}٪)</small>`, l.mode === "g" || l.wt === "r" ? "—" : `${fa(l.profitR)}<small> (${fa(l.profit || 0, 2)}٪)</small>`, ...(tax ? [fa(l.tax)] : []), l.mode === "g" ? gr(l.totalG) + " گرم" + (l.amount ? " + " + fa(l.amount) + " ریال" : "") : fa(l.amount) + " ریال"])))
    + wrap("دریافت کالا", T(["#", "کد", "شرح", "تعداد", "وزن", "عیار", "اجرت", "جمع"], recv.map((l, n) => { const p = DB.get("products", l.productId) || {}; return [fa(n + 1), esc(faDigits(p.code || "")), esc(l.desc || p.name || "") + (l.size ? ` <small>سایز ${esc(faDigits(l.size))}</small>` : ""), fa(l.qty), gr(l.weight), fa(l.karat), l.wt === "r" ? fa(l.wageR) + " ریال" : fa(l.wage || 0, 2) + "٪", l.mode === "g" ? gr(l.totalG) + " گرم" + (l.amount ? " + " + fa(l.amount) + " ریال" : "") : fa(l.amount) + " ریال"]; })))
    + wrap("مرجوعی", T(["#", "", "شرح", "تعداد", "وزن", "عیار", "مبلغ"], rets.map((l, n) => [fa(n + 1), l.dir === "in" ? "پس آورده" : "پس داده به تأمین‌کننده", esc(faDigits(l.desc || catName(l.cat))) + (l.size ? ` <small>سایز ${esc(faDigits(l.size))}</small>` : ""), fa(l.qty), gr(l.weight), fa(l.karat), l.mode === "g" ? gr(l.totalG) + " گرم" : fa(l.amount) + " ریال"])))
    + wrap("خرید از مشتری", T(["#", "شرح", "وزن", "عیار", "۷۵۰", "مبلغ"], i.buys.map((l, n) => [fa(n + 1), esc(l.desc || "طلا"), gr(l.weight), fa(l.karat), gr(l.w750), l.mode === "g" ? "به حساب گرمی" : `${fa(l.amount)} ریال <small>(${fa(l.price)})</small>`])))
    + wrap("آبشده", T(["#", "", "وزن", "عیار", "آزمایشگاه / انگ", "۷۵۰", i.melt.some(l => l.mode === "r") ? "مبلغ" : null].filter(Boolean), i.melt.map((l, n) => [fa(n + 1), l.mode === "r" ? (l.dir === "in" ? "خرید" : "فروش") : (GXT[l.type || "ab"]) + " · " + (l.dir === "in" ? "دریافتی" : "پرداختی"), gr(l.weight), fa(l.type === "sh" ? 750 : l.purity || 750), esc(l.labName || "") + (l.ang ? " · انگ " + esc(faDigits(l.ang)) : "") + (l.note ? " " + esc(l.note) : ""), gr(l.w750),
      ...(i.melt.some(x => x.mode === "r") ? [l.mode === "r" ? `${fa(l.amount)} ریال <small>(${fa(l.gram)})</small>` : "به حساب گرمی"] : [])])))
    + wrap("خرید و فروش طلا", T(["#", "معامله", "کالا", "وزن ۷۵۰ / تعداد", "قیمت", "مبلغ", "توضیحات"], (i.trade || []).map((l, n) => [fa(n + 1), TDIR[l.dir] || "", TU[l.u || ""], l.u ? fa(l.n) + " عدد" : gr(l.w750) + " گرم", fa(l.gram), fa(l.amount) + " ریال", esc(l.note || "")])))
    + wrap("متفرقه", T(["#", "", "شرح", "وزن", "عیار", "۷۵۰"], i.misc.map((l, n) => { const c = meltCalc({ ...l, purity: lab(l.karat) }); return [fa(n + 1), l.dir === "in" ? "دریافت" : "پرداخت", esc(l.desc || ""), gr(l.weight), fa(l.karat), gr(c.w750)]; })))
    + wrap("ارز و سکه", T(["#", "", "ارز یا سکه", "تعداد / مبلغ"], i.fx.map((l, n) => [fa(n + 1), l.dir === "in" ? "دریافت" : "پرداخت", fxName(l.cur), fxFmt(l.cur, l.n)])))
    + wrap("درصدها", T(["#", "", "از", "درصد", "مقدار"], (i.pcts || []).map((p, n) => [fa(n + 1), p.dir === "out" ? "پرداختی" : "دریافتی", p.u === "g" ? "جمع گرمی" : "جمع ریالی", fa(p.pct, 2) + "٪", p.u === "g" ? gr(p.grams) + " گرم" : fa(p.amount) + " ریال"])))
    + wrap("دریافت و پرداخت پول", T(["#", "", "روش", "مبلغ (ریال)", "رسید"], i.pays.concat(i.accR ? [{ method: "pl", dir: i.accR < 0 ? "out" : "in", amount: Math.abs(i.accR) }] : []).map((p, n) => [fa(n + 1), p.method === "pl" ? (p.dir === "out" ? "زیان" : "سود") : p.dir === "out" ? "پرداخت" : "دریافت", PAYX[p.method] || "", fa(p.amount),
      p.method === "fx" ? `${fxFmt(p.cur, p.n)} ${fxName(p.cur)} × ${fa(p.rate)}` : p.rcpt ? [p.rcpt.no && "رسید " + faDigits(p.rcpt.no), p.rcpt.card && "کارت " + faDigits(p.rcpt.card.replace(/(\d{4})(?=\d)/g, "$1-")), esc(p.rcpt.name || ""), p.rcpt.nid && "کد ملی " + faDigits(p.rcpt.nid)].filter(Boolean).join(" · ") : ""])));
}
function invView(id) {
  const raw = DB.get("invoices", id); if (!raw) return go("#/invoices");
  const i = invCalc(raw), P = DB.get("parties", i.partyId), before = P ? balance(P.id, DB.all("invoices"), DB.all("payments"), P, raw) : { r: 0, g: 0, fx: {} }, after = addBal({ ...before, fx: { ...before.fx } }, i);
  shell(`فاکتور ${faDigits(i.no)}`, `<section class="card"><div class="kv"><span>طرف‌حساب</span><a href="#/party/${i.partyId}">${esc(partyName(i.partyId))}</a></div>
    <div class="kv"><span>تاریخ</span><b>${dstr(i.day)}${i.time ? " · ساعت " + esc(faDigits(i.time)) : ""}</b></div>${i.due ? `<div class="kv"><span>سررسید</span><b>${esc(faDigits(i.due))}</b></div>` : ""}<div class="kv"><span>نوع</span><b>${i.kind === "g" ? "عمده (گرمی)" + (i.doc === "rc" ? " · سند دریافتی" : " · سند پرداختی") : "خرده‌فروشی"}</b></div>${i.price ? `<div class="kv"><span>قیمت هر گرم ۱۸</span><b>${money(i.price)}</b></div><div class="kv"><span>قیمت مثقال ۱۸</span><b>${money(r0(i.price * MITHQAL))}</b></div>` : ""}${i.discG ? `<div class="kv"><span>تخفیف (گرم)</span><b>${gr(i.discG)} گرم</b></div>` : ""}${i.deliv ? `<div class="kv"><span>تحویل کالا</span><b>${DELIV[i.deliv] || ""}</b></div>` : ""}${i.note ? `<div class="kv"><span>توضیحات</span><b>${esc(i.note)}</b></div>` : ""}</section>
    ${sectionsView(i)}
    ${(b => b ? `<section class="card">${b}</section>` : "")(boughtHTML(i, "kv"))}
    <section class="card"><div class="kv big"><span>این فاکتور</span><b>${effectHTML({ r: i.r, g: i.g, fx: i.fxd })}</b></div><div class="kv"><span>مانده قبلی</span><b>${effectHTML(before)}</b></div><div class="kv big"><span>مانده نهایی</span><b>${effectHTML(after)}</b></div></section>
    <div class="actions"><a class="btn pri" href="#/print/inv/${i.id}">چاپ / PDF</a>${isOwner() ? `<a class="btn" href="#/inv/${i.id}/edit">ویرایش</a><a class="btn ghost" href="#/hist/invoices/${i.id}">تاریخچه</a>` : ""}</div>`, { back: 1 });
}

// ---------- printing (letterhead with stamp and signature; the person who made it is never printed) ----------
/* ---------- printing on the shop's own A5 paper (owner, 2026-11-30): its header and footer are already printed there, so
   nothing of a letterhead or logo is printed; the invoice flows in the part of the sheet they leave free and goes on to a
   second sheet with the same margins when it is long. The free part is set in «تنظیمات چاپ» (millimetres). ---------- */
// colour or black-and-white (owner, 2026-12-02: often only a black-and-white printer is at hand); remembered on this device
const PBW = () => lsGet("vellor.print") === "bw";
const PM = () => { const s = shop(); return { top: s.mTop ?? 40, bottom: s.mBottom ?? 60, side: s.mSide ?? 10 }; };
function printInv(id) {
  const raw = DB.get("invoices", id); if (!raw) return go("#/invoices");
  const i = invCalc(raw), p = DB.get("parties", i.partyId) || {}, before = balance(i.partyId, DB.all("invoices"), DB.all("payments"), p, raw), after = addBal({ ...before, fx: { ...before.fx } }, i);
  printShell(`<div class="pt-head"><b>فاکتور</b><span>شماره ${faDigits(i.no)}</span><span>تاریخ ${dstr(i.day)}</span></div>
    <div class="who"><span>خریدار: <b>${esc(p.name || "")}</b></span>${p.phone ? `<span>تلفن: ${faDigits(p.phone)}</span>` : ""}${p.nid ? `<span>کد ملی: ${faDigits(p.nid)}</span>` : ""}</div>
    ${sectionsView(i, 1)}
    <div class="sum"><div class="pays">${i.price ? `<div>قیمت روز طلا (هر گرم ۱۸ عیار): ${fa(i.price)} ریال</div>` : ""}${i.disc ? `<div>تخفیف: ${fa(i.disc)} ریال</div>` : ""}${i.note ? `<div>توضیحات: ${esc(i.note)}</div>` : ""}</div>
      <div class="nums"><div><span>مانده قبلی</span><b>${balTxt(before)}</b></div><div class="g"><span>این فاکتور</span><b>${balTxt({ r: i.r, g: i.g, fx: i.fxd })}</b></div><div class="g"><span>مانده نهایی</span><b>${balTxt(after)}</b></div></div></div>
`, tail("امضای خریدار"));
}
// the end of every printed document: the shop's terms, its closing line and two small places to sign
function tail(other) { const s = shop();
  return `<div class="pt-tail">${s.terms ? `<div class="terms-h">توضیحات:</div><ol class="terms">${s.terms.split("\n").filter(x => x.trim()).map(x => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}
    ${s.thanks ? `<p class="thanks">${esc(s.thanks)}</p>` : ""}<div class="signs"><div><span>مهر و امضای فروشنده</span></div><div><span>${other}</span></div></div></div>`; }
function printParty(id) {
  const p = DB.get("parties", id); if (!p) return go("#/parties");
  printShell(`<div class="pt-head"><b>صورت‌حساب</b><span>${esc(p.name)}</span><span>${dstr(day())}</span></div>${ledgerHTML(p, 1)}`, tail("امضای طرف‌حساب"));
}
const balTxt = b => effectHTML(b).replace(/<br>/g, " · ");
function printShell(html, tailHTML = "") {
  const m = PM();
  // the page margins are the letterhead's own: the browser keeps them on every sheet, the second one too
  main().innerHTML = `<style id="pagecss">@media print { @page { size: A5 portrait; margin: ${m.top}mm ${m.side}mm ${m.bottom}mm ${m.side}mm; } }</style>
    <div class="noprint bar"><button class="btn" data-act="back">بازگشت</button><button class="btn pri" data-act="print">چاپ روی سربرگ (A5)</button></div>
    <div class="noprint pmode"><div class="seg" role="group" aria-label="نوع چاپ">${[["c", "رنگی"], ["bw", "سیاه‌سفید"]].map(([k, t]) => `<button type="button" data-act="pmode" data-m="${k}" class="${PBW() === (k === "bw") ? "on" : ""}" aria-pressed="${PBW() === (k === "bw")}">${t}</button>`).join("")}</div></div>
    <p class="noprint note fnote">قسمت هاشورخورده جای سربرگ چاپ‌شده‌ی مغازه است و چیزی آن‌جا چاپ نمی‌شود. اندازه‌اش در «تنظیمات چاپ» است.</p>
    <div id="pages"></div>
    <article class="paper measure" aria-hidden="true" style="--mt:${m.top}mm;--mb:${m.bottom}mm;--ms:${m.side}mm"><div class="paper-in"><div class="fit">${html}</div><div class="tailm">${tailHTML}</div></div></article>`;
  paginate(tailHTML);
}
/* every printed sheet keeps the shop's terms and the two signature places at its bottom (owner 2026-12-06: «بخش توضیحات و
   قسمت امضا باید قفل بشه… روی همه صفحه‌ها باشه»): the body is laid into sheets as tall as the space between the letterhead's
   header and footer less the tail; a long table goes on to the next sheet with its heading row again */
function paginate(tailHTML) {
  const M = $(".measure .fit"), T = $(".measure .tailm"), m = PM(); if (!M) return;
  const probe = document.createElement("div"); probe.style.cssText = "height:100mm;width:1px"; M.append(probe); const mm = probe.offsetHeight / 100; probe.remove();
  const H = el => { const c = getComputedStyle(el); return el.offsetHeight + (parseFloat(c.marginTop) || 0) + (parseFloat(c.marginBottom) || 0); };
  const room = (210 - m.top - m.bottom - 2) * mm - H(T.firstElementChild || T) - 4 * mm;
  // one sheet if it fits at 75 % or more; else sheets at 80 %
  const total = [...M.children].reduce((a, e) => a + H(e), 0), z = total <= room ? 1 : room / total >= 0.75 ? room / total * 0.99 : 0.8, cap = room / z;
  const pages = [[]]; let used = 0;
  const put = (el, h) => { pages[pages.length - 1].push(el); used += h; }, next = () => { pages.push([]); used = 0; };
  const kids = [...M.children];
  for (let k = 0; k < kids.length; k++) {
    const el = kids[k];
    if (el.tagName === "TABLE" && el.tBodies[0]) {
      const head = el.tHead ? H(el.tHead) : 0, rows = [...el.tBodies[0].rows];
      let cur = null, curH = 0;
      const fresh = () => { cur = el.cloneNode(false); if (el.tHead) cur.append(el.tHead.cloneNode(true)); cur.append(document.createElement("tbody")); curH = head; };
      fresh();
      for (const r of rows) { const rh = r.offsetHeight;
        if (used + curH + rh > cap && (cur.tBodies[0].rows.length || used > 0)) { if (cur.tBodies[0].rows.length) put(cur, curH); next(); fresh(); }
        cur.tBodies[0].append(r.cloneNode(true)); curH += rh; }
      put(cur, curH); continue;
    }
    let h = H(el);
    // a section title stays with the first row of its table
    if (el.matches("h3") && kids[k + 1] && kids[k + 1].tagName === "TABLE") { const t = kids[k + 1]; h += (t.tHead ? H(t.tHead) : 0) + ((t.tBodies[0] && t.tBodies[0].rows[0]) ? t.tBodies[0].rows[0].offsetHeight : 0); }
    if (used + h > cap && used > 0) next();
    put(el, H(el));
  }
  const n = pages.length, bw = PBW() ? " bw" : "";
  $("#pages").innerHTML = pages.map((_, i) => `<article class="paper pg${bw}" style="--mt:${m.top}mm;--mb:${m.bottom}mm;--ms:${m.side}mm;--ph:${210 - m.top - m.bottom}mm"><div class="paper-in"><div class="pgc" style="zoom:${z.toFixed(3)}">${n > 1 ? `<div class="pgno">صفحه ${fa(i + 1)} از ${fa(n)}</div>` : ""}</div>${tailHTML}</div></article>`).join("");
  $$("#pages .pgc").forEach((c, i) => c.append(...pages[i].map(x => x.isConnected ? x.cloneNode(true) : x)));
  $(".measure").remove();
}


// ---------- parties ----------
// what a party has bought in all (rial sales on their invoices)
const bought = id => DB.all("invoices").filter(i => i.partyId === id).reduce((a, i) => a + invCalc(i).saleR, 0);
const PSORT = { az: "الفبا (الف تا ی)", za: "الفبا (ی تا الف)", new: "تازه‌ترین", old: "قدیمی‌ترین", dr: "بیشترین بدهکار (ریالی)", cr: "بیشترین بستانکار (ریالی)", big: "بیشترین مانده ریالی", grams: "بیشترین مانده گرمی", buy: "بیشترین خرید" };
function partiesView() {
  const inv = DB.all("invoices"), pay = DB.all("payments"), q = (S.pq || "").trim(), f = S.pf || "all", k = S.pk || "all";
  const L = DB.all("parties").map(p => ({ p, b: balance(p.id, inv, pay, p), buy: S.ps === "buy" ? bought(p.id) : 0 }))
    .filter(({ p, b }) => (!q || (p.name + " " + (p.phone || "") + " " + (p.nid || "")).includes(latin(q)) || p.name.includes(q)) && (k === "all" || (k === "vip" ? !!p.vip : kindOf(p) === k))
      && (f === "all" || (f === "dr" ? b.r > 0 || b.g > 0.0005 : f === "cr" ? b.r < 0 || b.g < -0.0005 : !b.r && Math.abs(b.g) < 0.0005)))
    .sort((a, b) => ({ new: () => b.p.u - a.p.u, old: () => a.p.u - b.p.u, big: () => Math.abs(b.b.r) - Math.abs(a.b.r), dr: () => b.b.r - a.b.r, cr: () => a.b.r - b.b.r, grams: () => Math.abs(b.b.g) - Math.abs(a.b.g), buy: () => b.buy - a.buy,
      za: () => b.p.name.localeCompare(a.p.name, "fa") }[S.ps] || (() => a.p.name.localeCompare(b.p.name, "fa")))());
  shell("طرف‌حساب‌ها", `<div class="filters"><input id="pq" type="search" placeholder="نام، تلفن یا کد ملی" value="${esc(q)}">
    <div class="seg">${[["all", "همه"], ["vip", "VIP"], ["retail", "مشتری تک"], ["colleague", "همکار"], ["supplier", "تأمین‌کننده"]].map(([x, t]) => `<button data-act="pkind" data-k="${x}" class="${k === x ? "on" : ""}">${t}</button>`).join("")}</div>
    <div class="seg">${[["all", "همه"], ["dr", "بدهکار"], ["cr", "بستانکار"], ["zero", "تسویه"]].map(([x, t]) => `<button data-act="pfilt" data-k="${x}" class="${f === x ? "on" : ""}">${t}</button>`).join("")}</div>
    <label class="f sortf"><span>ترتیب</span><select id="ps" aria-label="ترتیب">${Object.entries(PSORT).map(([x, l]) => `<option value="${x}"${(S.ps || "az") === x ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
    <div class="quick"><a class="btn" href="#/party/new/edit">+ طرف‌حساب جدید</a></div>
    ${L.length ? `<div class="list">${L.map(({ p, b }) => `<a class="row" href="#/party/${p.id}"><span class="t">${esc(p.name)}${p.vip ? `<em class="tag vip">VIP</em>` : ""}<em class="tag">${KIND[kindOf(p)]}</em></span><span class="s">${esc(faDigits(p.phone || ""))}${k === "vip" ? " · خرید کل " + fa(bought(p.id)) + " ریال" : ""}</span><span class="v">${balParts(b)}</span></a>`).join("")}</div>` : `<p class="empty">طرف‌حسابی پیدا نشد.</p>`}`);
  const pq = $("#pq"); pq.oninput = () => { S.pq = pq.value; const c = pq.selectionStart; partiesView(); const n = $("#pq"); n.focus(); n.setSelectionRange(c, c); };
  $("#ps").onchange = e => { S.ps = e.target.value; partiesView(); };
}
function statement(id) {
  const rows = [];
  for (const raw of DB.all("invoices")) if (raw.partyId === id) { const i = invCalc(raw); rows.push({ day: i.day, u: i.c || i.u, t: `فاکتور ${i.no}`, r: i.r, g: i.g, fxd: i.fxd, href: "#/inv/" + i.id }); }
  for (const p of DB.all("payments")) if (p.partyId === id) { const s = p.dir === "in" ? -1 : 1, fxu = FX[p.unit];
    rows.push({ day: p.day, u: p.u, t: (p.dir === "in" ? "دریافت" : "پرداخت") + (p.unit === "g" ? " طلا" : fxu ? " " + fxu.n : " · " + (PAY[p.method || "cash"] || "")) + (p.note ? " · " + p.note : ""), r: !p.unit || p.unit === "r" ? s * r0(p.amount) : 0, g: p.unit === "g" ? s * (+p.amount || 0) : 0, fxd: fxu ? { [p.unit]: s * (+p.amount || 0) } : {}, href: "#/pay/" + p.id }); }
  return rows.sort((a, b) => a.day - b.day || a.u - b.u);
}
/* a party's account the way a ledger keeps it (owner 2026-12-06: «مثل دفتر»): a summary of the gram account and the rial
   account side by side, then each account on its own in date order: date, what, debit, credit and the balance after it */
const bword = (v, u) => Math.abs(v) < (u === "g" ? 0.0005 : 1) ? "تسویه" : v > 0 ? "بدهکار" : "بستانکار";
const amtU = (v, u) => u === "g" ? gr(Math.abs(v)) : fa(Math.abs(v));
function ledgerHTML(p, print) {
  const rows = statement(p.id), b = balance(p.id, DB.all("invoices"), DB.all("payments"), p), tp = todayPrice(), U = { g: "حساب گرمی (گرم)", r: "حساب ریالی (ریال)" };
  const open = { r: r0(p.openR), g: g3(p.openG) }, sum = (u, s) => rows.reduce((a, x) => a + (s > 0 ? Math.max(0, x[u]) : Math.min(0, x[u])), 0);
  const cell = (v, u) => `${amtU(v, u)} <small>${bword(v, u)}</small>`;
  const sumT = `<table class="items ledger"><thead><tr><th></th><th>${U.g}</th><th>${U.r}</th></tr></thead><tbody>
    <tr><td>مانده اول دوره</td><td>${cell(open.g, "g")}</td><td>${cell(open.r, "r")}</td></tr>
    <tr><td>جمع بدهکار</td><td>${gr(sum("g", 1))}</td><td>${fa(sum("r", 1))}</td></tr><tr><td>جمع بستانکار</td><td>${gr(-sum("g", -1))}</td><td>${fa(-sum("r", -1))}</td></tr>
    <tr class="tot"><td>مانده نهایی</td><td>${cell(b.g, "g")}</td><td>${cell(b.r, "r")}</td></tr></tbody></table>
    ${tp && (Math.abs(b.g) >= 0.0005) ? `<p class="note">مانده کل به ریال (طلا به قیمت امروز ${fa(tp)}): <b>${cell(b.r + r0(b.g * tp), "r")}</b></p>` : ""}`;
  const acct = u => { let run = open[u]; const L = rows.filter(x => Math.abs(x[u]) >= (u === "g" ? 0.0005 : 1)); if (!L.length && !run) return "";
    const tr = L.map(x => { run = u === "g" ? g3(run + x[u]) : run + x[u]; const t = esc(faDigits(x.t));
      return `<tr><td>${dstr(x.day)}</td><td>${print ? t : `<a href="${x.href}">${t}</a>`}</td><td>${x[u] > 0 ? amtU(x[u], u) : ""}</td><td>${x[u] < 0 ? amtU(x[u], u) : ""}</td><td>${cell(run, u)}</td></tr>`; }).join("");
    return `<h3 class="${print ? "ph3" : ""}">${U[u]}</h3><div class="tscroll"><table class="items ledger"><thead><tr><th>تاریخ</th><th>شرح</th><th>بدهکار</th><th>بستانکار</th><th>مانده</th></tr></thead><tbody>
      ${run !== undefined && (open[u]) ? `<tr><td></td><td>مانده اول دوره</td><td></td><td></td><td>${cell(open[u], u)}</td></tr>` : ""}${tr}</tbody></table></div>`; };
  const fxRows = rows.filter(x => Object.keys(x.fxd || {}).length);
  const fx = fxRows.length ? `<h3 class="${print ? "ph3" : ""}">ارز و سکه</h3><div class="tscroll"><table class="items ledger"><thead><tr><th>تاریخ</th><th>شرح</th><th>مقدار</th></tr></thead><tbody>${fxRows.map(x => `<tr><td>${dstr(x.day)}</td><td>${esc(faDigits(x.t))}</td><td>${Object.entries(x.fxd).map(([c, v]) => `${fxFmt(c, Math.abs(v))} ${fxName(c)} ${v > 0 ? "بدهکار" : "بستانکار"}`).join("، ")}</td></tr>`).join("")}</tbody></table></div>` : "";
  const note = `<p class="note">بدهکار یعنی ${esc(p.name)} به مغازه بدهکار است؛ بستانکار یعنی مغازه به او بدهکار است.</p>`;
  if (print) return `<h3 class="ph3">خلاصه حساب</h3>${sumT}${acct("g")}${acct("r")}${fx}${note}`;
  return `<section class="card"><h2>خلاصه حساب</h2><div class="tscroll">${sumT}</div></section>${rows.length || open.r || open.g ? `<section class="card"><h2>دفتر حساب</h2>${acct("g")}${acct("r")}${fx}${note}</section>` : `<section class="card"><p class="empty">هنوز سندی ندارد.</p></section>`}`;
}
function partyView(id) {
  const p = DB.get("parties", id); if (!p) return go("#/parties");
  const b = balance(id, DB.all("invoices"), DB.all("payments"), p);
  shell(p.name, `<section class="card"><div class="balrow">${balParts(b)}</div><div class="kv"><span>نوع</span><b>${KIND[kindOf(p)]}${p.vip ? ` <em class="tag vip">VIP</em>` : ""}</b></div>
    ${p.phone ? `<div class="kv"><span>تلفن</span><a href="tel:${esc(digits(p.phone))}">${esc(faDigits(p.phone))}</a></div>` : ""}${p.nid ? `<div class="kv"><span>کد ملی</span><b>${faDigits(p.nid)}</b></div>` : ""}${p.address ? `<div class="kv"><span>نشانی</span><b>${esc(p.address)}</b></div>` : ""}${p.note ? `<div class="kv"><span>یادداشت</span><b>${esc(p.note)}</b></div>` : ""}
    ${p.idPhoto ? `<figure class="ph idcard"><img data-photo="${esc(p.idPhoto)}" alt="تصویر کارت ملی"><figcaption>کارت ملی</figcaption></figure>` : `<p class="note">تصویر کارت ملی ندارد.</p>`}</section>
    <div class="quick"><a class="btn pri" href="#/inv/new?party=${id}">+ فاکتور</a><a class="btn" href="#/party/${id}/edit">ویرایش</a><a class="btn" href="#/print/party/${id}">چاپ صورت‌حساب</a>${isOwner() ? `<a class="btn ghost" href="#/hist/parties/${id}">تاریخچه</a>` : ""}</div>
    ${ledgerHTML(p, 0)}${partyInvsHTML(id)}`, { back: 1 });
}
/* every invoice of this party, of every kind (owner v63 #10: «فاکتورها در طرف‌حساب‌ها نمایش داده نمی‌شوند یا ناقص است»):
   the ledger above shows only rows that moved a balance, so a settled or currency-only invoice was missing there */
function partyInvsHTML(id) {
  const L = DB.all("invoices").filter(i => i.partyId === id).sort((a, b) => b.day - a.day || b.u - a.u);
  return `<section class="card pinvs"><h2>فاکتورها <small>${fa(L.length)}</small></h2>${L.length ? `<div class="list">${L.map(invRow).join("")}</div>` : `<p class="empty">هنوز فاکتوری برای این طرف‌حساب ثبت نشده.</p>`}</section>`;
}
function partyForm(id, params) {
  const old = id !== "new" ? DB.get("parties", id) : null, p = old || { name: params.get("name") || "" };
  if (S.pfFor !== id) { S.pfFor = id; S.idPhoto = p.idPhoto || ""; }
  const fxOpen = (old && old.openFx) || {};
  shell(old ? "ویرایش طرف‌حساب" : "طرف‌حساب جدید", `<form id="pfm" class="stack" autocomplete="off"><section class="card"><div class="grid">
    ${field("نام و نام خانوادگی", "name", p.name, { wide: 1, req: 1 })}${select("نوع", "kind", KIND, kindOf(p))}<label class="chk wide"><input type="checkbox" name="vip"${p.vip ? " checked" : ""}> مشتری VIP</label>${field("موبایل", "phone", faDigits(p.phone || ""), { tel: 1 })}${field("کد ملی", "nid", faDigits(p.nid || ""), { tel: 1 })}
    ${field("نشانی", "address", p.address, { wide: 1 })}${field("یادداشت", "note", p.note, { wide: 1 })}</div><p class="note">نوع (مشتری تک یا همکار) فقط برای خود شماست و روی فاکتور نمی‌آید؛ ردیف‌های فاکتور همکار پیش‌فرض گرمی است.</p></section>
    <section class="card"><h2>تصویر کارت ملی</h2><div id="idb">${idBox()}</div>
      <div class="quick"><button type="button" class="btn" data-act="cam">عکس با دوربین</button><input type="file" accept="image/*" capture="environment" id="idf" hidden><label class="btn ghost"><input type="file" accept="image/*" id="idg" hidden>از گالری</label>${S.idPhoto ? `<button type="button" class="btn ghost" data-act="rmid">حذف عکس</button>` : ""}</div></section>
    ${isOwner() ? `<section class="card"><h2>مانده از قبل</h2><p class="note">اگر از قبل با این شخص حساب دارید. بدهکار یعنی او به مغازه بدهکار است.</p><div class="grid">
      ${field("مانده ریالی", "openR", old && old.openR ? fa(Math.abs(old.openR)) : "", { num: 1 }).replace('class="num"', 'class="num money"')}${select("", "openRt", { dr: "بدهکار", cr: "بستانکار" }, old && old.openR < 0 ? "cr" : "dr")}
      ${field("مانده گرمی (۷۵۰)", "openG", old && old.openG ? faDigits(Math.abs(old.openG)) : "", { num: 1 })}${select("", "openGt", { dr: "بدهکار", cr: "بستانکار" }, old && old.openG < 0 ? "cr" : "dr")}
      ${select("مانده ارز یا سکه", "openFxK", Object.fromEntries([["", "—"]].concat(Object.entries(FX).map(([k, v]) => [k, v.n]))), Object.keys(fxOpen)[0] || "")}${field("مقدار", "openFxN", Object.values(fxOpen)[0] ? faDigits(Math.abs(Object.values(fxOpen)[0])) : "", { num: 1 })}${select("", "openFxT", { dr: "بدهکار", cr: "بستانکار" }, Object.values(fxOpen)[0] < 0 ? "cr" : "dr")}</div></section>` : ""}
    <div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old && isOwner() ? `<button type="button" class="btn danger" data-act="delparty" data-id="${old.id}">حذف</button>` : ""}</div></form>`, { back: 1, noNav: 1 });
  const f = $("#pfm");
  for (const inp of [$("#idf"), $("#idg")]) inp.onchange = () => { const fl = inp.files[0]; if (fl) useIdPhoto(fl); };
  f.onsubmit = e => { e.preventDefault(); const name = f.name.value.trim(), nid = digits(f.nid.value), phone = digits(f.phone.value);
    if (!name) return toast("نام را بنویسید", 1);
    if (nid && !nidOk(nid)) return toast("کد ملی درست نیست", 1);
    if (phone && !/^0?9\d{9}$|^0\d{10}$/.test(phone)) return toast("شماره تلفن درست نیست", 1);
    const dup = nid && DB.all("parties").find(x => x.nid === nid && x.id !== (old && old.id)); if (dup) return toast(`این کد ملی برای «${dup.name}» ثبت شده`, 1);
    const sg = (v, t) => (t === "cr" ? -1 : 1) * num(v);
    const open = f.openR ? { openR: r0(sg(f.openR.value, f.openRt.value)), openG: g3(sg(f.openG.value, f.openGt.value)), openFx: f.openFxK.value && num(f.openFxN.value) ? { [f.openFxK.value]: sg(f.openFxN.value, f.openFxT.value) } : {} } : {};
    const rec = DB.save("parties", { ...(old || {}), name, kind: f.kind.value, vip: f.vip.checked, phone, nid, address: f.address.value.trim(), note: f.note.value.trim(), idPhoto: S.idPhoto || "", ...open });
    S.pfFor = null; toast("ذخیره شد");
    if (S.inv && S.pickReturn) { S.inv.partyId = rec.id; const h = S.pickReturn; S.pickReturn = null; go(h); } else go("#/party/" + rec.id); };
  hydratePhotos(f);
}
async function useIdPhoto(fl) {
  $("#idb").innerHTML = `<p class="note">در حال آماده‌سازی عکس…</p>`;
  try { S.idPhoto = await DB.addPhoto(fl); $("#idb").innerHTML = idBox(); hydratePhotos($("#idb")); } catch { $("#idb").innerHTML = idBox(); toast("عکس باز نشد", 1); }
}
/* the camera (owner, 2026-11-29: on the computer «عکس با دوربین» opened the gallery: desktop browsers ignore the file input's
   camera hint). A phone opens its own camera app; a computer gets a live webcam picture and a shutter button here. */
async function openCamera() {
  const phone = matchMedia("(pointer: coarse)").matches;
  if (phone || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return $("#idf").click();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
  catch (e) { toast(e && e.name === "NotAllowedError" ? "اجازه‌ی دوربین داده نشد؛ از نوار آدرس مرورگر اجازه بدهید" : "دوربینی پیدا نشد؛ از «از گالری» استفاده کنید", 1); return; }
  const d = document.createElement("dialog"); d.className = "cam-dlg";
  d.innerHTML = `<div class="cam"><video autoplay playsinline muted></video><div class="cam-frame" aria-hidden="true"></div></div>
    <p class="note">کارت ملی را داخل کادر بگیرید.</p><div class="actions"><button type="button" class="btn pri" data-c="shot">گرفتن عکس</button><button type="button" class="btn ghost" data-c="x">بستن</button></div>`;
  document.body.append(d); const v = $("video", d); v.srcObject = stream; d.showModal();
  const stop = () => { stream.getTracks().forEach(t => t.stop()); d.close(); };
  d.onclose = () => { stream.getTracks().forEach(t => t.stop()); d.remove(); };
  d.onclick = async e => { const c = e.target.closest("[data-c]"); if (!c) return; if (c.dataset.c === "x") return stop();
    const cv = document.createElement("canvas"); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext("2d").drawImage(v, 0, 0);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.92)); stop(); if (blob) useIdPhoto(new File([blob], "id.jpg", { type: "image/jpeg" })); };
}
const idBox = () => S.idPhoto ? `<figure class="ph idcard"><img data-photo="${esc(S.idPhoto)}" alt="تصویر کارت ملی"></figure>` : `<p class="note">هنوز عکسی گرفته نشده.</p>`;

// ---------- no payment without an invoice (owner, 2026-11-29: «همش باید تو یه قالب باشه»): money, gold and currencies all
// go in the invoice's own rows. A payment saved before this becomes an invoice of its own, once, on a manager's device. ----------
function movePayments() {
  const L = DB.all("payments"); if (!L.length || !isOwner()) return;
  let no = DB.all("invoices").reduce((m, i) => Math.max(m, +i.no || 0), 1000);
  for (const p of L) { const who = (DB.get("users", p.by) || me()).name, row = { dir: p.dir === "out" ? "out" : "in" };
    const inv = { no: String(++no), c: Date.parse(p.ts || "") || p.u || Date.now(), partyId: p.partyId, day: p.day, price: priceOn(DB.all("prices"), p.day), tax: 0, seller: who, discount: 0, note: p.note || "", items: [], buys: [], melt: [], misc: [], fx: [], pays: [], by: p.by };
    if (p.unit === "g") inv.melt.push({ ...row, weight: +p.amount, purity: 750, note: p.note || "" });
    else if (FX[p.unit]) inv.fx.push({ ...row, cur: p.unit, n: +p.amount });
    else inv.pays.push({ ...row, method: p.method || "cash", amount: r0(p.amount), ...(p.rcpt ? { rcpt: p.rcpt } : {}) });
    DB.save("invoices", inv); DB.remove("payments", p.id); }
}

// ---------- stock: pieces with their models, what came in and went out, melt, miscellaneous gold and currencies ----------
function productsView() {
  const PR = DB.all("products"), SK = stock(PR, DB.all("invoices")), H = holdings(DB.all("invoices"), (DB.get("settings", "hold") || {}));
  const q = (S.prq || "").trim(), c = S.pc || "all", low = PR.filter(p => SK[p.id].low);
  const F = PR.filter(p => (c === "all" || (c === "low" ? SK[p.id].low : p.cat === c)) && (!q || (p.code + " " + p.name).includes(latin(q)) || p.name.includes(q))).sort((a, b) => String(a.code).localeCompare(String(b.code), "fa", { numeric: true }));
  const totalQ = PR.reduce((a, p) => a + SK[p.id].qty, 0), totalW = PR.reduce((a, p) => a + SK[p.id].weight, 0);
  shell("موجودی", `<section class="card"><div class="kpis"><div><small>کالا</small><b>${fa(totalQ)} عدد</b><span>${gr(totalW)} گرم</span></div><div><small>آبشده</small><b>${gr(H.melt)} گرم</b><span>عیار ۷۵۰</span></div>
      <div><small>متفرقه</small><b>${gr(H.misc)} گرم</b><span>عیار ۷۵۰${H.oldGold ? ` · از خرید مشتری ${gr(H.oldGold)} گرم` : ""}</span></div></div>
      <p class="note">خرید از مشتری متفرقه حساب می‌شود و به فروش برنمی‌گردد؛ ذوب می‌شود یا با ردیف «متفرقه · پرداختی» به حساب کسی داده می‌شود.</p>
      ${Object.keys(H.fx).filter(k => H.fx[k]).length ? `<div class="fxrow">${Object.entries(H.fx).filter(([, v]) => v).map(([k, v]) => `<span class="chip">${fxFmt(k, v)} ${fxName(k)}</span>`).join("")}</div>` : ""}</section>
    ${low.length ? `<section class="card warnc"><h2>موجودی کم: ${fa(low.length)} کالا باید سفارش داده شود</h2><div class="fxrow">${low.map(p => `<a class="chip" href="#/product/${p.id}">${esc(faDigits(p.code))} ${esc(p.name)}: ${fa(SK[p.id].qty)} عدد</a>`).join("")}</div></section>` : ""}
    <div class="filters one"><input id="prq" type="search" placeholder="کد یا نام" value="${esc(q)}">${isOwner() ? `<a class="btn" href="#/product/new/edit">+ کالا</a><a class="btn ghost" href="#/cats">دسته‌ها</a>` : ""}</div>
    <div class="chips-row">${[["all", "همه"], ...(low.length ? [["low", "کم‌موجود"]] : []), ...cats().map(x => [x.k, x.name])].map(([k, t]) => `<button class="chip${c === k ? " on" : ""}" data-act="pcat" data-k="${k}">${t}</button>`).join("")}</div>
    ${F.length ? `<div class="grid-cards">${F.map(p => `<a class="pcard${SK[p.id].low ? " low" : ""}" href="#/product/${p.id}">${p.photo ? `<figure class="ph"><img data-photo="${esc(p.photo)}" alt=""></figure>` : `<figure class="ph none"><span>${esc(catName(p.cat))}</span></figure>`}<b>${esc(p.name)}</b>
      <span>${esc(faDigits(p.code || ""))} · ${esc(catName(p.cat))}</span><span class="${SK[p.id].qty <= 0 ? "dr" : ""}">${fa(SK[p.id].qty)} عدد · ${gr(SK[p.id].weight)} گرم</span></a>`).join("")}</div>` : `<p class="empty">کالایی نیست.</p>`}`);
  const e = $("#prq"); e.oninput = () => { S.prq = e.value; const cc = e.selectionStart; productsView(); const n = $("#prq"); n.focus(); n.setSelectionRange(cc, cc); };
}
function productView(id) {
  const p = DB.get("products", id); if (!p) return go("#/products");
  const X = stock([p], DB.all("invoices"))[p.id], sup = DB.get("parties", p.supplierId);
  // «فاکتور بزن» (v63 #11b): the main one takes the first model in stock, each model row its own model
  const invFor = vid => `#/inv/new?product=${p.id}${vid ? "&variant=" + encodeURIComponent(vid) : ""}`;
  shell(`${faDigits(p.code)} · ${p.name}`, `<section class="card">${p.photo ? `<figure class="ph"><img data-photo="${esc(p.photo)}" alt=""></figure>` : ""}
    <div class="kv"><span>دسته</span><b>${esc(catName(p.cat))}</b></div><div class="kv"><span>عیار</span><b>${fa(p.karat || 18)}</b></div>
    ${p.wt === "r" ? `<div class="kv"><span>اجرت فروش (ریالی، هر عدد)</span><b>${p.wageRial ? money(p.wageRial) : "—"}</b></div>${isOwner() ? `<div class="kv"><span>اجرت خرید (ریالی، هر عدد)</span><b>${p.costRial ? money(p.costRial) : "—"}</b></div>` : ""}`
      : `<div class="kv"><span>اجرت فروش</span><b>${p.wage !== "" && p.wage != null ? fa(p.wage, 2) + "٪" : "—"}</b></div>${isOwner() ? `<div class="kv"><span>اجرت دریافتی (خرید)</span><b>${p.costWage ? fa(p.costWage, 2) + "٪" : "—"}</b></div>` : ""}`}
    ${sup ? `<div class="kv"><span>تأمین‌کننده</span><a href="#/party/${sup.id}">${esc(sup.name)}</a></div>` : ""}<div class="kv big"><span>موجودی</span><b class="${X.low ? "dr" : ""}">${fa(X.qty)} عدد · ${gr(X.weight)} گرم${X.low ? " · سفارش بدهید" : ""}</b></div>
    ${+p.minQty ? `<div class="kv"><span>حد سفارش</span><b>${fa(p.minQty)} عدد</b></div>` : ""}</section>
    <div class="quick prq"><a class="btn pri" href="${invFor(((p.variants || []).find(v => (X.v[v.id] || 0) > 0) || (p.variants || [])[0] || {}).id)}">فاکتور بزن</a>${isOwner() ? `<a class="btn" href="#/product/${p.id}/edit">ویرایش</a>` : ""}</div>
    <section class="card"><h2>مدل‌ها</h2><div class="list models">${(p.variants || []).map(v => `<div class="row"><span class="t">${v.size ? "سایز " + esc(faDigits(v.size)) : "بدون سایز"}</span><span class="s">${gr(v.weight)} گرم هر عدد · <b class="${(X.v[v.id] || 0) <= 0 ? "dr" : ""}">${fa(X.v[v.id] || 0)} عدد</b></span><span class="btns"><a class="btn sm" href="${invFor(v.id)}">فاکتور بزن</a></span></div>`).join("")}</div></section>
    <section class="card"><h2>گردش کالا</h2>${X.moves.length ? `<div class="list">${X.moves.map(m => `<a class="row" href="#/inv/${m.inv}"><span class="t">${m.ret ? "مرجوعی · " : ""}${m.dir === "in" ? "ورود" : "فروش"} · فاکتور ${faDigits(m.no)}</span><span class="s">${dstr(m.day)} · ${esc(partyName(m.partyId))}${m.size ? " · سایز " + esc(faDigits(m.size)) : ""}${m.dir === "in" && isOwner() && m.wage ? " · اجرت " + fa(m.wage, 2) + "٪" : ""}</span><span class="v"><span class="${m.dir === "in" ? "cr" : "dr"}">${m.dir === "in" ? "+" : "−"}${fa(m.qty)} عدد</span><small>${gr(m.weight)} گرم</small></span></a>`).join("")}</div>` : `<p class="empty">هنوز ورود و خروجی ندارد.</p>`}</section>`, { back: 1 });
}
function productForm(id) {
  const old = id !== "new" ? DB.get("products", id) : null, p = old || { karat: 18, wage: shop().wage || "", variants: [] };
  if (S.prFor !== id) { S.prFor = id; S.prPhoto = p.photo || ""; S.vars = structuredClone(p.variants && p.variants.length ? p.variants : [{ id: DB.newId(), size: "", weight: "", open: "" }]); }
  const catO = Object.fromEntries([["", "—"]].concat(cats().map(c => [c.k, c.name])));
  shell(old ? "ویرایش کالا" : "کالای جدید", `<form id="prf" class="stack" autocomplete="off"><section class="card"><div class="grid">
    ${field("کد (خالی = خودکار)", "code", faDigits(p.code || ""), { tel: 1 })}${field("نام", "name", p.name, { req: 1 })}${select("دسته", "cat", catO, p.cat || "")}${field("عیار", "karat", faDigits(p.karat || 18), { num: 1 })}
    ${select("نوع اجرت", "wt", WT, p.wt || "")}
    ${field("اجرت فروش ٪", "wage", p.wage !== "" && p.wage != null ? faDigits(p.wage) : "", { num: 1 })}${field("اجرت دریافتی (خرید) ٪", "costWage", p.costWage ? faDigits(p.costWage) : "", { num: 1 })}
    ${field("اجرت ریالی فروش هر عدد (ریال)", "wageRial", p.wageRial ? fa(p.wageRial) : "", { num: 1 }).replace('class="num"', 'class="num money"')}${field("اجرت ریالی خرید هر عدد (ریال)", "costRial", p.costRial ? fa(p.costRial) : "", { num: 1 }).replace('class="num"', 'class="num money"')}
    ${field("حد سفارش (وقتی موجودی به این عدد رسید)", "minQty", p.minQty ? faDigits(p.minQty) : "", { num: 1 })}</div></section>
    <section class="card"><h2>مدل‌ها (سایز، وزن، تعداد)</h2><p class="note">هر مدل یک ردیف: مثلاً النگو سایز ۶۰، ۱۲ گرم، ۳ عدد. «تعداد اول» یعنی چند عدد الان دارید؛ ورود و فروش بعدی از فاکتورها خودش حساب می‌شود.</p>
      <div id="vars">${varsHTML()}</div><button type="button" class="btn ghost sm" data-act="addvar">+ ردیف مدل</button></section>
    <section class="card"><h2>عکس</h2><div id="prb">${S.prPhoto ? `<figure class="ph"><img data-photo="${esc(S.prPhoto)}" alt=""></figure>` : `<p class="note">عکسی ندارد.</p>`}</div><label class="btn"><input type="file" accept="image/*" id="prp" hidden>انتخاب عکس</label></section>
    <div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old ? `<button type="button" class="btn danger" data-act="delprod" data-id="${old.id}">حذف</button>` : ""}</div></form>`, { back: 1, noNav: 1 });
  const f = $("#prf");
  f.addEventListener("input", e => { const t = e.target, i = t.dataset.v; if (i == null) return; S.vars[+i][t.name] = t.name === "size" ? t.value.trim() : num(t.value); });
  $("#prp").onchange = async e => { const fl = e.target.files[0]; if (!fl) return; S.prPhoto = await DB.addPhoto(fl); $("#prb").innerHTML = `<figure class="ph"><img data-photo="${esc(S.prPhoto)}" alt=""></figure>`; hydratePhotos($("#prb")); };
  f.onsubmit = e => { e.preventDefault(); if (!f.name.value.trim()) return toast("نام را بنویسید", 1);
    const vars = S.vars.filter(v => +v.weight > 0).map(v => ({ id: v.id || DB.newId(), size: v.size || "", weight: g3(v.weight), open: r0(v.open) }));
    if (!vars.length) return toast("دست‌کم یک مدل با وزن بنویسید", 1);
    let code = latin(f.code.value.trim()); if (!code) code = String(DB.all("products").reduce((m, x) => Math.max(m, +x.code || 0), 100) + 1);
    if (DB.all("products").some(x => x.code === code && x.id !== (old && old.id))) return toast("این کد قبلاً ثبت شده", 1);
    const rec = DB.save("products", { ...(old || {}), code, name: f.name.value.trim(), cat: f.cat.value, karat: num(f.karat.value) || 18, wage: f.wage.value === "" ? "" : num(f.wage.value), costWage: f.costWage.value === "" ? "" : num(f.costWage.value), wt: f.wt.value, wageRial: f.wageRial.value === "" ? "" : r0(num(f.wageRial.value)), costRial: f.costRial.value === "" ? "" : r0(num(f.costRial.value)), minQty: r0(num(f.minQty.value)), variants: vars, photo: S.prPhoto || "" });
    S.prFor = null; toast("ذخیره شد"); go("#/product/" + rec.id); };
  hydratePhotos(f);
}
const varsHTML = () => S.vars.map((v, i) => `<div class="vrow"><label class="f"><span>سایز / مدل</span><input name="size" data-v="${i}" value="${esc(faDigits(v.size || ""))}"></label>
  <label class="f"><span>وزن هر عدد (گرم)</span><input name="weight" data-v="${i}" class="num" inputmode="decimal" value="${v.weight ? faDigits(v.weight) : ""}"></label>
  <label class="f"><span>تعداد اول</span><input name="open" data-v="${i}" class="num" inputmode="numeric" value="${v.open ? faDigits(v.open) : ""}"></label>
  ${S.vars.length > 1 ? `<button type="button" class="ic" data-act="delvar" data-i="${i}" aria-label="حذف مدل">✕</button>` : ""}</div>`).join("");
function catsView(set = "cats") {
  const all = catAll(set), C = CSETS[set];
  shell(C.t, `<section class="card"><p class="note">دسته‌ها را هر طور مغازه می‌خواهد بسازید. ${C.note}</p><div class="list">${all.filter(c => !c.off).map(c => `<div class="row"><span class="t">${esc(c.name)}</span><span class="btns"><button class="btn sm" data-act="catren" data-set="${set}" data-k="${esc(c.k)}">تغییر نام</button><button class="btn sm danger" data-act="catdel" data-set="${set}" data-k="${esc(c.k)}">حذف</button></span></div>`).join("") || `<p class="empty">دسته‌ای نیست؛ از پایین بسازید.</p>`}</div></section>
    <form id="catf" class="card"><h2>دسته‌ی تازه</h2><div class="grid">${field("نام دسته", "n", "", { req: 1 })}</div><button class="btn pri wide">افزودن</button></form>`, { back: 1 });
  $("#catf").onsubmit = e => { e.preventDefault(); const n = e.target.n.value.trim(); if (!n) return; if (all.some(c => !c.off && c.name === n)) return toast("این دسته هست", 1);
    const was = all.find(c => c.off && c.name === n);
    DB.save("settings", { id: set, list: was ? all.map(c => c === was ? { ...c, off: false } : c) : all.concat([{ k: "c" + DB.newId(), name: n }]) }); toast("اضافه شد"); catsView(set); };
}

// ---------- expenses ----------
function expensesView() {
  const P = period("m", S.xo || 0), L = DB.all("expenses").filter(x => x.day >= P.s && x.day <= P.e).sort((a, b) => b.day - a.day || b.u - a.u);
  const by = {}; L.forEach(x => by[x.cat] = (by[x.cat] || 0) + r0(x.amount));
  shell("هزینه‌های مغازه", `<div class="pnav"><button class="btn sm" data-act="xo" data-n="-1">ماه قبل</button><b>${P.label}</b><button class="btn sm" data-act="xo" data-n="1"${(S.xo || 0) >= 0 ? " disabled" : ""}>ماه بعد</button></div>
    <div class="quick"><a class="btn pri" href="#/expense/new">+ هزینه</a><a class="btn ghost" href="#/xcats">دسته‌ها</a></div>
    <section class="card"><div class="kv big"><span>جمع هزینه‌ها</span><b>${money(L.reduce((a, x) => a + r0(x.amount), 0))}</b></div>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="kv"><span>${esc(xcatName(k))}</span><b>${money(v)}</b></div>`).join("")}</section>
    ${L.length ? `<div class="list">${L.map(x => `<a class="row" href="#/expense/${x.id}"><span class="t">${esc(xcatName(x.cat))}</span><span class="s">${dstr(x.day)}${x.note ? " · " + esc(x.note) : ""}</span><span class="v">${money(x.amount)}</span></a>`).join("")}</div>` : `<p class="empty">در این ماه هزینه‌ای ثبت نشده.</p>`}`);
}
function expenseForm(id) {
  const old = id !== "new" ? DB.get("expenses", id) : null, x = old || { cat: (cats("xcats").find(c => c.k === "other") || cats("xcats")[0] || { k: "other" }).k, day: day() };
  shell(old ? "ویرایش هزینه" : "هزینه‌ی جدید", `<form id="xf" class="stack"><section class="card"><div class="grid">${select("دسته", "cat", Object.fromEntries(catAll("xcats").filter(c => !c.off || c.k === x.cat).map(c => [c.k, c.name]).concat(x.cat && !catAll("xcats").some(c => c.k === x.cat) ? [[x.cat, x.cat]] : [])), x.cat)}
    ${field("مبلغ (ریال)", "amount", x.amount ? fa(x.amount) : "", { num: 1 }).replace('class="num"', 'class="num money"')}${select("از کدام حساب", "acct", Object.fromEntries(accts().filter(a => a.k !== "pos" && (!a.off || a.id === x.acct)).map(a => [a.id, a.name])), x.acct || (actOf("cash")[0] || {}).id)}${field("تاریخ", "date", dstr(x.day), { tel: 1 })}${field("توضیحات", "note", x.note, { wide: 1 })}</div></section>
    <div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old ? `<button type="button" class="btn danger" data-act="delexp" data-id="${old.id}">حذف</button>` : ""}</div></form>`, { back: 1, noNav: 1 });
  $("#xf").onsubmit = e => { e.preventDefault(); const f = e.target, a = num(f.amount.value), d = J.parse(f.date.value);
    if (!(a > 0)) return toast("مبلغ را بنویسید", 1); if (!d) return toast("تاریخ را درست بنویسید، مثل ۱۴۰۵/۰۹/۰۸", 1);
    DB.save("expenses", { ...(old || {}), cat: f.cat.value, amount: r0(a), acct: f.acct.value, day: d, note: f.note.value.trim(), by: (old && old.by) || me().id, editedBy: old ? me().id : undefined }); toast("ذخیره شد"); go("#/expenses"); };
}

// ---------- صندوق و حساب‌ها (owner 2026-12-07) ----------
// each account's balance: opening + every invoice's money in and out on it − expenses paid from it. A card-reader payment is
// counted in the bank chosen on the invoice at once (no document the next day); the card reader shows its total for each day.
// «پی‌ها» (v63 item 5, owner 2026-12-17: «بخش جدا برای پی‌ها مثل اسنپ‌پی، تارا، پس و مابقی»): what each service owes the shop,
// in rials and in grams; the shop records a settlement when the service pays, and that is when the money enters an account
function paysvcView() {
  const rec = psRec(), L = PS.ledger(DB.all("invoices"), rec, i => +i.price || priceOn(DB.all("prices"), i.day)), d = day(), open = S.psOpen || "";
  const banks = accts().filter(a => !a.off && a.k === "bank"), O = Object.fromEntries(banks.map(a => [a.id, a.name]));
  const owe = X => `${money(X.owedR)}${X.owedG ? `<small class="sub">برابر ${gr(X.owedG)} گرم طلای ۱۸ عیار</small>` : ""}`;
  const card = X => `<section class="card ps-svc"><h2>${esc(X.name)}${X.builtin ? "" : ' <em class="tag">افزوده‌ی شما</em>'}</h2>
    <div class="kpis"><div><span>طلب ما از ${esc(X.name)}</span><b class="${X.owedR > 0 ? "dr" : ""}">${owe(X)}</b></div>
      <div><span>دریافتی از مشتری‌ها با این پی</span><b>${money(X.inR)}<small class="sub">${fa(X.rows.filter(r => r.dir === "in").length)} پرداخت · ${gr(X.g)} گرم</small></b></div>
      <div><span>تسویه‌شده (به حساب مغازه آمده)</span><b class="${X.settled ? "cr" : ""}">${money(X.settled)}</b></div></div>
    ${X.outR ? `<div class="kv"><span>برگشتی به مشتری با این پی</span><b class="dr">${money(X.outR)}</b></div>` : ""}
    <div class="actions"><button class="btn sm pri" data-act="psset" data-id="${esc(X.id)}"${banks.length ? "" : " disabled"}>ثبت تسویه</button><button class="btn sm ghost" data-act="psopen" data-id="${esc(X.id)}">${open === X.id ? "بستن ریز" : "ریز پرداخت‌ها"}</button>
      ${X.builtin ? "" : `<button class="btn sm ghost" data-act="psren" data-id="${esc(X.id)}">تغییر نام</button><button class="btn sm ghost" data-act="psdel" data-id="${esc(X.id)}">حذف</button>`}</div>
    ${open === X.id ? `${X.rows.length ? `<h3>پرداخت‌ها</h3>${X.rows.map(r => `<a class="row" href="#/inv/${esc(r.inv)}"><span class="t">فاکتور ${faDigits(String(r.no ?? ""))} · ${esc(partyName(r.partyId))}<small class="sub">${dstr(r.day)}${r.track ? " · پیگیری " + esc(faDigits(r.track)) : ""}${r.dir === "out" ? " · برگشت به مشتری" : ""}</small></span><span class="v"><b class="${r.dir === "out" ? "dr" : ""}">${r.dir === "out" ? "−" : ""}${fa(r.amount)} <small>ریال</small></b><small class="sub">${gr(r.g)} گرم</small></span></a>`).join("")}` : `<p class="empty">هنوز پرداختی با ${esc(X.name)} نیست.</p>`}
      ${X.settles.length ? `<h3>تسویه‌ها</h3>${X.settles.map(x => `<div class="kv"><span>${dstr(x.day)} · به ${esc(O[x.acct] || (accts().find(a => a.id === x.acct) || { name: "—" }).name)}${x.note ? `<small class="sub">${esc(x.note)}</small>` : ""}</span><b>${money(x.amount)} <button class="btn sm ghost" data-act="pssetdel" data-id="${esc(x.id)}">حذف</button></b></div>`).join("")}` : ""}` : ""}</section>`;
  shell("پی‌ها", `<section class="card hero"><small>طلب ما از همه‌ی پی‌ها</small><b>${moneyC(L.owedR)}</b><span>برابر ${gr(L.owedG)} گرم طلای ۱۸ عیار · این پول هنوز در صندوق و ورودی روز و ماه نیست</span></section>
    ${L.list.filter(X => X.n || X.settled).map(card).join("") || `<section class="card"><p class="empty">هنوز در هیچ فاکتوری با پی پرداخت نشده. در فاکتور، روش پرداخت را «اسنپ‌پی»، «تارا» یا پی دیگر انتخاب کنید.</p></section>`}
    ${L.list.some(X => !X.n && !X.settled) ? `<section class="card"><h2>پی‌های بدون پرداخت</h2><p class="note">${L.list.filter(X => !X.n && !X.settled).map(X => esc(X.name) + (X.builtin ? "" : ` <button class="btn sm ghost" data-act="psren" data-id="${esc(X.id)}">تغییر نام</button><button class="btn sm ghost" data-act="psdel" data-id="${esc(X.id)}">حذف</button>`)).join("، ")}</p></section>` : ""}
    <div class="actions"><button class="btn pri" data-act="psadd">+ پی جدید</button></div>
    ${banks.length ? "" : `<p class="note">برای ثبت تسویه اول در «صندوق و حساب‌ها» یک حساب بانکی بسازید.</p>`}
    <p class="note">پولی که مشتری با پی می‌دهد حساب مشتری را همان لحظه تسویه می‌کند، ولی تا وقتی پی آن را نپرداخته، در صندوق و ورودی روز و ماه مغازه حساب نمی‌شود. وقتی پی پول را به حساب مغازه ریخت، «ثبت تسویه» را بزنید.</p>`);
}

function tillView() {
  const T = tillCalc(DB.all("invoices"), DB.all("expenses"), accts(), day(), tillXf()), d = day(), sg = v => v < 0 ? `<bdi dir="ltr">−${fa(-v)}</bdi> <small>ریال</small>` : money(v);
  const K = { cash: "نقدی", bank: "بانکی", pos: "کارتخوان" }, ed = a => `<div class="actions"><button class="btn sm ghost" data-act="acctedit" data-id="${a.id}">ویرایش</button><button class="btn sm ghost" data-act="acctdel" data-id="${a.id}">حذف</button></div>`;
  const card = a => {
    if (a.k === "pos") { const P = T.pos[a.id] || {}, days = Object.keys(P).sort().reverse().slice(0, 14);
      return `<section class="card acct pos"><h2>${esc(a.name)} <small>کارتخوان</small></h2><div class="kv big"><span>امروز روی کارتخوان</span><b>${money((P[d] || {}).sum || 0)}</b></div>
        ${days.map(x => `<div class="kv"><span>${dstr(+x)}</span><b>${money(P[x].sum)}<small class="sub">${Object.entries(P[x].to).map(([id, v]) => (id === "-" ? "هنوز به حسابی نرفته" : "واریز به " + esc((accts().find(b => b.id === id) || { name: "—" }).name)) + " " + fa(v)).join(" · ")}</small></b></div>`).join("") || `<p class="note">هنوز پرداخت کارتخوانی ثبت نشده.</p>`}
        ${a.bal ? `<div class="kv"><span>واریزنشده به هیچ حسابی</span><b>${sg(a.bal)}</b></div>` : ""}${ed(a)}</section>`; }
    return `<section class="card acct"><h2>${esc(a.name)} <small>${K[a.k]}</small></h2><div class="kv big"><span>موجودی</span><b class="${a.bal < 0 ? "dr" : ""}">${sg(a.bal)}</b></div>
      <div class="kv"><span>امروز</span><b>ورود ${fa(a.today.in)} · خروج ${fa(a.today.out)}</b></div>${a.open ? `<div class="kv"><span>موجودی اول</span><b>${money(a.open)}</b></div>` : ""}${ed(a)}</section>`;
  };
  const L = T.list.filter(a => !a.off), cashBank = L.filter(a => a.k !== "pos");
  shell("صندوق و حساب‌ها", `<section class="card hero"><small>موجودی همه‌ی حساب‌ها</small><b>${sg(cashBank.reduce((x, a) => x + a.bal, 0) + L.filter(a => a.k === "pos").reduce((x, a) => x + a.bal, 0))}</b><span>صندوق نقدی + حساب‌های بانکی</span></section>
    ${L.filter(a => a.k === "cash").map(card).join("")}${L.filter(a => a.k === "pos").map(card).join("")}${L.filter(a => a.k === "bank").map(card).join("") || `<section class="card"><p class="note">هنوز حساب بانکی تعریف نشده. با دکمه‌ی پایین حساب‌های بانکی مغازه را اضافه کنید تا پرداخت‌های کارتی و کارتخوان در موجودی‌شان دیده شود.</p></section>`}
    <div class="actions"><button class="btn pri" data-act="acctadd" data-k="bank">+ حساب بانکی جدید</button><button class="btn ghost" data-act="acctadd" data-k="cash">+ صندوق نقدی</button><button class="btn ghost" data-act="acctadd" data-k="pos">+ کارتخوان</button></div>
    ${(() => { const O = Object.fromEntries(accts().filter(a => !a.off).map(a => [a.id, a.name])), nm = id => esc((accts().find(a => a.id === id) || { name: "—" }).name), X = xfers().slice().sort((a, b) => b.day - a.day || (b.t || 0) - (a.t || 0)).slice(0, 15);
      return `<section class="card"><h2>جابه‌جایی بین حساب‌ها</h2><form id="tf" class="grid">${select("از حساب", "from", O, (actOf("pos")[0] || actOf("cash")[0] || {}).id)}${select("به حساب", "to", O, (actOf("bank")[0] || {}).id)}
        ${field("مبلغ (ریال)", "amount", "", { num: 1 }).replace('class="num"', 'class="num money"')}${field("تاریخ", "date", dstr(d), { tel: 1 })}${field("توضیحات", "note", "", { wide: 1 })}
        <div class="actions wide"><button class="btn pri">ثبت جابه‌جایی</button></div></form>
        ${X.length ? `<h3>جابه‌جایی‌های اخیر</h3>` + X.map(x => `<div class="kv"><span>${dstr(x.day)} · ${nm(x.from)} ← ${nm(x.to)}${x.note ? `<small class="sub">${esc(x.note)}</small>` : ""}</span><b>${money(x.amount)} <button class="btn sm ghost" data-act="xferdel" data-id="${x.id}">حذف</button></b></div>`).join("") : ""}</section>`; })()}
    <p class="note">هر پرداخت در فاکتور به حساب خودش می‌رود: نقد به صندوق، کارت به کارت و چک به حساب بانکی انتخاب‌شده، و کارتخوان همان لحظه به حسابی که در فاکتور انتخاب شده. هزینه‌های مغازه از حسابی که در فرم هزینه انتخاب شده کم می‌شود.</p>`);
  $("#tf").onsubmit = e => { e.preventDefault(); const f = e.target, a = r0(num(f.amount.value)), dd = J.parse(f.date.value);
    if (f.from.value === f.to.value) return toast("دو حساب متفاوت انتخاب کنید", 1); if (!(a > 0)) return toast("مبلغ را بنویسید", 1); if (!dd) return toast("تاریخ را درست بنویسید، مثل ۱۴۰۵/۰۹/۱۷", 1);
    DB.save("settings", { id: "xfers", list: xfers().concat({ id: DB.newId(), from: f.from.value, to: f.to.value, amount: a, day: dd, note: f.note.value.trim(), by: me().id, t: Date.now() }) }); toast("جابه‌جا شد"); render(); };
}

// ---------- report: the period's profit, and each person (seller or manager) on their own ----------
// profit and loss: rials and gold apart, each also in the other unit, and the whole in both (owner 2026-12-06)
function plHTML(R) {
  const L = R.pl, sg = (v, u) => `<span class="${v < 0 ? "dr" : ""}"><bdi dir="ltr">${v < 0 ? "−" : ""}${u === "g" ? gr(Math.abs(v)) : fa(Math.abs(v))}</bdi> ${u === "g" ? "گرم" : "ریال"}</span>`;
  const row = (t, v, u, sub) => `<div class="kv"><span>${t}${sub ? `<small class="sub">${sub}</small>` : ""}</span><b>${sg(v, u)}</b></div>`, word = v => v < 0 ? "زیان" : "سود";
  const rRows = [row("سود فروش ریالی", R.marginR + R.discR, "r"), R.discR && row("تخفیف‌ها", -R.discR, "r"), R.accR && row("سود و زیان انباشته", R.accR, "r", "اضافه یا کمتر گرفته‌شده در فاکتورها"), R.buyR && row("خرید از مشتری (پرداخت ریالی)", -R.buyR, "r"), R.meltBuyR && row("خرید آبشده", -R.meltBuyR, "r"), R.meltSellR && row("فروش آبشده", R.meltSellR, "r"), R.expR && row("هزینه‌های مغازه", -R.expR, "r")].filter(Boolean).join("");
  const gRows = [row("سود فروش گرمی", R.marginG, "g"), R.buyG && row("طلای خریداری‌شده از مشتری", R.buyG, "g", "به عیار ۷۵۰"), R.buyGg && row("خرید به حساب گرمی مشتری (بدهی گرمی)", -R.buyGg, "g"), R.meltBuyG && row("آبشده‌ی خریداری‌شده", R.meltBuyG, "g"), R.meltSellG && row("آبشده‌ی فروخته‌شده", -R.meltSellG, "g")].filter(Boolean).join("");
  return `<section class="card hero"><small>${word(L.totalR)} کل این بازه (ریالی + طلایی)</small><b class="${L.totalR < 0 ? "dr" : ""}">${L.totalR < 0 ? `<bdi dir="ltr">−${fa(-L.totalR)}</bdi> <small>ریال</small>` : moneyC(L.totalR)}</b><span>برابر <bdi dir="ltr">${L.totalG < 0 ? "−" : ""}${gr(Math.abs(L.totalG))}</bdi> گرم طلای ۱۸ عیار</span></section>
    <section class="card"><h2>سود و زیان ریالی</h2>${rRows}<div class="kv big"><span>${word(L.r)} ریالی</span><b>${sg(L.r, "r")}<small class="sub">برابر ${sg(L.rInG, "g")}</small></b></div></section>
    <section class="card"><h2>سود و زیان طلایی</h2>${gRows}<div class="kv big"><span>${word(L.g)} طلایی</span><b>${sg(L.g, "g")}<small class="sub">برابر ${sg(L.gInR, "r")}</small></b></div>
      <p class="note">طلای خریداری‌شده سود طلایی است و پولی که برایش داده شده از سود ریالی کم شده. تبدیل ریال و گرم با میانگین قیمت ${R.price ? fa(r0(R.price)) + " ریال" : "این بازه"}.</p></section>`;
}
// the money (owner 2026-12-06: «گزارش مالی»): rial sales and rial purchases, money in and out of the shop by way of paying,
// what is left of it in the period, and the till since the first document
function moneyHTML(R) {
  const all = report(st(), 0, day()), till = all.inR - all.outR - all.expR, net = R.inR - R.outR - R.expR;
  const kv = (t, v, c) => `<div class="kv"><span>${t}</span><b${c ? ` class="${c}"` : ""}>${money(v)}</b></div>`;
  const svc = Object.entries(R.bySvc || {}).filter(([, x]) => x.in || x.out).map(([m, x]) => `<div class="kv"><span>${esc(PAY[m] || m)}</span><b>${x.in ? "دریافت " + fa(x.in) : ""}${x.in && x.out ? " · " : ""}${x.out ? "برگشت " + fa(x.out) : ""}<small class="sub">${gr(x.g)} گرم</small></b></div>`).join("");
  const by = Object.entries(R.byMethod).filter(([, x]) => x.in || x.out).map(([m, x]) => `<div class="kv"><span>${PAY[m] || m}</span><b>${x.in ? "ورود " + fa(x.in) : ""}${x.in && x.out ? " · " : ""}${x.out ? "خروج " + fa(x.out) : ""}</b></div>`).join("");
  return `<section class="card"><h2>گزارش مالی</h2>
    ${kv("فروش ریالی", R.saleR)}${R.meltSellR ? kv("فروش آبشده", R.meltSellR) : ""}${kv("خرید ریالی از مشتری", R.buyR)}${R.meltBuyR ? kv("خرید آبشده", R.meltBuyR) : ""}
    <h3>پول</h3>${kv("پول وارد شده", R.inR, "cr")}${kv("پول خارج شده", R.outR, R.outR ? "dr" : "")}${R.expR ? kv("هزینه‌های مغازه (خروج)", R.expR, "dr") : ""}
    <div class="kv big"><span>مانده‌ی پول این بازه</span><b class="${net < 0 ? "dr" : ""}">${net < 0 ? `<bdi dir="ltr">−${fa(-net)}</bdi> <small>ریال</small>` : money(net)}</b></div>
    ${by ? `<h3>به تفکیک روش</h3>${by}` : ""}
    ${svc ? `<h3>پی‌ها <small>جدا از پول مغازه</small></h3>${svc}<p class="note">این‌ها در «پول وارد شده» نیست؛ وقتی پی تسویه کرد، در صندوق می‌آید. <a href="#/paysvc">پی‌ها</a></p>` : ""}
    <div class="kv big"><span>موجودی ریالی (همه‌ی ورود منهای همه‌ی خروج از اول)</span><b class="${till < 0 ? "dr" : ""}">${till < 0 ? `<bdi dir="ltr">−${fa(-till)}</bdi> <small>ریال</small>` : money(till)}</b></div></section>`;
}
// debts as of now (owner 2026-12-06: «چقدر بدهی داریم و از کدام فاکتورهاست»): who owes the shop and whom the shop owes, and
// the invoices since that party's account was last settled (those make up what is open)
function openDocs(p) {
  const rows = statement(p.id); let r = r0(p.openR), g = g3(p.openG), from = 0;
  rows.forEach((x, n) => { r += x.r; g = g3(g + x.g); if (Math.abs(r) < 1 && Math.abs(g) < 0.0005) from = n + 1; });
  return { opening: from === 0 && (Math.abs(r0(p.openR)) >= 1 || Math.abs(g3(p.openG)) >= 0.0005), docs: rows.slice(from).filter(x => Math.abs(x.r) >= 1 || Math.abs(x.g) >= 0.0005) };
}
function debtsHTML() {
  const inv = DB.all("invoices"), pay = DB.all("payments");
  const fxv = b => Object.values(b.fx || {}).filter(v => Math.abs(v) > 1e-9); // currencies and coins count too (FI B)
  const L = DB.all("parties").map(p => ({ p, b: balance(p.id, inv, pay, p) })).filter(({ b }) => Math.abs(b.r) >= 1 || Math.abs(b.g) >= 0.0005 || fxv(b).length);
  const sum = f => L.reduce((a, { b }) => a + f(b), 0), oweR = sum(b => b.r > 0 ? b.r : 0), oweG = g3(sum(b => b.g > 0 ? b.g : 0)), weR = sum(b => b.r < 0 ? -b.r : 0), weG = g3(sum(b => b.g < 0 ? -b.g : 0));
  const list = arr => arr.map(({ p, b }) => { const o = openDocs(p);
    return `<div class="debt"><a class="row" href="#/party/${p.id}"><span class="t">${esc(p.name)}${p.vip ? `<em class="tag vip">VIP</em>` : ""}</span><span class="v">${balParts(b)}</span></a>
      <p class="from">از ${o.opening ? "مانده‌ی قبلی، " : ""}${o.docs.map(x => x.href.startsWith("#/inv/") ? `<a href="${x.href}">${esc(faDigits(x.t))}</a>` : esc(faDigits(x.t))).join("، ") || "—"}</p></div>`; }).join("");
  const dr = L.filter(({ b }) => b.r > 0 || b.g > 0.0005 || fxv(b).some(v => v > 0)).sort((a, b) => b.b.r - a.b.r), cr = L.filter(({ b }) => b.r < 0 || b.g < -0.0005 || fxv(b).some(v => v < 0)).sort((a, b) => a.b.r - b.b.r);
  const fxSum = s => { const T = {}; for (const { b } of L) for (const [k, v] of Object.entries(b.fx || {})) if (s * v > 1e-9) T[k] = (T[k] || 0) + s * v; return Object.entries(T).map(([k, v]) => `${fxFmt(k, v)} ${fxName(k)}`); };
  const tot = (r, g, s) => [r ? fa(r) + " ریال" : "", g ? gr(g) + " گرم" : "", ...fxSum(s)].filter(Boolean).join("<br>") || "—";
  return `<section class="card debts"><h2>بدهی‌ها <small>تا امروز</small></h2>
    <div class="kv big"><span>طلب ما از دیگران (بدهکاران)</span><b class="dr">${tot(oweR, oweG, 1)}</b></div>${list(dr)}
    <div class="kv big"><span>بدهی ما به دیگران (بستانکاران)</span><b class="cr">${tot(weR, weG, -1)}</b></div>${list(cr)}
    ${L.length ? "" : `<p class="empty">همه‌ی حساب‌ها تسویه است.</p>`}</section>`;
}
// how much gold went out in sales and came in from customers (owner 2026-12-06), by day inside a week or a month
function goldHTML(R, k, P) {
  const days = Object.entries(R.byDay).filter(([, d]) => d.soldW || d.buyW).sort((a, b) => b[0] - a[0]);
  return `<section class="card"><h2>مقدار طلا</h2><div class="kpis mks"><div><small>فروش</small><b>${cnt(R.soldW, "g")} گرم</b><span>به عیار ۷۵۰: ${gr(R.soldG)} گرم<br>${fa(R.soldQty)} عدد</span></div>
      <div><small>خرید از مشتری</small><b>${cnt(R.buyW, "g")} گرم</b><span>به عیار ۷۵۰: ${gr(R.buyG)} گرم</span></div></div>
    <div class="kv"><span>فروش با اجرت / خام (۷۵۰)</span><b>${gr(R.soldG)} / ${gr(R.rawSoldG)} گرم</b></div><div class="kv"><span>خرید با اجرت / خام (۷۵۰)</span><b>${gr(R.wageBuyG)} / ${gr(R.rawBuyG)} گرم</b></div>
    ${k !== "d" && days.length ? `<div class="tscroll"><table class="items app"><thead><tr><th>روز</th><th>فروش (گرم)</th><th>فروش ۷۵۰</th><th>خرید از مشتری (گرم)</th><th>خرید ۷۵۰</th></tr></thead><tbody>
      ${days.map(([d, x]) => `<tr><td>${dstr(+d)}</td><td>${gr(x.soldW)}</td><td>${gr(x.soldG)}</td><td>${gr(x.buyW)}</td><td>${gr(x.buyG)}</td></tr>`).join("")}</tbody></table></div>` : ""}</section>`;
}
// «خلاصه» (v63 item 6, owner 2026-12-17: «برای همه قابل درک باشد»): one plain line each for what we sold, bought, earned,
// are owed and owe, then the grams split into «با اجرت» (pieces) and «خام» (melt, misc, old gold: no wage), then the money
function debtTotals() {
  const inv = DB.all("invoices"), pay = DB.all("payments"), T = { oweR: 0, oweG: 0, weR: 0, weG: 0, n1: 0, n2: 0 };
  for (const p of DB.all("parties")) { const b = balance(p.id, inv, pay, p);
    if (b.r >= 1) T.oweR += b.r; else if (b.r <= -1) T.weR -= b.r;
    if (b.g >= 0.0005) T.oweG += b.g; else if (b.g <= -0.0005) T.weG -= b.g;
    if (b.r >= 1 || b.g >= 0.0005) T.n1++; if (b.r <= -1 || b.g <= -0.0005) T.n2++; }
  T.oweG = g3(T.oweG); T.weG = g3(T.weG); return T;
}
function summaryHTML(R) {
  const L = R.pl, D = debtTotals(), both = (r, g) => [r ? fa(Math.abs(r)) + " ریال" : "", g ? gr(Math.abs(g)) + " گرم" : ""].filter(Boolean).join(" + ") || "هیچ";
  const line = (icon, t, v, sub, c = "") => `<div class="sline ${c}"><span class="si">${icon}</span><span class="st">${t}${sub ? `<small class="sub">${sub}</small>` : ""}</span><b>${v}</b></div>`;
  const soldG = g3(R.soldG + R.rawSoldG), boughtG = g3(R.wageBuyG + R.rawBuyG), word = L.totalR < 0 ? "زیان کردیم" : "سود کردیم";
  const svc = R.svcIn - R.svcOut;
  return `<section class="card plain"><h2>این بازه به زبان ساده</h2>
    ${line("↑", "فروختیم", both(R.saleR + R.meltSellR, soldG), `${fa(R.soldQty)} قطعه${R.rawSoldG ? ` · ${gr(R.rawSoldG)} گرم طلای خام` : ""}`)}
    ${line("↓", "خریدیم", both(R.buyR + R.meltBuyR + R.recvR, boughtG), `از مشتری و تأمین‌کننده${R.wageBuyG ? ` · ${gr(R.wageBuyG)} گرم کالا` : ""}`)}
    ${line("★", word, both(L.totalR, 0), `برابر ${gr(Math.abs(L.totalG))} گرم طلای ۱۸ عیار · پس از هزینه‌ها و تخفیف‌ها`, L.totalR < 0 ? "dr" : "cr")}
    ${line("←", "طلب داریم", both(D.oweR, D.oweG), `${fa(D.n1)} طرف‌حساب به ما بدهکارند · تا امروز`, D.oweR || D.oweG ? "dr" : "")}
    ${line("→", "بدهکاریم", both(D.weR, D.weG), `به ${fa(D.n2)} طرف‌حساب · تا امروز`, D.weR || D.weG ? "cr" : "")}
    ${svc ? line("⏳", "با پی‌ها گرفتیم", both(svc, 0), `اسنپ‌پی، تارا و…؛ جدا از پول مغازه تا پی تسویه کند · <a href="#/paysvc">مانده‌ی هر پی</a>`) : ""}</section>
  <section class="card"><h2>طلای فروخته و خریده (گرم، به عیار ۷۵۰)</h2>
    <div class="gsplit"><h3>فروش</h3><div class="kv"><span>با اجرت (کالا)</span><b>${gr(R.soldG)} گرم</b></div><div class="kv"><span>خام بدون اجرت</span><b>${gr(R.rawSoldG)} گرم</b></div><div class="kv big"><span>جمع فروش</span><b>${gr(soldG)} گرم</b></div>
      <h3>خرید</h3><div class="kv"><span>با اجرت (کالا)</span><b>${gr(R.wageBuyG)} گرم</b></div><div class="kv"><span>خام بدون اجرت</span><b>${gr(R.rawBuyG)} گرم</b></div><div class="kv big"><span>جمع خرید</span><b>${gr(boughtG)} گرم</b></div></div>
    <p class="note">«با اجرت» یعنی کالایی که اجرت دارد (فروش به مشتری و همکار، کالای دریافتی از تأمین‌کننده). «خام» یعنی آبشده، متفرقه و طلای کهنه‌ی خریده از مشتری.</p></section>
  <section class="card"><h2>سود از کجا آمد</h2>
    <div class="kv"><span>سود اجرت فروش ریالی <small class="sub">پس از تخفیف</small></span><b>${money(R.marginR)}</b></div>
    <div class="kv"><span>سود اجرت فروش گرمی</span><b>${gr(R.marginG)} گرم</b></div>
    ${R.expR ? `<div class="kv"><span>هزینه‌های مغازه</span><b class="dr">${money(R.expR)}</b></div>` : ""}
    <div class="kv big"><span>${word} (همه با هم)</span><b class="${L.totalR < 0 ? "dr" : ""}">${money(L.totalR)}<small class="sub">برابر ${gr(L.totalG)} گرم</small></b></div>
    <p class="note">ریز کامل در زبانه‌ی «سود و زیان» است.</p></section>
  <section class="card"><h2>پول</h2>
    <div class="kv"><span>پول آمده به مغازه</span><b class="cr">${money(R.inR)}</b></div><div class="kv"><span>پول رفته از مغازه</span><b class="${R.outR + R.expR ? "dr" : ""}">${money(R.outR + R.expR)}</b></div>
    ${R.svcSettled ? `<div class="kv"><span>تسویه‌ی پی‌ها <small class="sub">در پول آمده حساب شده</small></span><b>${money(R.svcSettled)}</b></div>` : ""}${R.svcIn ? `<div class="kv"><span>دریافتی با پی‌ها <small class="sub">جدا؛ تا تسویه در پول آمده نیست</small></span><b>${money(R.svcIn)}</b></div>` : ""}</section>`;
}
/* the report tabs (owner 2026-12-06: «سود و گزارش رو مرتب کن»; v63: «خلاصه» first): summary, profit and loss, money, gold, debts, sellers */
const RTABS = [["sum", "خلاصه"], ["pl", "سود و زیان"], ["money", "مالی"], ["gold", "طلا"], ["debt", "بدهی‌ها"], ["people", "فروش و فروشنده‌ها"]];
function reportView() {
  const k = S.rk || "d", off = S.ro || 0, P = period(k, off), R = report(st(), P.s, P.e), t = S.rt || "sum";
  const fxl = o => Object.entries(o).filter(([, v]) => v).map(([c, v]) => `${fxFmt(c, v)} ${fxName(c)}`).join("، ") || "—";
  const kv = (a, v) => `<div class="kv"><span>${a}</span><b>${v}</b></div>`;
  let body = "";
  if (t === "sum") body = summaryHTML(R);
  if (t === "pl") body = plHTML(R);
  if (t === "money") body = moneyHTML(R);
  if (t === "debt") body = debtsHTML();
  if (t === "gold") body = goldHTML(R, k, P) + `<section class="card"><h2>آبشده، متفرقه، ارز و سکه</h2>${kv("کالای دریافتی از تأمین‌کننده", gr(R.recvG) + " گرم")}${kv("آبشده (گرمی)", `دریافت ${gr(R.meltIn)} · پرداخت ${gr(R.meltOut)} گرم`)}
      ${R.meltBuyR || R.meltSellR ? kv("خرید آبشده", `${gr(R.meltBuyG)} گرم · ${money(R.meltBuyR)}`) + kv("فروش آبشده", `${gr(R.meltSellG)} گرم · ${money(R.meltSellR)}`) : ""}${kv("متفرقه", `دریافت ${gr(R.miscIn)} · پرداخت ${gr(R.miscOut)} گرم`)}
      ${kv("ارز و سکه دریافتی", fxl(R.fxIn))}${kv("ارز و سکه پرداختی", fxl(R.fxOut))}</section>`;
  if (t === "people") { const users = Object.fromEntries(DB.all("users").map(u => [u.name, u.role])), ppl = Object.entries(R.people).sort((a, b) => b[1].totalG - a[1].totalG);
    body = `<section class="card"><h2>فروش</h2>${kv("تعداد فاکتور", fa(R.n))}${kv("فروش ریالی", money(R.saleR))}${kv("فروش گرمی (عمده)", gr(R.saleG) + " گرم")}${kv("سود فروش ریالی (پس از تخفیف)", money(R.marginR))}${R.discR ? kv("تخفیف‌ها", money(R.discR)) : ""}${kv("سود فروش گرمی", gr(R.marginG) + " گرم")}
      ${R.noCost ? `<p class="note">${fa(R.noCost)} قلم «اجرت خرید» نداشت؛ کل اجرتش سود حساب شد.</p>` : ""}</section>
      <section class="card"><h2>به تفکیک فروشنده و مدیر</h2>${ppl.length ? `<div class="tscroll"><table class="items app"><thead><tr><th>نام</th><th>فاکتور</th><th>فروش ریالی</th><th>فروش گرمی</th><th>سود ریالی</th><th>سود گرمی</th><th>جمع سود (گرم)</th></tr></thead>
      <tbody>${ppl.map(([n, x]) => `<tr><td>${esc(n)}${users[n] === "owner" ? " <small>(مدیر)</small>" : ""}</td><td>${fa(x.n)}</td><td>${fa(x.saleR)}</td><td>${gr(x.saleG)}</td><td>${fa(x.marginR)}</td><td>${gr(x.marginG)}</td><td><b>${gr(x.totalG)}</b></td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">در این بازه فاکتوری نیست.</p>`}</section>`; }
  shell("سود و گزارش", `<div class="seg wide rtabs">${RTABS.map(([x, l]) => `<button data-act="rt" data-k="${x}" class="${t === x ? "on" : ""}">${l}</button>`).join("")}</div>
    ${t === "debt" ? `<p class="note">بدهی‌ها همیشه تا امروز است.</p>` : `<div class="seg wide">${[["d", "روزانه"], ["w", "هفتگی"], ["m", "ماهانه"]].map(([x, l]) => `<button data-act="rk" data-k="${x}" class="${k === x ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="pnav"><button class="btn sm" data-act="ro" data-n="-1">قبلی</button><b>${P.label}</b><button class="btn sm" data-act="ro" data-n="1"${off >= 0 ? " disabled" : ""}>بعدی</button></div>`}
    ${body}`);
}

// ---------- melt (owner 2026-12-06: «بخش خرید فروش آبشده») ----------
/** what melt the shop holds, today's prices, and every melt row of every invoice, newest first */
async function meltView() {
  const H = holdings(DB.all("invoices"), DB.get("settings", "hold") || {}), tp = todayPrice(), d = day(), R = report(st(), d, d);
  const rows = DB.all("invoices").flatMap(raw => { const i = invCalc(raw); return i.melt.map(l => ({ i, l })).concat(i.trade.filter(l => !l.u).map(l => ({ i, l: { ...l, mode: "r", t: 1 } }))); }).sort((a, b) => b.i.day - a.i.day || b.i.u - a.i.u).slice(0, 60);
  const kind = l => l.mode === "r" ? (l.dir === "in" ? "خرید" : "فروش") : l.dir === "in" ? "دریافت گرمی" : "پرداخت گرمی";
  const page = mq => shell("خرید و فروش آبشده", `<section class="card price"><div><small>آبشده‌ی موجود در مغازه</small><b>${cnt(H.melt, "g")} <small>گرم ۷۵۰</small></b></div></section>
    <div class="quick"><a class="btn pri" href="#/inv/new?melt=in">+ خرید آبشده</a><a class="btn" href="#/inv/new?melt=out">+ فروش آبشده</a></div>
    <section class="card"><h2>قیمت</h2><div class="kv"><span>هر گرم ۱۸ عیار (قیمت فاکتورها)</span><b>${tp ? money(tp) : "تعیین نشده"}</b></div><div class="kv"><span>هر مثقال با همین قیمت</span><b>${tp ? money(r0(tp * MITHQAL)) : "—"}</b></div>
      ${mq ? `<div class="kv"><span>مثقال در بازار</span><b>${money(mq)}</b></div>` : ""}</section>
    <section class="card"><h2>امروز</h2><div class="kv"><span>خرید</span><b>${gr(R.meltBuyG)} گرم · ${money(R.meltBuyR)}</b></div><div class="kv"><span>فروش</span><b>${gr(R.meltSellG)} گرم · ${money(R.meltSellR)}</b></div></section>
    <section class="card"><h2>آخرین ردیف‌های آبشده</h2>${rows.length ? `<div class="list">${rows.map(({ i, l }) => `<a class="row" href="#/inv/${i.id}"><span class="t">${esc(partyName(i.partyId))}<em class="tag">${faDigits(i.no || "")}</em></span>
      <span class="s">${dstr(i.day)} · ${kind(l)} · ${l.t ? gr(l.w750) + " گرم ۷۵۰" : `${gr(l.weight)} گرم عیار ${fa(l.type === "sh" ? 750 : l.purity || 750)}`}${l.labName ? " · " + esc(l.labName) : ""}</span><span class="v"><small>${gr(l.w750)} گرم ۷۵۰${l.mode === "r" ? " · " + fa(l.amount) + " ریال" : ""}</small></span></a>`).join("")}</div>` : `<p class="empty">هنوز آبشده‌ای ثبت نشده.</p>`}</section>
    <p class="note">هر خرید یا فروش آبشده یک فاکتور با طرف‌حساب است؛ مبلغش به حساب ریالی او می‌رود و وزنش به موجودی آبشده‌ی مغازه.</p>`);
  page(MK.m && MK.m.items.mithqal && MK.m.items.mithqal.p);
  if (!MK.m) { await mkLoad(false); if (location.hash === "#/melt" && MK.m && MK.m.items.mithqal) page(MK.m.items.mithqal.p); }
}

// ---------- prices ----------
function pricesView() {
  const L = DB.all("prices").sort((a, b) => b.day - a.day || b.u - a.u).slice(0, 60), s = shop();
  shell("تعیین قیمت", `<form id="prc" class="card"><h2>قیمت امروز</h2><p class="note">قیمت هر گرم طلای ۱۸ عیار. فاکتورهای امروز با همین قیمت باز می‌شوند.</p>
    <div class="grid">${field("قیمت هر گرم (ریال)", "gram", moneyIn(todayPrice()), { num: 1 }).replace('class="num"', 'class="num money"')}<div class="f"><span>مثقال بازار (۴٫۶۰۸ گرم، عیار ۷۰۵)</span><b class="fixed" id="mq">${todayPrice() ? fa(todayPrice() * 4.3318) : "—"}</b></div></div>
    <button class="btn pri wide">ثبت قیمت امروز</button></form>
    <form id="dfl" class="card"><h2>پیش‌فرض‌های فاکتور</h2><div class="grid">${field("اجرت ٪", "wage", s.wage ? faDigits(s.wage) : "", { num: 1 })}${field("سود ٪", "profit", s.profit ? faDigits(s.profit) : "", { num: 1 })}${field("مالیات بر ارزش افزوده ٪", "tax", s.tax ? faDigits(s.tax) : "", { num: 1 })}</div><button class="btn wide">ذخیره</button></form>
    <section class="card"><h2>سابقه</h2>${L.length ? `<div class="list">${L.map(p => `<div class="row"><span class="t">${dstr(p.day)}</span><span class="v">${money(p.gram)}</span></div>`).join("")}</div>` : `<p class="empty">هنوز قیمتی ثبت نشده.</p>`}</section>`, { back: 1 });
  $("#prc").oninput = e => { const v = num(e.currentTarget.gram.value); $("#mq").textContent = v ? fa(v * 4.3318) : "—"; };
  $("#prc").onsubmit = e => { e.preventDefault(); const v = num(e.target.gram.value); if (!(v > 0)) return toast("قیمت را بنویسید", 1); DB.save("prices", { id: "p" + day(), day: day(), gram: r0(v), by: me().id }); toast("قیمت امروز ثبت شد"); pricesView(); };
  $("#dfl").onsubmit = e => { e.preventDefault(); const f = e.target; DB.save("settings", { ...shop(), id: "shop", wage: num(f.wage.value), profit: num(f.profit.value), tax: num(f.tax.value) }); toast("ذخیره شد"); };
}

// ---------- «بازار» (owner, 2026-12-02): Velor's own market page. Prices come from Velor's own feed (tools/market.mjs on the
// site workflow, every 10 minutes) as p/m.json (now and the last 48 hours) and p/mh.json (daily closes, two years). ----------
const MK = { m: null, h: null, at: 0, range: "2d" };
async function mkLoad(full) {
  const f = u => fetch(u + "?t=" + Date.now(), { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!MK.m || Date.now() - MK.at > 120000) { const m = await f("p/m.json"); if (m) { MK.m = m; MK.at = Date.now(); } }
  if (full && !MK.h) MK.h = await f("p/mh.json");
}
const mkPct = v => `<span class="mkc ${v > 0 ? "up" : v < 0 ? "dn" : ""}">${v > 0 ? "+" : v < 0 ? "−" : ""}${fa(Math.abs(v), 2)}٪</span>`;
function spark(P, w = 96, h = 30, dir) {
  if (!P || P.length < 2) return "";
  const xs = P.map(x => x[0]), ys = P.map(x => x[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = x => x1 === x0 ? w : (x - x0) / (x1 - x0) * w, Y = y => y1 === y0 ? h / 2 : h - 2 - (y - y0) / (y1 - y0) * (h - 4);
  return `<svg class="spark ${(dir ?? ys[ys.length - 1] - ys[0]) >= 0 ? "up" : "dn"}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${P.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + " " + Y(q[1]).toFixed(1)).join("")}"/></svg>`;
}
const mkVal = (k, v) => k === "ounce" ? fa(v, 2) + " <small>دلار</small>" : fa(v) + " <small>ریال</small>";
async function marketView() {
  if (!MK.m) shell("بازار", `<p class="empty">در حال گرفتن قیمت‌ها…</p>`);
  await mkLoad(false); if ((location.hash || "") !== "#/market") return;
  const m = MK.m; if (!m) return shell("بازار", `<p class="empty">قیمت‌ها نیامد. اینترنت را ببینید و دوباره باز کنید.</p>`);
  const I = m.items, g = I.g18, b = m.bubble, tp = todayPrice();
  const tile = k => { const x = I[k]; if (!x || !x.p) return ""; return `<a class="mkt" href="#/market/${k}"><span class="n">${esc(x.name)}${x.sub ? ` <small>${esc(x.sub)}</small>` : ""}</span><b>${mkVal(k, x.p)}</b>
    <span class="r">${mkPct(x.dp)}${b[k] && k !== "g18" ? `<em class="bub">حباب ${fa(b[k].pct, 1)}٪</em>` : ""}</span>${spark(m.pts[k], 96, 30, x.dp)}</a>`; };
  shell("بازار", `<a class="card mkhero" href="#/market/g18"><span class="n">طلای ۱۸ عیار · هر گرم</span><b>${cnt(g.p)} <small>ریال</small></b>
      <span class="r">${mkPct(g.dp)}<span>${g.d ? (g.d > 0 ? "+" : "−") + fa(Math.abs(g.d)) + " امروز" : ""}</span></span>${spark(m.pts.g18, 320, 56, g.dp)}
      <span class="mkline"><span>مثقال: ${fa(I.mithqal.p)}</span>${b.g18 ? `<span>حباب نسبت به انس جهانی: ${fa(b.g18.pct, 1)}٪</span>` : ""}</span></a>
    ${isOwner() && g.p ? `<div class="mkset">${tp === g.p ? `<p class="note">قیمت امروز فاکتورها همین است.</p>` : `<p class="note">قیمت امروز فاکتورها: ${tp ? fa(tp) + " ریال" : "ثبت نشده"}</p><button class="btn" data-act="mkset">ثبت ${fa(g.p)} به عنوان قیمت امروز</button>`}</div>` : ""}
    <h2 class="mkh">سکه</h2><div class="mkgrid">${["emami", "bahar", "nim", "rob", "gerami"].map(tile).join("")}</div>
    <h2 class="mkh">ارز و جهانی</h2><div class="mkgrid">${["usd", "eur", "aed", "ounce"].map(tile).join("")}</div>
    <p class="note mkfoot">منبع: tgju · به‌روزرسانی ${esc(new Date(m.at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }))}. حباب سکه یعنی قیمتش چقدر بیشتر از ارزش طلای خودش است.</p>`, { wide: 1 });
}
const RANGES = [["2d", "۲ روز"], ["1m", "ماه"], ["3m", "۳ ماه"], ["1y", "سال"], ["2y", "۲ سال"]];
async function marketItem(k) {
  await mkLoad(true); if ((location.hash || "") !== "#/market/" + k) return;
  const m = MK.m, x = m && m.items[k]; if (!x) return go("#/market");
  const days = { "1m": 31, "3m": 92, "1y": 366, "2y": 731 }[MK.range];
  let P = MK.range === "2d" ? m.pts[k] || [] : ((MK.h && MK.h.d[k]) || []).map(([d, v]) => [Date.parse(d) / 60000, v]);
  if (days) { const from = Date.now() / 60000 - days * 1440; P = P.filter(q => q[0] >= from); }
  if (MK.range === "2d" && P.length < 3 && MK.h) P = ((MK.h.d[k]) || []).slice(-7).map(([d, v]) => [Date.parse(d) / 60000, v]);
  const ys = P.map(q => q[1]), lo = ys.length ? Math.min(...ys) : 0, hi = ys.length ? Math.max(...ys) : 0, ch = ys.length > 1 ? (ys[ys.length - 1] - ys[0]) / ys[0] * 100 : 0, bb = m.bubble[k];
  shell(x.name, `<section class="card mkhero"><span class="n">${esc(x.name)}${x.sub ? ` · ${esc(x.sub)}` : ""}</span><b>${mkVal(k, x.p)}</b><span class="r">${mkPct(x.dp)}<span>امروز</span></span></section>
    <div class="seg mkr">${RANGES.map(([r, t]) => `<button data-act="mkr" data-k="${r}" class="${MK.range === r ? "on" : ""}">${t}</button>`).join("")}</div>
    <section class="card"><div id="mkch" class="mkch">${P.length > 1 ? "" : `<p class="empty">برای این بازه داده‌ای نیست.</p>`}</div>
      ${P.length > 1 ? `<div class="kpis mks"><div><small>کمترین</small><b>${k === "ounce" ? fa(lo, 2) : fa(lo)}</b></div><div><small>بیشترین</small><b>${k === "ounce" ? fa(hi, 2) : fa(hi)}</b></div><div><small>تغییر</small><b>${mkPct(ch)}</b></div></div>` : ""}</section>
    ${bb ? `<section class="card"><h2>حباب</h2><div class="kv"><span>${k === "g18" ? "ارزش جهانی هر گرم ۱۸ (انس × دلار)" : "ارزش طلای خالص سکه"}</span><b>${fa(bb.value)} ریال</b></div><div class="kv"><span>حباب</span><b>${fa(bb.r)} ریال · ${fa(bb.pct, 1)}٪</b></div></section>` : ""}`, { back: 1, wide: 1 });
  if (P.length > 1) chart($("#mkch"), P, k, MK.range === "2d");
}
// one line chart, drawn at the box's own width so it stays sharp; touch or hover shows the point
function chart(el, P, k, intraday) {
  const W = Math.max(280, el.clientWidth), H = 220, L = 6, R = 6, T = 14, B = 22, xs = P.map(q => q[0]), ys = P.map(q => q[1]);
  const x0 = xs[0], x1 = xs[xs.length - 1], y0 = Math.min(...ys), y1 = Math.max(...ys), pad = (y1 - y0) * 0.08 || y1 * 0.01 || 1;
  const X = x => L + (x - x0) / ((x1 - x0) || 1) * (W - L - R), Y = y => T + (1 - (y - (y0 - pad)) / ((y1 - y0) + 2 * pad)) * (H - T - B);
  const d = P.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + " " + Y(q[1]).toFixed(1)).join("");
  const lbl = t => { const dt = new Date(t * 60000); return intraday ? dt.toLocaleString("fa-IR", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : faDigits(J.str(J.dayOf(dt))); };
  const v = y => k === "ounce" ? fa(y, 2) : fa(y);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="نمودار ${esc(k)}"><defs><linearGradient id="mkg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${[0, .5, 1].map(f => { const yy = T + f * (H - T - B); return `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="gl"/>`; }).join("")}
    <path d="${d}L${X(x1).toFixed(1)} ${H - B}L${X(x0).toFixed(1)} ${H - B}Z" fill="url(#mkg)"/><path d="${d}" class="ln"/>
    <text x="${L}" y="${H - 6}" text-anchor="start" class="ax">${lbl(x0)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="ax">${lbl(x1)}</text>
    <g id="mkp" style="display:none"><line class="cur" y1="${T}" y2="${H - B}"/><circle r="4.5" class="dot"/></g></svg><div class="mktip" id="mktip" hidden></div>`;
  const svg = $("svg", el), g = $("#mkp", el), tip = $("#mktip", el);
  const at = ev => { const r = svg.getBoundingClientRect(), px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) * W / r.width;
    let i = 0, best = 1e9; P.forEach((q, j) => { const dd = Math.abs(X(q[0]) - px); if (dd < best) { best = dd; i = j; } });
    const q = P[i], cx = X(q[0]), cy = Y(q[1]); g.style.display = ""; $("line", g).setAttribute("x1", cx); $("line", g).setAttribute("x2", cx); $("circle", g).setAttribute("cx", cx); $("circle", g).setAttribute("cy", cy);
    tip.hidden = false; tip.innerHTML = `<b>${v(q[1])}</b><span>${lbl(q[0])}</span>`; tip.style.left = Math.min(Math.max(cx / W * 100, 14), 86) + "%"; };
  svg.addEventListener("pointermove", at); svg.addEventListener("touchmove", at, { passive: true }); svg.addEventListener("pointerdown", at);
  svg.addEventListener("pointerleave", () => { g.style.display = "none"; tip.hidden = true; });
}

// ---------- more, settings, users ----------
function moreView() {
  // the same groups as the side menu; what the bottom bar already shows (home, invoices, parties, report) is not repeated
  const G = NAVG.map(([g, L]) => [g, L.map(navItem).filter(n => navSeen(n) && /\bd\b/.test(n[4]) && n[0] !== "#/help")]).filter(([, L]) => L.length), H = navItem("#/help");
  shell("بیشتر", `<div class="list"><a class="row mrow mhelp" href="#/help"><span class="t"><svg viewBox="0 0 24 24"><path d="${H[2]}"/></svg>راهنما</span><span class="s">راهنمای هر بخش برنامه</span></a></div>
    ${G.map(([g, L]) => `<section class="mgrp"><h2 class="sgrp">${g}</h2><div class="list">${L.map(([h, t, d]) => `<a class="row mrow" href="${h}"><span class="t"><svg viewBox="0 0 24 24"><path d="${d}"/></svg>${MORE_T[h] || t}</span></a>`).join("")}</div></section>`).join("")}
    <section class="mgrp"><div class="list"><button class="row" data-act="logout"><span class="t">خروج (${esc(me().name)})</span></button><button class="row" data-act="theme"><span class="t">حالت روشن / تیره</span></button></div></section>`);
}
function settingsView() {
  const s = shop(), m = PM();
  shell("تنظیمات چاپ", `<form id="stf" class="stack"><section class="card"><h2>مغازه</h2><div class="grid">${field("نام مغازه", "name", s.name || "ولور", { wide: 1 })}
    <label class="f wide"><span>توضیحات پایین فاکتور (هر خط یک بند)</span><textarea name="terms" rows="4">${esc(s.terms || "")}</textarea></label>${field("جمله‌ی پایان فاکتور", "thanks", s.thanks, { wide: 1 })}</div></section>
    <section class="card"><h2>جای سربرگ روی کاغذ A5</h2><p class="note">فاکتور روی سربرگ چاپ‌شده‌ی مغازه چاپ می‌شود. بنویسید چند میلی‌متر از بالا و پایین برگه را سربرگ گرفته؛ فاکتور فقط بین این دو چاپ می‌شود و اگر جا نشد به برگه‌ی دوم می‌رود (با همین فاصله‌ها). برگه‌ی A5 ‏۲۱۰ میلی‌متر بلندی و ۱۴۸ میلی‌متر پهنا دارد.</p>
    <div class="grid">${field("از بالا (میلی‌متر)", "top", fa(m.top, 1), { num: 1 })}${field("از پایین (میلی‌متر)", "bottom", fa(m.bottom, 1), { num: 1 })}${field("حاشیه‌ی دو کناره (میلی‌متر)", "side", fa(m.side, 1), { num: 1 })}</div>
    <p class="note">در پنجره‌ی چاپ مرورگر: کاغذ A5، و اندازه ۱۰۰٪ (Actual size). حاشیه‌ها را خود اپ می‌دهد.</p></section>
    <div class="actions"><button class="btn pri">ذخیره</button></div></form>`, { back: 1 });
  $("#stf").onsubmit = e => { e.preventDefault(); const f = e.target, t = num(f.top.value), b = num(f.bottom.value), sd = num(f.side.value);
    if (t < 0 || b < 0 || sd < 0 || t + b > 170 || sd > 40) return toast("این فاصله‌ها جای فاکتور را نمی‌گذارند؛ از بالا و پایین با هم کمتر از ۱۷ سانت باشد", 1);
    DB.save("settings", { ...shop(), id: "shop", name: f.name.value.trim() || "ولور", terms: f.terms.value.trim(), thanks: f.thanks.value.trim(), mTop: Math.round(t * 10) / 10, mBottom: Math.round(b * 10) / 10, mSide: Math.round(sd * 10) / 10 }); toast("ذخیره شد"); };
}
/* «پنل مدیر» (owner, 2026-11-29: the shop's own people take it over and must be able to run it): add a manager or a seller,
   remove a user (only here, only a manager), and add a device: a link and a QR code that carry this device's GitHub key,
   so a new phone joins by scanning it, with nothing typed. */
function usersView() {
  const L = DB.all("users").sort((a, b) => (a.role === "owner" ? 0 : 1) - (b.role === "owner" ? 0 : 1) || a.name.localeCompare(b.name, "fa")), add = S.uAdd || "";
  shell("پنل مدیر", `<section class="card"><h2>کاربران</h2><p class="note">مدیر همه‌ی بخش‌ها را می‌بیند. فروشنده فقط فاکتور فروش و خرید از مشتری می‌زند و طرف‌حساب ثبت می‌کند؛ اسمش خودکار روی فاکتورش می‌نشیند.</p>
    <div class="list">${L.map(u => `<div class="row"><span class="t">${esc(u.name)}<em class="tag">${u.role === "owner" ? "مدیر" : "فروشنده"}</em>${u.off ? `<em class="tag off">غیرفعال</em>` : ""}${u.id === me().id ? `<em class="tag">شما</em>` : ""}</span>
      <span class="btns"><button class="btn sm" data-act="upin" data-id="${u.id}">نام و رمز</button>${keyList().some(e => e.u === u.id) ? `<small class="sub">✓ از هر دستگاهی</small>` : ""}${u.rq ? `<small class="sub">✓ سؤال فراموشی</small>` : ""}${u.id !== me().id ? `<button class="btn sm ghost" data-act="uoff" data-id="${u.id}">${u.off ? "فعال کن" : "غیرفعال"}</button><button class="btn sm danger" data-act="udel" data-id="${u.id}">حذف</button>` : ""}</span></div>`).join("")}</div></section>
    <div class="quick"><button class="btn${add === "owner" ? " pri" : ""}" data-act="uadd" data-r="owner">+ افزودن مدیر</button><button class="btn${add === "seller" ? " pri" : ""}" data-act="uadd" data-r="seller">+ افزودن فروشنده</button></div>
    ${add ? `<form id="uf" class="card"><h2>${add === "owner" ? "مدیر جدید" : "فروشنده‌ی جدید"}</h2><div class="grid">${field("نام", "n", "", { req: 1 })}${field("رمز", "p", "", { type: "password", ph: "رمز" })}</div><p class="note">با رمز ۸ حرفی (حرف و عدد) از هر دستگاهی وارد می‌شود؛ رمز ۴ تا ۸ رقمی فقط روی دستگاه‌های مغازه.</p><button class="btn pri wide">افزودن</button></form>` : ""}
    <section class="card"><h2>دستگاه‌ها</h2>${DB.info().connected ? `<p class="note">برای وصل کردن گوشی یا کامپیوتر تازه، «افزودن دستگاه» را بزنید و کد را با دوربین آن دستگاه اسکن کنید (یا لینک را برایش بفرستید). بعد با اسم و رمز خودش وارد می‌شود.</p>
      <button class="btn pri wide" data-act="adddev">+ افزودن دستگاه</button><div id="dev"></div>` : `<p class="note">این دستگاه به گیت‌هاب وصل نیست؛ اول از «همگام‌سازی و پشتیبان» وصلش کنید.</p>`}</section>`, { back: 1 });
  if (S.devOpen && $("#dev")) showDevice(); // stays open when another device's change repaints the page
  const f = $("#uf"); if (!f) return; f.n.focus();
  f.onsubmit = async e => { e.preventDefault(); const n = f.n.value.trim(), p = pw(f.p.value);
    if (!n || !pinOk(p)) return toast("رمز: " + PWHELP, 1);
    if (DB.all("users").some(u => u.name === n)) return toast("این نام هست", 1);
    await savePass({ name: n, role: add }, p); S.uAdd = ""; toast(add === "owner" ? "مدیر اضافه شد" : "فروشنده اضافه شد"); usersView(); };
}
let qrLib = null;
const loadQr = () => qrLib || (qrLib = new Promise((ok, bad) => { if (window.qrcode) return ok(window.qrcode); const s = document.createElement("script"); s.src = "js/vendor/qrcode.min.js"; s.onload = () => ok(window.qrcode); s.onerror = bad; document.head.append(s); }));
async function showDevice() {
  const L = DB.joinLink(), box = $("#dev"); let svg = "";
  try { const q = (await loadQr())(0, "M"); q.addData(L); q.make(); svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch {}
  box.innerHTML = `${svg ? `<div class="qr">${svg}</div>` : ""}<div class="quick"><button class="btn" data-act="devcopy">کپی لینک</button>${navigator.share ? `<button class="btn" data-act="devshare">فرستادن لینک</button>` : ""}</div>
    <p class="note">این کد و لینک کلید دسترسی به حساب‌هاست؛ فقط به دستگاه‌های خود مغازه بدهید و جایی منتشر نکنید.</p>`;
}
/* backup on a flash drive or hard disk (owner 2026-12-08: the app will run offline on the shop's own computer; when that
   computer changes, the backup brings everything back with no internet). Chrome/Edge (Windows): pick a folder on the drive
   once; a file is written there every day (one per day, older days kept). Elsewhere (iPhone, Safari) the file is saved by hand. */
const FSDB = () => new Promise((ok, no) => { const r = indexedDB.open("vellor-fs", 1); r.onupgradeneeded = () => r.result.createObjectStore("h"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const fsMem = {}; // this session's copy (and the only one where a handle cannot be stored)
async function fsGet(k) { if (fsMem[k]) return fsMem[k]; try { const d = await FSDB(); return await new Promise(ok => { const q = d.transaction("h").objectStore("h").get(k); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch { return null; } }
async function fsPut(k, v) { fsMem[k] = v; try { const d = await FSDB(); await new Promise(ok => { const t = d.transaction("h", "readwrite"); t.objectStore("h").put(v, k); t.oncomplete = ok; t.onerror = ok; }); } catch {} }
const bkName = () => `vellor-${J.str(day()).replace(/\//g, "-")}.json`;
async function bkWrite(dir) { const fh = await dir.getFileHandle(bkName(), { create: true }), w = await fh.createWritable(); await w.write(await DB.exportAll()); await w.close(); lsSet("vellor.bkAt", String(Date.now())); lsSet("vellor.bkErr", null); }
let bkBusy = false;
async function autoBackup() { // quietly, at most every 6 hours, only while the folder is still allowed and the drive is plugged in
  if (bkBusy || !window.showDirectoryPicker || Date.now() - (+lsGet("vellor.bkAt") || 0) < 6 * 3600e3 || Date.now() - (+lsGet("vellor.bkTry") || 0) < 15 * 60e3) return;
  bkBusy = true; lsSet("vellor.bkTry", String(Date.now()));
  try { const dir = await fsGet("dir"); if (dir && (await dir.queryPermission({ mode: "readwrite" })) === "granted") await bkWrite(dir); } catch { lsSet("vellor.bkErr", "1"); } finally { bkBusy = false; }
}
const bkWhen = () => { const t = +lsGet("vellor.bkAt"); return t ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(t)) : "هنوز گرفته نشده"; };
async function restoreFrom(file, after) { try { await DB.importAll(file); toast("اطلاعات پشتیبان بالا آمد"); after && after(); } catch { toast("این فایل پشتیبان ولور نیست", 1); } }
async function backupCard() {
  const dir = window.showDirectoryPicker ? await fsGet("dir") : null, perm = dir ? await dir.queryPermission({ mode: "readwrite" }).catch(() => "denied") : "";
  return `<section class="card"><h2>پشتیبان روی فلش یا هارد</h2><p class="note">یک فایل از همه‌ی اطلاعات و عکس‌ها. اگر کامپیوتر عوض شد یا خراب شد، با همین فایل همه‌چیز بدون اینترنت روی دستگاه تازه برمی‌گردد. بهتر است روی فلش یا هارد جدا باشد، نه فقط روی خود کامپیوتر.</p>
    <div class="kv"><span>آخرین پشتیبان</span><b>${bkWhen()}</b></div>
    ${window.showDirectoryPicker ? (dir ? `<div class="kv"><span>پوشه‌ی پشتیبان</span><b dir="auto">${esc(dir.name)}</b></div>
      ${perm === "granted" ? `<p class="note">هر روز خودکار یک فایل در این پوشه ذخیره می‌شود (هر روز یک فایل جدا). اگر فلش جدا باشد، دفعه‌ی بعد که وصل شد ادامه می‌دهد.${lsGet("vellor.bkErr") ? " <b>آخرین بار فلش یا هارد پیدا نشد.</b>" : ""}</p>`
        : `<p class="note">ویندوز برای نوشتن در این پوشه دوباره اجازه می‌خواهد.</p><button class="btn pri wide" data-act="bkgrant">اجازه به پوشه‌ی پشتیبان</button>`}
      <div class="quick"><button class="btn${perm === "granted" ? " pri" : ""}" data-act="bknow">پشتیبان الان</button><button class="btn ghost" data-act="bkpick">عوض کردن پوشه</button><button class="btn ghost" data-act="bksave">ذخیره در جای دیگر</button></div>`
      : `<button class="btn pri wide" data-act="bkpick">انتخاب فلش یا هارد برای پشتیبان</button><p class="note">پوشه‌ای روی فلش یا هارد انتخاب کنید و اجازه‌ی ذخیره بدهید؛ از آن به بعد هر روز خودکار پشتیبان می‌گیرد.</p>
        <button class="btn ghost wide" data-act="bksave">فقط یک بار: ذخیره‌ی فایل پشتیبان</button>`)
    : `<button class="btn pri wide" data-act="bksave">ذخیره‌ی فایل پشتیبان</button><p class="note">روی آیفون فایل را در «Files» یا روی فلش ذخیره کنید. پشتیبان خودکار روی پوشه فقط در کروم و اج ویندوز هست.</p>`}</section>
    <section class="card"><h2>بالا آوردن از پشتیبان</h2><p class="note">فایل پشتیبان را از فلش یا هارد انتخاب کنید. اطلاعات آن با اطلاعات این دستگاه یکی می‌شود و چیزی پاک نمی‌شود. اینترنت لازم نیست.</p>
      <label class="btn wide"><input type="file" accept=".json,application/json" id="imp" hidden>انتخاب فایل پشتیبان</label></section>`;
}
async function saveBackupFile() { // one file, saved where the person picks (Chrome/Edge), or downloaded
  const bl = await DB.exportAll();
  if (window.showSaveFilePicker) { try { const fh = await showSaveFilePicker({ suggestedName: bkName(), types: [{ description: "پشتیبان ولور", accept: { "application/json": [".json"] } }] }), w = await fh.createWritable(); await w.write(bl); await w.close(); } catch { return false; } }
  else { const u = URL.createObjectURL(bl), x = document.createElement("a"); x.href = u; x.download = bkName(); x.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  lsSet("vellor.bkAt", String(Date.now())); toast("پشتیبان ذخیره شد"); return true;
}
async function quickBackup() { // to the backup folder when there is one, else a file saved by hand
  const dir = window.showDirectoryPicker ? await fsGet("dir") : null; if (!dir) return saveBackupFile();
  try { if ((await dir.requestPermission({ mode: "readwrite" })) === "granted") { await bkWrite(dir); toast("پشتیبان ذخیره شد"); return true; } } catch { lsSet("vellor.bkErr", "1"); }
  toast("فلش یا هارد پیدا نشد؛ وصلش کنید و دوباره بزنید", 1); return false;
}
/* closing the Windows app (owner 2026-12-08): when something changed since the last backup, ask first: back up, or leave without.
   A browser shows only its own fixed «Leave site?» box; the app's box opens right behind it (in the exe it is the only box). */
DB.subscribe(w => { if (w === "data") lsSet("vellor.chg", String(Date.now())); });
const needBk = () => (+lsGet("vellor.chg") || 0) > (+lsGet("vellor.bkAt") || 0);
let leaving = false;
// only in the Windows app (owner 2026-12-08): the future exe, or the app installed from Chrome/Edge on Windows; never in a browser tab, iPhone or Mac
const winApp = () => !!window.vellorDesktop || /VellorDesktop/.test(navigator.userAgent) || (/Windows/.test(navigator.userAgent) && matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay)").matches);
addEventListener("beforeunload", e => { if (leaving || !winApp() || !me() || !needBk()) return; e.preventDefault(); e.returnValue = ""; setTimeout(exitDlg, 0); });
function exitDlg() {
  if ($("dialog.exitdlg")) return; const d = document.createElement("dialog"); d.className = "sheet-dlg exitdlg";
  d.innerHTML = `<div class="stack"><div class="udh"><span class="uav">!</span><div><h2>قبل از بستن، پشتیبان بگیرید</h2><small class="sub">آخرین پشتیبان: ${bkWhen()}</small></div></div>
    <p class="note">از آخرین پشتیبان، اطلاعات تازه ثبت شده. اگر این کامپیوتر خراب یا عوض شود، اطلاعات بدون پشتیبان برنمی‌گردد.</p>
    <button type="button" class="btn pri wide" data-x="bk">پشتیبان بگیر و خارج شو</button><button type="button" class="btn danger wide" data-x="out">بدون پشتیبان خارج شو</button><button type="button" class="btn ghost wide" data-x="stay">برگرد به برنامه</button><p class="note" id="exn"></p></div>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  d.onclick = async e => { const b = e.target.closest("[data-x]"); if (!b) return; const x = b.dataset.x;
    if (x === "stay") return d.close();
    if (x === "bk" && !(await quickBackup())) return;
    leaving = true; window.close(); setTimeout(() => { const n = $("#exn", d); if (n) n.textContent = (x === "bk" ? "پشتیبان گرفته شد. " : "") + "حالا دوباره دکمه‌ی بستن برنامه را بزنید؛ دیگر چیزی نمی‌پرسد."; }, 300); };
}
function syncView() {
  const i = DB.info();
  shell("همگام‌سازی و پشتیبان", `<section class="card"><h2>همگام‌سازی دستگاه‌ها</h2>
    <div class="kv"><span>وضعیت</span><b>${{ ok: "همگام است", sync: "در حال همگام‌سازی…", offline: "اینترنت نیست؛ تغییرها بعداً فرستاده می‌شوند", error: "خطا در همگام‌سازی", auth: "کلید گیت‌هاب معتبر نیست", local: "فقط روی همین دستگاه" }[i.status]}</b></div>
    ${i.lastSync ? `<div class="kv"><span>آخرین همگام‌سازی</span><b>${new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(i.lastSync))}</b></div>` : ""}${i.waiting ? `<div class="kv"><span>در صف ارسال</span><b>${fa(i.waiting)}</b></div>` : ""}
    ${i.connected ? `<div class="quick"><button class="btn pri" data-act="syncnow">همگام‌سازی الان</button>${isOwner() ? `<a class="btn" href="#/users">افزودن دستگاه</a>` : ""}</div><p class="note" id="jl"></p>`
      : `<a class="btn pri wide" href="#/connect">اتصال به گیت‌هاب</a>`}</section>
    <div id="bkc"></div>`, { back: 1 });
  if (isOwner()) backupCard().then(h => { const c = $("#bkc"); if (!c) return; c.innerHTML = h; const imp = $("#imp", c);
    imp.onchange = () => imp.files[0] && conf("اطلاعات این فایل پشتیبان با اطلاعات این دستگاه یکی شود؟") && restoreFrom(imp.files[0], () => syncView()); });
}

// ---------- new-document sheet ----------
function newDocSheet() {
  const d = document.createElement("dialog"); d.className = "sheet-dlg";
  d.innerHTML = `<form method="dialog"><h2>سند جدید</h2><div class="list">
    <a class="row" href="#/inv/new"><span class="t">فاکتور</span><span class="s">فروش، خرید از مشتری، دریافت کالا، آبشده، ارز و پول در یک فاکتور</span></a>
    ${isOwner() ? `<a class="row" href="#/expense/new"><span class="t">هزینه‌ی مغازه</span></a><a class="row" href="#/product/new/edit"><span class="t">کالای جدید</span></a>` : ""}
    <a class="row" href="#/inv/new?melt=in"><span class="t">خرید آبشده</span></a><a class="row" href="#/inv/new?melt=out"><span class="t">فروش آبشده</span></a>
    <a class="row" href="#/party/new/edit"><span class="t">طرف‌حساب جدید</span></a></div><button class="btn ghost wide">بستن</button></form>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove(); d.onclick = e => { if (e.target === d || e.target.closest("a")) d.close(); };
}

// ---------- actions ----------
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act, id = b.dataset.id;
  const conf = m => confirm(m);
  switch (a) {
    case "back": S.inv = null; back(); break;
    case "fit": S.fit = b.dataset.k; fiView(); break;
    case "help": openHelp(b.dataset.k); break;
    case "fiside": S.fis = b.dataset.k; fiView(); break;
    case "fdm": S.fdm = Math.min(0, (S.fdm || 0) + +b.dataset.k); fiProfit(); break;
    case "fdt": S.fdt = b.dataset.k; fiProfit(); break;
    case "fdw": S.fdw = b.dataset.k; fiProfit(); break;
    case "logc": S.logc = b.dataset.k; S.logn = 100; logView(); break;
    case "logmore": S.logn = (S.logn || 100) + 200; logView(); break;
    case "logarch": { const T = Date.now() - 365 * 864e5, n = DB.logEntries().filter(x => x.at < T).length;
      if (!n) return toast("ورودی قدیمی‌تر از یک سال نیست");
      if (!conf(`${fa(n)} ورودی قدیمی‌تر از یک سال در یک فایل ذخیره و از تاریخچه‌ی اپ برداشته می‌شود. فایل را نگه دارید؛ با «بازگردانی پشتیبان» برمی‌گردد. ادامه؟`)) break;
      const r = DB.archiveLog(T); if (r) { const u = URL.createObjectURL(r.file), x = document.createElement("a"); x.href = u; x.download = `vellor-log-archive-${J.str(day()).replace(/\//g, "-")}.json`; x.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast(`${fa(r.n)} ورودی بایگانی شد`); }
      logView(); break; }
    case "histback": { const [c, rid, eid] = [b.dataset.c, b.dataset.r, b.dataset.e], h = DB.history(c, rid).find(x => x.e.id === eid);
      if (!h || !h.before || DB.get(c, rid)) return toast("این مورد الان وجود دارد", 1);
      if (conf("این مورد دوباره برگردد؟ (در تاریخچه به‌عنوان «ساخته شد» ثبت می‌شود)")) { DB.save(c, { ...h.before, id: rid }); toast("برگشت"); histView(c, rid); } break; }
    case "newdoc": newDocSheet(); break;
    case "syncinfo": go("#/sync"); break;
    case "localonly": lsSet("vellor.local", "1"); render(); break;
    case "pkind": S.pk = b.dataset.k; partiesView(); break;
    case "ikind": S.ik = b.dataset.k; invoicesView(); break;
    case "pcat": S.pc = b.dataset.k; productsView(); break;
    case "pfilt": S.pf = b.dataset.k; partiesView(); break;
    case "rk": S.rk = b.dataset.k; S.ro = 0; reportView(); break;
    case "rt": S.rt = b.dataset.k; reportView(); break;
    case "ro": S.ro = Math.min(0, (S.ro || 0) + +b.dataset.n); reportView(); break;
    case "xo": S.xo = Math.min(0, (S.xo || 0) + +b.dataset.n); expensesView(); break;
    case "pick": onPick && onPick(id); $("#pp").outerHTML = partyPicker(id); if (S.inv && $("#inv") && S.invFor === "new" && ![...S.inv.sale, ...S.inv.recv].some(l => +l.weight > 0) && defMode() !== S.inv.kind) { setKind(defMode()); reInv(); } break;
    case "ikindset": setKind(b.dataset.k); reInv(); break;
    case "idoc": S.inv.doc = b.dataset.k; reInv(); break;
    case "rowdir": { const l = S.inv[b.dataset.s][+b.dataset.i]; if (l) { l.dir = b.dataset.v; paintSec(b.dataset.s); } break; }
    case "secadd": { const k = b.dataset.s; if (secShown(k) && !S.secShut[k]) { $("#sec-" + k)?.scrollIntoView({ block: "start", behavior: "smooth" }); break; }
      S.secOn[k] = 1; S.secShut[k] = 0; if (ROWSEC.includes(k) && k !== "pays" && !S.inv[k].length) S.inv[k].push(blankRow(k));
      paintSec(k); const sec = $("#sec-" + k); if (sec) { sec.scrollIntoView({ block: "start", behavior: "smooth" }); setTimeout(() => { const x = $("input:not([disabled]),select", $(".ibody", sec)); if (x) x.focus({ preventScroll: true }); }, 350); } break; }
    case "sectog": { const k = b.dataset.s, open = !S.secShut[k];
      if (open && k !== "meta" && k !== primary() && !secUsedFilled(k)) { S.secOn[k] = 0; if (ROWSEC.includes(k)) S.inv[k] = []; paintSec(k); break; }
      S.secShut[k] = open; paintSec(k); if (!open) $("#sec-" + k)?.scrollIntoView({ block: "start", behavior: "smooth" }); break; }
    case "pclear": onPick && onPick(""); $("#pp").outerHTML = partyPicker(""); bindPartyPicker(onPick); break;
    case "pnew": S.pickReturn = location.hash; go("#/party/new/edit?name=" + encodeURIComponent(($("#pq") || {}).value || "")); break;
    case "settle": settleInv(); break;
    case "addrow": { const sec = b.dataset.s, row = blankRow(sec), dd = b.dataset.d; if (dd === "disc") Object.assign(row, { method: "disc", dir: "in" }); else if (dd === "fx") Object.assign(row, { method: "fx", dir: "in", cur: "usd", n: "", rate: "" }); else if (dd === "pctr" || dd === "pctg") Object.assign(row, { method: "pct", u: dd === "pctg" ? "g" : "r", dir: "in", pct: "" }); else if (dd) Object.assign(row, dd === "g" ? { mode: "g", dir: "in" } : { mode: "r", dir: dd }); S.inv[sec].push(row); paintSec(sec); const L = $$(`#sec-${sec} .line`); if (L.length) { L[L.length - 1].scrollIntoView({ block: "center", behavior: "smooth" }); const x = $("input,select", L[L.length - 1]); if (x && sec !== "sale") x.focus({ preventScroll: true }); } break; }
    case "addmodel": { const l = S.inv.recv[+b.dataset.i]; l.models.push({ size: "", qty: 1, weight: "" }); paintSec("recv"); const L = $$(`#sec-recv .line[data-i="${b.dataset.i}"] [name=m_size]`); if (L.length) L[L.length - 1].focus(); break; }
    case "delmodel": S.inv.recv[+b.dataset.i].models.splice(+b.dataset.m, 1); paintSec("recv"); break;
    case "theme": { const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; setTheme(dark ? "light" : "dark"); break; }
    case "delrow": S.inv[b.dataset.s].splice(+b.dataset.i, 1); paintSec(b.dataset.s); break;
    case "addvar": S.vars.push({ id: DB.newId(), size: "", weight: "", open: "" }); $("#vars").innerHTML = varsHTML(); break;
    case "delvar": S.vars.splice(+b.dataset.i, 1); $("#vars").innerHTML = varsHTML(); break;
    case "catren": { const set = b.dataset.set || "cats", all = catAll(set), c = all.find(x => x.k === b.dataset.k), n = (prompt("نام تازه‌ی دسته", c.name) || "").trim(); if (!n || n === c.name) break;
      if (all.some(x => !x.off && x.k !== c.k && x.name === n)) { toast("این دسته هست", 1); break; }
      DB.save("settings", { id: set, list: all.map(x => x.k === c.k ? { ...x, name: n } : x) }); catsView(set); break; }
    case "catdel": { const set = b.dataset.set || "cats", all = catAll(set), c = all.find(x => x.k === b.dataset.k); if (!conf(`دسته‌ی «${c.name}» حذف شود؟`)) break;
      DB.save("settings", { id: set, list: all.map(x => x.k === c.k ? { ...x, off: true } : x) }); catsView(set); break; }
    case "delinv": if (conf("این فاکتور حذف شود؟ کالاهایش به موجودی برمی‌گردد (یا از آن بیرون می‌رود).")) { DB.remove("invoices", id); S.inv = null; toast("حذف شد"); go("#/invoices"); } break;
    case "delparty": { const used = DB.all("invoices").some(i => i.partyId === id) || DB.all("payments").some(p => p.partyId === id); if (used) return toast("این طرف‌حساب سند دارد؛ اول سندهایش را حذف کنید", 1); if (conf("حذف شود؟")) { DB.remove("parties", id); go("#/parties"); } break; }
    case "delprod": if (DB.all("invoices").some(i => (normalize(i).items || []).some(l => l.productId === id))) return toast("این کالا در فاکتورها آمده و حذف نمی‌شود", 1); if (conf("این کالا حذف شود؟")) { DB.remove("products", id); go("#/products"); } break;
    case "psopen": S.psOpen = S.psOpen === id ? "" : id; render(); break;
    case "psadd": { const n = (prompt("نام پی (مثلاً «پس» یا «کیف پول»)") || "").trim(); if (!n) break; const R0 = psRec();
      if (PS.services(R0).some(v => v.name === n)) { toast("این نام هست", 1); break; }
      DB.save("settings", { ...R0, id: PS.SET_ID, list: (R0.list || []).concat({ id: PS.PREFIX + DB.newId(), name: n }) }); syncSvc(); toast("اضافه شد"); render(); break; }
    case "psren": { const R0 = psRec(), v = (R0.list || []).find(x => x.id === id); if (!v) break; const n = (prompt("نام تازه", v.name) || "").trim(); if (!n) break;
      DB.save("settings", { ...R0, list: R0.list.map(x => x.id === id ? { ...x, name: n } : x) }); syncSvc(); render(); break; }
    case "psdel": { const R0 = psRec(); if (DB.all("invoices").some(i => (i.pays || []).some(p => p.method === id)) || (R0.settles || []).some(x => x.svc === id)) { toast("با این پی پرداخت ثبت شده؛ حذف نمی‌شود", 1); break; }
      if (conf("این پی حذف شود؟")) { DB.save("settings", { ...R0, list: (R0.list || []).filter(x => x.id !== id) }); delete PAY[id]; delete PAYX[id]; TRACK.delete(id); render(); } break; }
    case "psset": { const R0 = psRec(), banks = accts().filter(a => !a.off && a.k === "bank"); if (!banks.length) break;
      const X = PS.ledger(DB.all("invoices"), R0).list.find(v => v.id === id) || { owedR: 0 };
      const a = r0(num(prompt(`مبلغی که ${PAY[id] || "پی"} به حساب مغازه ریخت (ریال)`, X.owedR > 0 ? fa(X.owedR) : "") || 0)); if (!(a > 0)) break;
      const acct = banks.length === 1 ? banks[0].id : (banks[(+latin(prompt(banks.map((b, n) => `${fa(n + 1)}: ${b.name}`).join("\n") + "\nبه کدام حساب؟ شماره را بنویسید", "۱")) || 1) - 1] || banks[0]).id;
      const dd = J.parse(prompt("تاریخ", dstr(day())) || "") || day();
      DB.save("settings", { ...R0, id: PS.SET_ID, settles: (R0.settles || []).concat({ id: DB.newId(), svc: id, amount: a, acct, day: dd, by: me().id, t: Date.now() }) }); toast("تسویه ثبت شد"); render(); break; }
    case "pssetdel": { const R0 = psRec(); if (conf("این تسویه حذف شود؟")) { DB.save("settings", { ...R0, settles: (R0.settles || []).filter(x => x.id !== id) }); render(); } break; }
    case "xferdel": if (conf("این جابه‌جایی حذف شود؟")) { DB.save("settings", { id: "xfers", list: xfers().filter(x => x.id !== id) }); render(); } break;
    case "acctadd": { const k = b.dataset.k, n = (prompt({ bank: "نام حساب بانکی (مثلاً ملت ۱۲۳۴)", cash: "نام صندوق", pos: "نام کارتخوان" }[k]) || "").trim(); if (!n) break;
      const o = k === "pos" ? 0 : r0(num(prompt("موجودی امروز این حساب (ریال)؛ اگر نمی‌دانید خالی بگذارید", "") || 0)); saveAccts(accts().concat({ id: DB.newId(), k, name: n, open: o })); toast("اضافه شد"); render(); break; }
    case "acctedit": { const L = accts(), a = L.find(x => x.id === id), n = (prompt("نام حساب", a.name) || "").trim(); if (!n) break;
      const o = a.k === "pos" ? 0 : r0(num(prompt("موجودی اول این حساب (ریال)", a.open ? fa(a.open) : "") || 0)); saveAccts(L.map(x => x.id === id ? { ...x, name: n, open: o } : x)); render(); break; }
    case "acctdel": { const L = accts(), a = L.find(x => x.id === id); if (!conf(`«${a.name}» حذف شود؟ پرداخت‌های قبلی‌اش در گزارش‌ها می‌ماند.`)) break;
      const used = DB.all("invoices").some(i => (i.pays || []).some(p => p.acct === id || p.dep === id)) || DB.all("expenses").some(x => x.acct === id) || xfers().some(x => x.from === id || x.to === id);
      saveAccts(used ? L.map(x => x.id === id ? { ...x, off: 1 } : x) : L.filter(x => x.id !== id)); render(); break; }
    case "toacc": { S.inv.pays.push({ dir: "in", method: "pl", amount: +b.dataset.v }); paintSec("pays"); paintTotals(); toast("اضافه به سود و زیان انباشته رفت"); break; }
    case "delexp": if (conf("این هزینه حذف شود؟")) { DB.remove("expenses", id); go("#/expenses"); } break;
    case "cam": openCamera(); break;
    case "rmid": S.idPhoto = ""; $("#idb").innerHTML = idBox(); b.remove(); break;
    case "print": window.print(); break;
    case "mkset": { const g = MK.m && MK.m.items.g18.p; if (!g || !isOwner()) break; DB.save("prices", { id: "p" + day(), day: day(), gram: r0(g), by: me().id }); toast("قیمت امروز ثبت شد"); marketView(); break; }
    case "mkr": MK.range = b.dataset.k; marketItem(location.hash.split("/")[2]); break;
    case "pmode": { const bw = b.dataset.m === "bw"; lsSet("vellor.print", bw ? "bw" : "c"); $$(".paper").forEach(x => x.classList.toggle("bw", bw)); $$(".pmode button").forEach(x => { const on = (x.dataset.m === "bw") === bw; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); }); break; }
    case "logout": if (lsGet("vellor.user")) lsSet("vellor.lastUser", lsGet("vellor.user")); lsSet("vellor.user", null); render(); break;
    case "theme": { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = t; lsSet("vellor.theme", t); break; }
    case "syncnow": await DB.sync(); syncView(); break;
    case "joinlink": { const L = DB.joinLink(); let ok = false; try { await navigator.clipboard.writeText(L); ok = true; } catch {} if (!ok && navigator.share) { try { await navigator.share({ url: L }); ok = true; } catch {} }
      $("#jl").textContent = ok ? "لینک کپی شد. فقط برای دستگاه‌های خود مغازه بفرستید؛ هر کس این لینک را داشته باشد به حساب‌ها دسترسی دارد." : L; break; }
    case "bksave": if (await saveBackupFile()) syncView(); break;
    case "bkpick": { let dir; try { dir = await showDirectoryPicker({ id: "vellor-backup", mode: "readwrite" }); } catch { break; }
      await fsPut("dir", dir); try { await bkWrite(dir); toast("پوشه انتخاب شد و اولین پشتیبان ذخیره شد"); } catch { toast("در این پوشه نمی‌شود نوشت؛ پوشه‌ی دیگری انتخاب کنید", 1); } syncView(); break; }
    case "bkgrant": case "bknow": { const dir = await fsGet("dir"); if (!dir) break;
      try { if ((await dir.requestPermission({ mode: "readwrite" })) !== "granted") break; await bkWrite(dir); toast("پشتیبان ذخیره شد"); } catch { lsSet("vellor.bkErr", "1"); toast("فلش یا هارد پیدا نشد؛ وصلش کنید و دوباره بزنید", 1); } syncView(); break; }
    case "ukey": { const u = DB.get("users", id); if (!u || !isOwner()) return;
      const p1 = prompt(`رمز ورود از دستگاه تازه برای «${u.name}»\nدست‌کم ۱۰ حرف، با حرف و عدد. با این نام و رمز هر دستگاهی وارد ولور می‌شود.\n(خالی بگذارید و «تأیید» بزنید تا ورود از دستگاه تازه برای او بسته شود)`);
      if (p1 === null) return; if (p1 === "") { dropKey(u.id); toast("ورود از دستگاه تازه برایش بسته شد"); usersView(); return; }
      if (!passOk(p1)) return toast("دست‌کم ۱۰ حرف، با حرف و عدد", 1);
      if (prompt("همان رمز را دوباره بنویسید") !== p1) return toast("دو رمز یکی نبود", 1);
      const en = await sealKey(u, p1); setKeys(keyList().filter(e => e.u !== u.id).concat(en));
      toast("ثبت شد؛ تا چند دقیقه‌ی دیگر روی سایت فعال می‌شود"); usersView(); break; }
    case "upin": { const u = DB.get("users", id); if (u && isOwner()) userDlg(u); break; }
    case "uoff": { const u = DB.get("users", id); if (!u.off && u.role === "owner" && DB.all("users").filter(x => x.role === "owner" && !x.off).length < 2) return toast("دست‌کم یک مدیر فعال باید بماند", 1); DB.save("users", { ...u, off: !u.off }); if (!u.off) dropKey(u.id); usersView(); break; }
    case "udel": { const u = DB.get("users", id); if (!u || u.id === me().id || !isOwner()) return;
      if (u.role === "owner" && DB.all("users").filter(x => x.role === "owner" && !x.off && x.id !== id).length < 1) return toast("دست‌کم یک مدیر فعال باید بماند", 1);
      if (conf(`«${u.name}» حذف شود؟ دیگر نمی‌تواند وارد شود؛ فاکتورهایی که زده با اسمش می‌مانند.`)) { DB.remove("users", id); dropKey(id); toast("حذف شد"); usersView(); } break; }
    case "uadd": S.uAdd = S.uAdd === b.dataset.r ? "" : b.dataset.r; usersView(); break;
    case "adddev": S.devOpen = true; showDevice(); break;
    case "devcopy": { let ok = false; try { await navigator.clipboard.writeText(DB.joinLink()); ok = true; } catch {} toast(ok ? "لینک کپی شد" : "کپی نشد؛ لینک را از «فرستادن لینک» بفرستید", !ok); break; }
    case "devshare": try { await navigator.share({ title: "اتصال به حسابداری ولور", url: DB.joinLink() }); } catch {} break;
  }
});

// ---------- router ----------
// ---------- change log (FI phase A, owner «تایید» 2026-12-09): who changed what and when, read-only, managers only ----------
const LCOL = { counts: "انبارگردانی", invoices: "فاکتور", parties: "طرف‌حساب", products: "کالا", expenses: "هزینه", prices: "قیمت", users: "کاربر", settings: "تنظیمات", payments: "پرداخت (قدیمی)" };
const LACT = { n: "ساخته شد", e: "ویرایش شد", d: "حذف شد" };
const LSET = { shop: "مشخصات و پیش‌فرض‌های مغازه", accounts: "حساب‌های پول", xfers: "انتقال بین حساب‌ها", hold: "مانده‌ی اول آبشده و ارز", print: "تنظیمات چاپ" };
const LF = { no: "شماره", day: "تاریخ", time: "ساعت", due: "سررسید", partyId: "طرف‌حساب", price: "قیمت هر گرم", tax: "مالیات ٪", kind: "نوع", doc: "نوع سند", seller: "ثبت‌کننده", by: "سازنده", editedBy: "آخرین ویرایش",
  discount: "تخفیف ریالی", discG: "تخفیف گرمی", note: "یادداشت", deliv: "تحویل", items: "ردیف‌های کالا", pays: "ردیف‌های پول", buys: "خرید طلای کهنه", melt: "آبشده", misc: "متفرقه", trade: "خرید و فروش طلا", fx: "ارز و سکه",
  name: "نام", phone: "تلفن", nid: "کد ملی", address: "نشانی", idPhoto: "عکس کارت ملی", openR: "مانده‌ی ریالی اول", openG: "مانده‌ی گرمی اول", openFx: "مانده‌ی ارز اول", vip: "VIP", type: "نوع",
  amount: "مبلغ", cat: "دسته", acct: "حساب", gram: "قیمت هر گرم", code: "کد", variants: "مدل‌ها", wage: "اجرت ٪", profit: "سود ٪", costWage: "اجرت خرید ٪", wageRial: "اجرت ریالی", costRial: "اجرت خرید ریالی",
  minQty: "حد سفارش", photo: "عکس", wt: "نوع اجرت", list: "فهرست", role: "نقش", off: "غیرفعال", rq: "سؤال‌های فراموشی رمز", c: "زمان ساخت" };
const whoName = id => { const u = id && DB.rawGet("users", id); return u ? (u.name || (u.was || {}).name || "—") : "—"; };
const tStr = t => { const d = new Date(t); return `${dstr(J.dayOf(d))} · ${faDigits(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"))}`; };
function recTitle(c, id, rec) {
  const raw = DB.rawGet(c, id), r = rec || DB.get(c, id) || (raw && raw.was) || {};
  if (c === "invoices") return `فاکتور ${faDigits(r.no || "")} · ${esc(partyName(r.partyId))}`;
  if (c === "parties" || c === "users") return esc(r.name || "—");
  if (c === "products") return esc(faDigits(`${r.code || ""} ${r.name || ""}`.trim()) || "—");
  if (c === "expenses") return `${esc(r.cat ? xcatName(r.cat) : "هزینه")} · ${fa(r.amount)} ریال`;
  if (c === "prices") return `${r.day ? dstr(r.day) : ""} · ${fa(r.gram)} ریال`;
  if (c === "counts") return `انبارگردانی ${r.day ? dstr(r.day) : ""}`;
  if (c === "settings") return esc(LSET[id] || id);
  return esc(id);
}
function lval(k, v) {
  if (v === undefined || v === null || v === "") return "—";
  if (Array.isArray(v)) return `${fa(v.length)} ردیف`;
  if (typeof v === "object") return esc(Object.entries(v).map(([a, b]) => `${FX[a] ? fxName(a) : a}: ${typeof b === "object" ? "…" : b}`).join("، ")).slice(0, 120) || "—";
  if (k === "partyId") return esc(partyName(v));
  if (k === "day" && typeof v === "number") return dstr(v);
  if (k === "by" || k === "editedBy") return esc(whoName(v));
  if (k === "c" && typeof v === "number") return tStr(v);
  if (typeof v === "boolean") return v ? "بله" : "خیر";
  if (typeof v === "number") return fa(v, 3);
  return esc(faDigits(String(v))).slice(0, 160);
}
const lsame = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const changedKeys = (a, b) => [...new Set(Object.keys(a || {}).concat(Object.keys(b || {})))].filter(k => k !== "u" && k !== "id" && !lsame((a || {})[k], (b || {})[k]));
// rows inside an invoice (goods, money, melt…): which row and which part of it changed, not just «۱ ردیف → ۱ ردیف»
const RF = { weight: "وزن", karat: "عیار", qty: "تعداد", wage: "اجرت ٪", profit: "سود ٪", costWage: "اجرت خرید ٪", wageRial: "اجرت ریالی", costRial: "اجرت خرید ریالی", wt: "نوع اجرت",
  desc: "شرح", code: "کد", size: "سایز", dir: "جهت", mode: "ریالی/گرمی", ret: "مرجوعی", amount: "مبلغ", method: "روش", acct: "حساب", dep: "واریز به", rcpt: "رسید", n: "تعداد", cur: "ارز یا سکه",
  price: "قیمت", purity: "عیار", type: "نوع", unit: "واحد", basis: "مبنا", amt: "مبلغ", note: "یادداشت", productId: "کالا", variantId: "مدل", labName: "آزمایشگاه", u: "سکه", grp: "گروه" };
const RDIR = { in: "ورود", out: "خروج" }, RMODE = { r: "ریالی", g: "گرمی" };
function rval(k, v) {
  if (v === undefined || v === null || v === "") return "—";
  if (k === "weight") return `${gr(+v)} گرم`;
  if (k === "amount" || k === "amt" || k === "wageRial" || k === "costRial" || k === "price") return `${fa(+v)} ریال`;
  if (k === "dir") return RDIR[v] || esc(v);
  if (k === "mode" || k === "wt") return RMODE[v] || esc(v);
  if (k === "method") return esc(PAYX[v] || v);
  if (k === "cur" || k === "u") return esc(fxName(v));
  if (k === "ret") return v ? "بله" : "خیر";
  if (k === "productId") { const p = DB.get("products", v) || (DB.rawGet("products", v) || {}).was; return esc(p ? `${faDigits(p.code || "")} ${p.name || ""}`.trim() : "—"); }
  if (k === "acct" || k === "dep") return esc((accts().find(a => a.id === v) || {}).name || v);
  if (typeof v === "object") return "…";
  return typeof v === "number" ? fa(v, 3) : esc(faDigits(String(v)));
}
const rowSum = r => esc([r.desc || r.code, r.weight ? `${gr(+r.weight)} گرم` : "", r.amount ? `${fa(+r.amount)} ریال` : "", r.n ? `${fa(+r.n)} ${fxName(r.cur || r.u || "")}` : ""].filter(Boolean).join(" · ")) || "—";
const dline = (label, a, b) => `<div class="hd"><span>${label}</span><b><s>${a}</s> ← ${b}</b></div>`;
function diffLines(k, a, b) {
  const name = esc(LF[k] || k);
  if (!Array.isArray(a) && !Array.isArray(b)) return [dline(name, lval(k, a), lval(k, b))];
  const A = a || [], B = b || [], out = [];
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const x = A[i], y = B[i], at = `${name} · ردیف ${fa(i + 1)}`;
    if (!x) { out.push(`<div class="hd"><span>${at}</span><b>افزوده شد: ${rowSum(y)}</b></div>`); continue; }
    if (!y) { out.push(`<div class="hd"><span>${at}</span><b>برداشته شد: ${rowSum(x)}</b></div>`); continue; }
    for (const f of [...new Set(Object.keys(x).concat(Object.keys(y)))].filter(f => !lsame(x[f], y[f]))) out.push(dline(`${at} · ${esc(RF[f] || f)}`, rval(f, x[f]), rval(f, y[f])));
  }
  return out.length ? out : [dline(name, lval(k, a), lval(k, b))];
}
const invEff = v => { try { const i = invCalc(v); return effectHTML({ r: i.r, g: i.g, fx: i.fxd }); } catch { return "—"; } };
function stepHTML(c, h) {
  const { e, before, after } = h, head = `<div class="kv"><span>${LACT[e.act]}${e.k === "restore" ? " (از فایل پشتیبان)" : ""} · ${esc(whoName(e.by))}</span><b>${tStr(e.at)}</b></div>`;
  let body = "";
  if (e.act === "e") body = `<div class="hdiff">${changedKeys(before, after).flatMap(k => diffLines(k, before && before[k], after && after[k])).join("")}</div>`;
  if (c === "invoices") body += `<div class="kv"><span>اثر فاکتور</span><b>${e.act === "n" ? invEff(after || {}) : e.act === "d" ? `${invEff(before)} <small>(حذف شد)</small>` : `${invEff(before)} ← قبل<br>${invEff(after)} ← بعد`}</b></div>`;
  if (e.act === "d" && before && !DB.get(c, e.rid)) body += `<div class="actions"><button class="btn sm" data-act="histback" data-c="${c}" data-r="${esc(e.rid)}" data-e="${esc(e.id)}">برگرداندن</button></div>`;
  return `<section class="card">${head}${body}</section>`;
}
function histView(c, id) {
  if (!LCOL[c]) return go("#/log");
  const H = DB.history(c, id), I = DB.logInfo();
  shell(`تاریخچه · ${LCOL[c]}`, `<section class="card"><h2>${recTitle(c, id)}</h2><p class="note">هر ویرایش و حذف با نام کاربر و زمانش. این صفحه فقط خواندنی است و چیزی را عوض نمی‌کند.${I.n ? ` تاریخچه از ${tStr(I.start)} ثبت می‌شود.` : ""}</p></section>
    ${H.length ? H.map(h => stepHTML(c, h)).join("") : `<p class="empty">از وقتی تاریخچه ثبت می‌شود، این مورد تغییری نکرده.</p>`}`, { back: 1 });
}
// the end of a day (Iran has no daylight saving since 2022, so whole days from today's midnight are exact)
const dayEndMs = d => new Date(new Date().setHours(23, 59, 59, 999)).getTime() + (d - day()) * 864e5;
function asOfHTML(d) {
  const T = dayEndMs(d), snap = DB.asOf(T), I = DB.logInfo(), then = { invoices: snap.invoices, payments: snap.payments, prices: snap.prices, expenses: snap.expenses };
  const [ms] = J.monthRange(d), A = report(then, ms, d), B = report(st(), ms, d);
  const row = (t, a, b, f) => `<tr class="${f(a) === f(b) ? "" : "diff"}"><td>${t}</td><td>${f(a)}</td><td>${f(b)}</td></tr>`, R = v => fa(v), G = v => gr(v);
  const sumBal = (inv, pay, parties) => parties.reduce((o, p) => { const b = balance(p.id, inv, pay, p); if (b.r > 0) o.dr += b.r; else o.cr -= b.r; if (b.g > 0) o.dg += b.g; else o.cg -= b.g; return o; }, { dr: 0, cr: 0, dg: 0, cg: 0 });
  const upTo = L => L.filter(x => x.day <= d), bt = sumBal(snap.invoices, snap.payments, snap.parties), bn = sumBal(upTo(DB.all("invoices")), upTo(DB.all("payments")), DB.all("parties"));
  const moved = snap.parties.concat(DB.all("parties").filter(p => !snap.parties.some(q => q.id === p.id))).map(p => {
    const P0 = snap.parties.find(q => q.id === p.id), P1 = DB.get("parties", p.id), a = P0 ? balance(p.id, snap.invoices, snap.payments, P0) : { r: 0, g: 0 }, b = P1 ? balance(p.id, upTo(DB.all("invoices")), upTo(DB.all("payments")), P1) : { r: 0, g: 0 };
    return { p: P1 || P0, a, b }; }).filter(x => Math.abs(x.a.r - x.b.r) >= 1 || Math.abs(x.a.g - x.b.g) >= 0.0005);
  return `<section class="card"><h2>گزارش ${dstr(d)} همان‌طور که آن روز ثبت بود</h2>
    ${!I.n || T < I.start ? `<p class="note">تاریخچه ${I.n ? `از ${tStr(I.start)}` : "هنوز"} شروع شده؛ تغییرهای پیش از آن ثبت نشده، پس برای پیش از آن همین داده‌ی امروز نشان داده می‌شود.</p>` : ""}
    ${I.archived && T < I.archived ? `<p class="note">ورودی‌های پیش از ${tStr(I.archived)} بایگانی شده‌اند؛ برای دقیق شدن، فایل بایگانی را از «همگام‌سازی و پشتیبان» برگردانید.</p>` : ""}
    <p class="note">ستون اول: داده‌ها آخر آن روز. ستون دوم: داده‌های امروز برای همان روزها. ردیف رنگی یعنی بعداً چیزی در آن بازه عوض شده.</p>
    <div class="tscroll"><table class="items app asof"><thead><tr><th>از ${dstr(ms)} تا ${dstr(d)}</th><th>آن روز</th><th>امروز</th></tr></thead><tbody>
    ${row("تعداد فاکتور", A.n, B.n, R)}${row("فروش ریالی", A.saleR, B.saleR, R)}${row("سود فروش ریالی", A.marginR, B.marginR, R)}${row("سود فروش گرمی", A.marginG, B.marginG, G)}
    ${row("هزینه‌ها", A.expR, B.expR, R)}${row("سود و زیان ریالی", A.pl.r, B.pl.r, R)}${row("سود و زیان گرمی", A.pl.g, B.pl.g, G)}
    ${row("طلب از دیگران (ریال)", bt.dr, bn.dr, R)}${row("بدهی به دیگران (ریال)", bt.cr, bn.cr, R)}${row("طلب از دیگران (گرم)", g3(bt.dg), g3(bn.dg), G)}${row("بدهی به دیگران (گرم)", g3(bt.cg), g3(bn.cg), G)}</tbody></table></div>
    ${moved.length ? `<h2>مانده‌هایی که بعداً عوض شده</h2><div class="list">${moved.map(x => `<a class="row" href="#/hist/parties/${x.p.id}"><span class="t">${esc(x.p.name || "—")}</span><span class="s">آن روز: ${effectHTML({ ...x.a, fx: {} })} · امروز: ${effectHTML({ ...x.b, fx: {} })}</span></a>`).join("")}</div>` : `<p class="note">مانده‌ی هیچ طرف‌حسابی برای آن روز بعداً عوض نشده.</p>`}</section>`;
}
function logView() {
  const I = DB.logInfo(), c = S.logc || "all", n = S.logn || 100, L = DB.logEntries().filter(e => c === "all" || e.col === c);
  shell("تاریخچه‌ی تغییرات", `<section class="card"><p class="note">هر ساختن، ویرایش و حذف، با نام کاربر و زمان. فقط مدیر می‌بیند؛ چیزی را عوض نمی‌کند.</p>
      <div class="kv"><span>ورودی‌ها</span><b>${fa(I.n)}${I.n ? ` · از ${tStr(I.start)}` : ""}</b></div><div class="kv"><span>حجم</span><b>${fa(Math.ceil(I.bytes / 1024))} کیلوبایت</b></div>
      ${I.archived ? `<div class="kv"><span>بایگانی‌شده</span><b>پیش از ${tStr(I.archived)}</b></div>` : ""}
      <div class="actions"><button class="btn sm ghost" data-act="logarch">بایگانی ورودی‌های قدیمی‌تر از یک سال</button></div></section>
    <form id="asof" class="card"><h2>گزارش یک روز گذشته، همان‌طور که آن روز بود</h2><div class="grid">${field("تاریخ", "date", S.asof ? J.str(S.asof) : J.str(day() - 1), { num: 1 })}</div><button class="btn pri wide">ساختن</button></form>
    ${S.asof ? asOfHTML(S.asof) : ""}
    <div class="seg wide">${[["all", "همه"], ...Object.entries(LCOL)].map(([k, t]) => `<button data-act="logc" data-k="${k}" class="${c === k ? "on" : ""}">${t}</button>`).join("")}</div>
    <section class="card">${L.length ? `<div class="list">${L.slice(0, n).map(e => `<a class="row" href="#/hist/${e.col}/${esc(e.rid)}"><span class="t">${recTitle(e.col, e.rid)}<em class="tag">${LCOL[e.col] || e.col}</em></span>
      <span class="s">${LACT[e.act]}${e.k === "restore" ? " (پشتیبان)" : ""} · ${esc(whoName(e.by))} · ${tStr(e.at)}</span></a>`).join("")}</div>
      ${L.length > n ? `<button class="btn wide" data-act="logmore">بیشتر</button>` : ""}` : `<p class="empty">هنوز تغییری ثبت نشده.</p>`}</section>`);
  $("#asof").onsubmit = e => { e.preventDefault(); const d = J.parse(e.target.date.value); if (!d) return toast("تاریخ را مثل ۱۴۰۵/۰۹/۱۸ بنویسید", 1); if (d > day()) return toast("تاریخ گذشته را بنویسید", 1); S.asof = d; logView(); };
}

/* ---------- تحلیل مالی (FI, owner «تایید» 2026-12-09): read-only, every figure opens its source document ---------- */
const uAmt = (u, v) => u === "r" ? `${fa(v)} ریال` : u === "g" ? `${gr(v)} گرم` : `${fxFmt(u, v)} ${fxName(u)}`;
const uName = u => u === "r" ? "ریال" : u === "g" ? "طلا (گرم ۷۵۰)" : fxName(u);
const hd = (l, v) => `<div class="hd"><span>${l}</span><b>${v}</b></div>`;
const fiSt = () => ({ parties: DB.all("parties"), invoices: DB.all("invoices"), payments: DB.all("payments") });
const FTABS = [["ar", "حساب اشخاص"]];
function fiView() {
  const t = S.fit || "ar";
  const body = t === "ar" ? fiAgingHTML() : "";
  shell("تحلیل مالی", `<p class="note">فقط خواندنی است و هیچ عددی را عوض نمی‌کند. هر رقم از همان فاکتورها و همان فرمول‌های برنامه می‌آید.</p>
    <div class="seg wide">${FTABS.map(([k, x]) => `<button data-act="fit" data-k="${k}" class="${t === k ? "on" : ""}">${x}</button>`).join("")}</div>${body}`);
}
// B. aging of what is owed, by the document's day and by its due date; FIFO: payments settle the oldest documents first
function fiAgingHTML() {
  const T = day(), L = FI.parties(fiSt(), T), Tot = FI.agingTotals(L), side = S.fis || "dr", sg = side === "dr" ? 1 : -1;
  const cards = Object.entries(Tot).filter(([, x]) => x[side]).map(([u, x]) => { const X = x[side];
    return `<section class="card"><h2>${uName(u)} <small>${fa(X.n)} طرف حساب</small></h2><div class="kv big"><span>جمع</span><b class="${side}">${uAmt(u, X.total)}</b></div>
      <div class="hdiff"><h3>از تاریخ سند</h3>${X.opening ? hd("مانده‌ی قبلی", uAmt(u, X.opening)) : ""}${FI.BUCKETS.map(([, , l], k) => hd(l, X.by[k] ? uAmt(u, X.by[k]) : "—")).join("")}
        <h3>از سررسید</h3>${hd("سررسید نرسیده", X.notDue ? uAmt(u, X.notDue) : "—")}${FI.BUCKETS.map(([, , l], k) => hd(`گذشته ${l}`, X.over[k] ? uAmt(u, X.over[k]) : "—")).join("")}${hd("بدون سررسید", X.noDue ? uAmt(u, X.noDue) : "—")}</div></section>`; }).join("");
  const mine = L.filter(x => Object.values(x.A).some(a => a.sign === sg && a.total))
    .map(x => ({ ...x, U: Object.entries(x.A).filter(([, a]) => a.sign === sg && a.total) }))
    .sort((a, b) => ((b.A.r && b.A.r.sign === sg && b.A.r.total) || 0) - ((a.A.r && a.A.r.sign === sg && a.A.r.total) || 0));
  const oldest = x => Math.max(...x.U.flatMap(([, a]) => a.items.filter(i => !i.opening).map(i => T - i.day)), -1);
  const settle = x => { const a = x.A.r || x.A.g; return a && a.avgDays != null ? ` · تسویه‌ی معمول ${fa(a.avgDays)} روز` : ""; };
  return `<div class="seg wide">${[["dr", "طلب ما"], ["cr", "بدهی ما"]].map(([k, x]) => `<button data-act="fiside" data-k="${k}" class="${side === k ? "on" : ""}">${x}</button>`).join("")}</div>
    <p class="note">پرداخت‌ها اول قدیمی‌ترین فاکتورها را تسویه می‌کنند؛ آنچه می‌ماند از روز خودش شمرده می‌شود.</p>
    ${cards || `<p class="empty">${side === "dr" ? "کسی به ما بدهکار نیست." : "به کسی بدهکار نیستیم."}</p>`}
    ${mine.length ? `<section class="card"><h2>طرف حساب‌ها</h2><div class="list">${mine.map(x => { const o = oldest(x);
      return `<a class="row" href="#/fi/p/${x.p.id}"><span class="t">${esc(x.p.name)}</span><span class="v">${x.U.map(([u, a]) => `<span class="bal ${side}">${uAmt(u, a.total)}</span>`).join(" ")}</span>
        <span class="s">${o >= 0 ? `قدیمی‌ترین ${fa(o)} روز` : "فقط مانده‌ی قبلی"}${settle(x)}</span></a>`; }).join("")}</div></section>` : ""}`;
}
function fiParty(id) {
  const p = DB.get("parties", id); if (!p) return go("#/fi");
  const T = day(), M = FI.movements(p, DB.all("invoices"), DB.all("payments")), b = balance(p.id, DB.all("invoices"), DB.all("payments"), p);
  const units = ["r", "g", ...new Set(M.flatMap(m => Object.keys(m.fx)))];
  const cards = units.map(u => { const a = FI.aging(M, u, T); if (!a.total && !a.settled) return "";
    const want = u === "r" ? b.r : u === "g" ? b.g : (b.fx[u] || 0), ok = Math.abs(a.sign * a.total - want) < (u === "r" ? 1 : u === "g" ? 0.0005 : 0.005);
    const side = a.sign > 0 ? "dr" : "cr";
    return `<section class="card"><h2>${uName(u)}</h2>
      <div class="kv big"><span>${a.total ? (a.sign > 0 ? "بدهکار" : "بستانکار") : "تسویه"}</span><b class="${side}">${a.total ? uAmt(u, a.total) : "—"}</b></div>
      <p class="note">${ok ? "با مانده‌ی حساب همین طرف برابر است." : `با مانده‌ی حساب (${uAmt(u, Math.abs(want))}) نمی‌خواند؛ لطفاً به برنامه‌نویس خبر دهید.`}</p>
      ${a.settled ? `<div class="kv"><span>تسویه‌ی معمول (${fa(a.settled)} سند)</span><b>${fa(a.avgDays)} روز</b></div>` : ""}
      ${a.items.length ? `<div class="list">${a.items.map(i => { const t = i.opening ? "مانده‌ی قبلی" : i.inv ? `فاکتور ${faDigits(String(i.no ?? ""))}` : "پرداخت", over = i.due && i.due < T ? T - i.due : 0;
        const s = i.opening ? "بی‌تاریخ" : `${dstr(i.day)} · ${fa(T - i.day)} روز${i.due ? ` · سررسید ${dstr(i.due)}${over ? ` (${fa(over)} روز گذشته)` : ""}` : ""}`;
        const inner = `<span class="t">${t}</span><span class="v">${uAmt(u, i.left)}${i.left !== i.amt ? ` <small>از ${uAmt(u, i.amt)}</small>` : ""}</span><span class="s">${s}</span>`;
        return i.inv ? `<a class="row" href="#/inv/${i.inv}">${inner}</a>` : `<div class="row">${inner}</div>`; }).join("")}</div>` : ""}</section>`; }).join("");
  shell(p.name, `<p class="note">سندهای باز این طرف حساب، قدیمی‌ترین اول. پرداخت‌ها اول قدیمی‌ترین‌ها را تسویه کرده‌اند.</p>
    <div class="actions"><a class="btn sm ghost" href="#/party/${p.id}">صورت‌حساب کامل</a><a class="btn sm ghost" href="#/fi">بازگشت به تحلیل مالی</a></div>
    ${cards || `<p class="empty">این حساب تسویه است.</p>`}`);
}

/* ---------- FI C (owner «تایید» 2026-12-09): gold & stock flow, stock-take. Read-only, except the stock-take record and the
   owner's own «اصلاح» on a counted line (both go through DB.save, so the change log keeps who and when) ---------- */
const mSt = () => ({ products: DB.all("products"), invoices: DB.all("invoices"), counts: DB.all("counts"), hold: DB.get("settings", "hold") || {} });
const mAmt = (k, v) => FC.isFx(k) ? `${fxFmt(k.slice(3), v)} ${fxName(k.slice(3))}` : `${gr(v)} گرم`;
const mOrder = T => ["melt", "misc", "pieces", ...Object.keys(T).filter(FC.isFx).sort()].filter(k => T[k]);
function metalView(seg) {
  if (seg[1] === "count") return seg[2] ? countView(seg[2]) : countForm();
  if (seg[1] === "k") return metalKind(decodeURIComponent(seg[2] || ""));
  const k = S.mk || "m", off = S.mo || 0, P = period(k, off), st = mSt(), rows = FC.flows(st), T = FC.flowSummary(rows, P.s, P.e);
  // the books without stock-take adjustments must equal the «موجودی» page (holdings) to the milligram
  const B = FC.flowSummary(rows.filter(r => !r.adj), 0, day()), H = holdings(st.invoices, st.hold);
  const bad = [["melt", H.melt], ["misc", H.misc], ...Object.entries(H.fx).map(([c, v]) => ["fx:" + c, v])].filter(([x, v]) => Math.abs(((B[x] || {}).close || 0) - (+v || 0)) > (FC.isFx(x) ? 0.005 : 0.0005));
  const cards = mOrder(T).map(x => { const X = T[x], pcs = x === "pieces" ? q => ` · ${fa(q)} عدد` : () => "";
    return `<section class="card"><h2>${FC.kindName(x)}${x === "pieces" || FC.isFx(x) ? "" : " <small>عیار ۷۵۰</small>"}</h2><div class="hdiff">
      ${hd("اول دوره", mAmt(x, X.open) + pcs(X.qOpen))}${hd("ورود", mAmt(x, X.in))}${hd("خروج", mAmt(x, X.out))}${X.adj ? hd("اصلاح انبارگردانی", mAmt(x, X.adj)) : ""}
      <div class="hd"><span><b>پایان دوره</b></span><b>${mAmt(x, X.close)}${pcs(X.qClose)}</b></div></div>
      ${X.rows.length ? `<a class="btn sm ghost" href="#/metal/k/${encodeURIComponent(x)}">ریز گردش (${fa(X.rows.length)} ردیف)</a>` : ""}</section>`; }).join("");
  const C = DB.all("counts").sort((a, b) => b.day - a.day || b.u - a.u);
  shell("گردش طلا و انبارگردانی", `<p class="note">همه به گرم عیار ۷۵۰؛ ارز و سکه به تعداد. فقط خواندنی است و از همان ردیف‌های فاکتور می‌آید که صفحه‌ی «موجودی» می‌خواند.</p>
    <div class="seg wide" id="mk">${[["d", "روزانه"], ["w", "هفتگی"], ["m", "ماهانه"]].map(([x, l]) => `<button data-mk="${x}" class="${k === x ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="pnav" id="mo"><button class="btn sm" data-mo="-1">قبلی</button><b>${P.label}</b><button class="btn sm" data-mo="1"${off >= 0 ? " disabled" : ""}>بعدی</button></div>
    ${cards || `<p class="empty">در این دوره گردشی نیست.</p>`}
    <p class="note">${bad.length ? `با صفحه‌ی «موجودی» نمی‌خواند: ${bad.map(([x]) => FC.kindName(x)).join("، ")}. لطفاً به برنامه‌نویس خبر دهید.` : "مانده‌ی امروز (بدون اصلاح انبارگردانی) با صفحه‌ی «موجودی» برابر است."}</p>
    <section class="card"><h2>انبارگردانی</h2><p class="note">شمارش واقعی را با موجودی دفتر مقایسه می‌کند. موجودی فقط وقتی اصلاح می‌شود که خودتان روی «اصلاح» بزنید.</p>
      <a class="btn pri wide" href="#/metal/count">+ انبارگردانی تازه</a>
      ${C.length ? `<div class="list">${C.map(c => { const d = (c.lines || []).filter(l => Math.abs(l.dw) > 0 || l.dq), a = (c.lines || []).filter(l => l.adj).length;
        return `<a class="row" href="#/metal/count/${c.id}"><span class="t">${dstr(c.day)}</span><span class="v">${d.length ? `${fa(d.length)} اختلاف` : "بی‌اختلاف"}</span><span class="s">${fa((c.lines || []).length)} قلم شمرده شد${a ? ` · ${fa(a)} اصلاح` : ""} · ${esc(whoName(c.by))}</span></a>`; }).join("")}</div>` : ""}</section>`);
  $("#mk").onclick = e => { const b = e.target.closest("[data-mk]"); if (b) { S.mk = b.dataset.mk; S.mo = 0; metalView(seg); } };
  $("#mo").onclick = e => { const b = e.target.closest("[data-mo]"); if (b && !b.disabled) { S.mo = Math.min(0, off + +b.dataset.mo); metalView(seg); } };
}
function metalKind(x) {
  const k = S.mk || "m", P = period(k, S.mo || 0), st = mSt(), T = FC.flowSummary(FC.flows(st), P.s, P.e), X = T[x]; if (!X) return go("#/metal");
  const rows = [...X.rows].reverse().map(r => { const t = r.adj ? "اصلاح انبارگردانی" : r.buy ? `خرید از مشتری · فاکتور ${faDigits(String(r.no ?? ""))}` : `فاکتور ${faDigits(String(r.no ?? ""))}`;
    const inner = `<span class="t">${t}${x === "pieces" ? `<em class="tag">${esc(FC.kindName(r.k, st.products))}</em>` : ""}</span><span class="v ${r.w >= 0 ? "cr" : "dr"}">${r.w >= 0 ? "+" : "−"}${mAmt(x, Math.abs(r.w))}${r.q ? ` · ${fa(Math.abs(r.q))} عدد` : ""}</span><span class="s">${dstr(r.day)}</span>`;
    return r.inv ? `<a class="row" href="#/inv/${r.inv}">${inner}</a>` : r.count ? `<a class="row" href="#/metal/count/${r.count}">${inner}</a>` : `<div class="row">${inner}</div>`; }).join("");
  shell(FC.kindName(x), `<p class="note">${P.label} · اول دوره ${mAmt(x, X.open)} · پایان ${mAmt(x, X.close)}</p><a class="btn sm ghost" href="#/metal">بازگشت</a>
    <section class="card"><div class="list">${rows}</div></section>`);
}
function countForm() {
  const st = mSt(), sys = FC.systemNow(FC.flows(st), day());
  const keys = ["melt", "misc", ...Object.keys(sys).filter(FC.isFx).filter(k => sys[k].w), ...st.products.sort((a, b) => String(a.code).localeCompare(String(b.code), "fa", { numeric: true })).map(p => "p:" + p.id)];
  const ln = k => { const s = sys[k] || { w: 0, q: 0 }, P = k.startsWith("p:"), u = P ? "عدد" : FC.isFx(k) ? "تعداد" : "گرم ۷۵۰";
    return `<label class="f"><span>${esc(FC.kindName(k, st.products))} <small>(دفتر: ${P ? `${fa(s.q)} عدد` : mAmt(k, s.w)})</small></span><input name="n:${esc(k)}" inputmode="decimal" class="num" placeholder="${u}"></label>`; };
  shell("انبارگردانی تازه", `<form id="cnt" class="stack"><p class="note">فقط چیزهایی را که شمرده‌اید پر کنید؛ خالی‌ها ثبت نمی‌شوند. این کار موجودی را عوض نمی‌کند؛ فقط گزارش اختلاف می‌سازد.</p>
    <section class="card"><div class="grid">${field("تاریخ", "date", J.str(day()), { num: 1 })}${field("توضیح", "note", "", { wide: 1 })}</div></section>
    <section class="card"><h2>طلا و ارز</h2><div class="grid">${keys.filter(k => !k.startsWith("p:")).map(ln).join("")}</div></section>
    ${keys.some(k => k.startsWith("p:")) ? `<section class="card"><h2>کالا (تعداد قطعه)</h2><div class="grid">${keys.filter(k => k.startsWith("p:")).map(ln).join("")}</div></section>` : ""}
    <button class="btn pri wide">ثبت شمارش</button></form>`);
  $(".fab")?.remove(); // the round «سند جدید» sat on «ثبت شمارش» at 390, and would drop what was typed
  $("#cnt").onsubmit = e => { e.preventDefault(); const f = e.target, d = J.parse(f.date.value); if (!d || d > day()) return toast("تاریخ را درست بنویسید", 1);
    const lines = keys.map(k => [k, f.elements["n:" + k].value.trim()]).filter(([, v]) => v !== "").map(([k, v]) => FC.countLine(k, sys[k], num(v)));
    if (!lines.length) return toast("چیزی شمرده نشده", 1);
    const r = DB.save("counts", { day: d, note: f.note.value.trim(), by: me().id, lines }); go("#/metal/count/" + r.id); };
}
function countView(id) {
  const c = DB.get("counts", id); if (!c) return go("#/metal");
  const P = DB.all("products"), L = c.lines || [];
  const rows = L.map((l, i) => { const p = l.k.startsWith("p:"), off = p ? l.dq !== 0 : Math.abs(l.dw) >= (FC.isFx(l.k) ? 0.005 : 0.0005);
    const sys = p ? `${fa(l.sysQ)} عدد` : mAmt(l.k, l.sysW), got = p ? `${fa(l.n)} عدد` : mAmt(l.k, l.n);
    const diff = off ? `<b class="${(p ? l.dq : l.dw) > 0 ? "cr" : "dr"}">${(p ? l.dq : l.dw) > 0 ? "بیشتر" : "کمتر"}: ${p ? `${fa(Math.abs(l.dq))} عدد (${gr(Math.abs(l.dw))} گرم ۷۵۰)` : mAmt(l.k, Math.abs(l.dw))}</b>` : `<b>برابر</b>`;
    return `<section class="card"><h2>${esc(FC.kindName(l.k, P))}</h2><div class="hdiff">${hd("دفتر", sys)}${hd("شمارش", got)}<div class="hd"><span>اختلاف</span>${diff}</div></div>
      ${!off ? "" : l.adj ? `<p class="note">اصلاح شد · ${esc(whoName(l.adj.by))} · ${tStr(l.adj.at)}</p>` : `<button class="btn sm" data-adj="${i}">اصلاح موجودی به اندازه‌ی این اختلاف</button>`}</section>`; }).join("");
  const n = L.filter(l => l.k.startsWith("p:") ? l.dq : Math.abs(l.dw) >= 0.0005).length;
  shell(`انبارگردانی ${dstr(c.day)}`, `<p class="note">${n ? `${fa(n)} قلم با دفتر نمی‌خواند.` : "همه با دفتر می‌خواند."} ${c.note ? esc(c.note) + " · " : ""}${esc(whoName(c.by))}</p>
    <a class="btn sm ghost" href="#/metal">بازگشت</a><div id="cntv">${rows}</div>`);
  $("#cntv").onclick = e => { const b = e.target.closest("[data-adj]"); if (!b) return; const i = +b.dataset.adj, l = L[i];
    if (!confirm(`موجودی «${FC.kindName(l.k, P)}» در دفتر به اندازه‌ی این اختلاف اصلاح شود؟ این کار در تاریخچه با نام شما ثبت می‌شود.`)) return;
    DB.save("counts", { ...c, lines: L.map((x, j) => j === i ? { ...x, adj: { at: Date.now(), by: me().id } } : x) }); countView(id); };
}

/* ---------- D. سود و نقدینگی (FI phase D): the shop's own profit method and the till's own routing, grouped by month,
   customer, supplier and account. Read only; every figure opens the invoices, expenses or transfers it is made of. ---------- */
const sgR = v => v < 0 ? `<bdi dir="ltr">−${fa(-v)}</bdi>` : fa(v), sgG = v => v < 0 ? `<bdi dir="ltr">−${gr(-v)}</bdi>` : gr(v);
const fdU = (u, v) => { const n = Math.abs(v), t = u === "r" ? fa(n) : u === "g" ? gr(n) : fxFmt(u, n); return `${v < 0 ? `<bdi dir="ltr">−${t}</bdi>` : t} ${u === "r" ? "ریال" : u === "g" ? "گرم" : fxName(u)}`; };
const fdCls = v => v > 0 ? "cr" : v < 0 ? "dr" : "";
const fdMon = M => faDigits(`${J.MONTHS[M.m - 1]} ${M.y}`);
const fdName = id => id === "-" ? "بدون طرف حساب" : id === "~manual" ? "ردیف دستی (بدون کالا)" : id === "~open" ? "موجودی اول دوره (بدون فاکتور ورود)" : partyName(id);
const fdInv = (href, t, s, v) => `<a class="row" href="${href}"><span class="t">${t}</span><span class="v">${v}</span><span class="s">${s}</span></a>`;
const fdMoney = (r, g) => [r ? `${sgR(r)} <small>ریال</small>` : "", g ? `${sgG(g)} <small>گرم</small>` : ""].filter(Boolean).join("<br>") || "—";
function fiProfit() {
  const off = S.fdm || 0, M = FD.month(day(), off), t = S.fdt || "p";
  const st = { parties: DB.all("parties"), invoices: DB.all("invoices"), payments: DB.all("payments"), expenses: DB.all("expenses"), prices: DB.all("prices") };
  const nav = `<div class="fd-mon"><button class="ic" data-act="fdm" data-k="-1" aria-label="ماه قبل"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
    <b>${fdMon(M)}</b><button class="ic" data-act="fdm" data-k="1" aria-label="ماه بعد"${off >= 0 ? " disabled" : ""}><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button></div>`;
  const tabs = `<div class="seg wide">${[["p", "سود"], ["c", "نقدینگی"], ["b", "طلب و بدهی"]].map(([k, x]) => `<button data-act="fdt" data-k="${k}" class="${t === k ? "on" : ""}">${x}</button>`).join("")}</div>`;
  const body = t === "c" ? fdCashHTML(st, M) : t === "b" ? fdPosHTML(st) : fdProfitHTML(st, M, off);
  shell("سود و نقدینگی", `<p class="note">فقط خواندنی. سود با همان روش گزارش برنامه حساب می‌شود و پول با همان مسیر صندوق؛ هر رقم سندهای خودش را باز می‌کند.</p>
    ${t === "b" ? "" : nav}${tabs}${body}`, { back: 1 });
}
function fdProfitHTML(st, M, off) {
  const P = FD.profit(st, M.s, M.e), R = P.R, w = S.fdw || "c";
  const hero = `<section class="card fd-hero"><h2>سود ${fdMon(M)} <small>${fa(R.n)} فاکتور</small></h2>
    <div class="fd-big ${fdCls(R.profitR)}">${sgR(R.profitR)} <small>ریال</small></div>
    <div class="kpis"><div><span>سود ریالی فروش</span><b>${sgR(R.marginR)}</b></div><div><span>سود گرمی فروش</span><b>${sgG(R.marginG)} <small>گرم</small></b></div>
      <div><span>هزینه‌های مغازه <a class="fd-a" href="#/expenses">دیدن</a></span><b>${R.expR ? `<bdi dir="ltr">−${fa(R.expR)}</bdi>` : "۰"}</b></div><div><span>خالص بعد از هزینه</span><b class="${fdCls(R.netR)}">${sgR(R.netR)}</b></div></div>
    ${R.noCost ? `<p class="note fd-warn">${fa(R.noCost)} ردیف فروش اجرت خرید ندارد؛ کل اجرتش سود حساب شده است.</p>` : ""}</section>`;
  const policy = `<section class="card fd-policy"><h2><span class="tag fd-dec">تصمیم مدیر</span> قیمت تبدیل گرم به ریال</h2>
    <p>سود گرمی با <b>میانگین ساده‌ی قیمت فاکتورهای این ماه</b> (${R.price ? `${fa(r0(R.price))} ریال هر گرم` : "قیمتی ثبت نشده"}) به ریال تبدیل شده؛ همان روش گزارش فعلی. در این روش یک فاکتور کوچک به اندازه‌ی یک فاکتور بزرگ در میانگین اثر دارد.</p>
    <p class="note">میانگین وزنی (به نسبت وزن هر فاکتور) پیشنهاد شده است. تا مدیر تصمیم نگیرد، هیچ فرمولی عوض نمی‌شود.</p></section>`;
  const T = FD.trend(st, day(), 6), max = Math.max(1, ...T.map(x => Math.abs(x.profitR)));
  const trend = `<section class="card"><h2>شش ماه اخیر</h2><div class="fd-trend">${T.map((x, k) => `<button class="fd-tr${-k === off ? " on" : ""}" data-act="fdm" data-k="${-k - off}">
      <span class="m">${fdMon(x)}</span><span class="fd-bar"><i class="${x.profitR < 0 ? "neg" : ""}${x.profitR ? "" : " z"}" style="width:${Math.round(Math.abs(x.profitR) / max * 100)}%"></i></span>
      <span class="v">${sgR(x.profitR)}<small>خالص ${sgR(x.netR)}</small></span></button>`).join("")}</div></section>`;
  const L = w === "s" ? P.suppliers : P.customers, ok = w === "s" ? P.check.sup : P.check.cust;
  const drill = x => w === "s"
    ? x.lines.map(l => fdInv(`#/inv/${l.inv}`, `فاکتور ${faDigits(String(l.no ?? ""))}${l.back ? ' <em class="tag ret">مرجوعی</em>' : ""}`, `${dstr(l.day)}${l.productId ? " · " + esc((DB.get("products", l.productId) || { name: "کالای حذف‌شده" }).name) : ""}`, fdMoney(l.marginR, l.marginG))).join("")
    : x.inv.map(i => fdInv(`#/inv/${i.id}`, `فاکتور ${faDigits(String(i.no ?? ""))}`, dstr(i.day), fdMoney(i.marginR, i.marginG))).join("");
  const rows = L.map(x => `<details class="fd-drill"><summary class="row"><span class="t">${esc(fdName(x.id))}</span>
      <span class="v"><span class="bal ${fdCls(x.total)}">${sgR(x.total)}</span>${x.marginG ? `<small>${[x.marginR ? sgR(x.marginR) + " ریال" : "", sgG(x.marginG) + " گرم"].filter(Boolean).join(" + ")}</small>` : ""}</span>
      <span class="s">${w === "s" ? `${fa(x.n)} ردیف · ${fa(x.qty)} عدد` : `${fa(x.n)} فاکتور`}${x.noCost ? ` · ${fa(x.noCost)} بی‌اجرت خرید` : ""}</span></summary><div class="list mini">${drill(x)}</div></details>`).join("");
  const discRow = w === "s" && P.disc.inv.length ? `<details class="fd-drill"><summary class="row"><span class="t">تخفیف‌های فاکتور</span><span class="v"><span class="bal dr">${sgR(r0(P.disc.r + P.disc.g * P.avg))}</span><small>${fdMoney(P.disc.r, P.disc.g)}</small></span>
      <span class="s">به تأمین‌کننده نسبت داده نمی‌شود</span></summary><div class="list mini">${P.disc.inv.map(i => fdInv(`#/inv/${i.id}`, `فاکتور ${faDigits(String(i.no ?? ""))}`, dstr(i.day), fdMoney(i.r, i.g))).join("")}</div></details>` : "";
  const by = `<section class="card"><h2>سود به تفکیک</h2><div class="seg wide">${[["c", "مشتری"], ["s", "تأمین‌کننده"]].map(([k, x]) => `<button data-act="fdw" data-k="${k}" class="${w === k ? "on" : ""}">${x}</button>`).join("")}</div>
    <p class="note">${w === "s" ? "سود هر قطعه‌ی فروخته به کسی می‌رسد که آخرین بار پیش از فروش همان کالا را تحویل داده است." : "سود فاکتورهای هر طرف حساب، بعد از تخفیف همان فاکتور. روی هر ردیف بزنید تا فاکتورها باز شود."}</p>
    ${L.length || discRow ? `<div class="list fd-list">${rows}${discRow}</div>` : `<p class="empty">این ماه فروشی ثبت نشده.</p>`}
    <p class="note fd-chk ${ok ? "ok" : "bad"}">${ok ? "جمع ردیف‌ها با سود ماه برابر است." : "جمع ردیف‌ها با سود ماه نمی‌خواند؛ لطفاً به برنامه‌نویس خبر دهید."}</p></section>`;
  return hero + by + trend + policy;
}
function fdCashHTML(st, M) {
  const C = FD.cash(st, accts(), tillXf(), M.s, M.e), T = C.T, op = T.in - T.out, nm = id => esc((accts().find(a => a.id === id) || { name: "—" }).name);
  const src = x => x.k === "inv" ? fdInv(`#/inv/${x.id}`, `فاکتور ${faDigits(String(x.no ?? ""))}`, `${dstr(x.day)} · ${esc(partyName(x.partyId))}`, `<span class="bal ${fdCls(x.v)}">${sgR(x.v)}</span>`)
    : x.k === "exp" ? fdInv(`#/expense/${x.id}`, `هزینه${x.cat ? " · " + esc(xcatName(x.cat)) : ""}`, `${dstr(x.day)}${x.note ? " · " + esc(x.note) : ""}`, `<span class="bal dr">${sgR(x.v)}</span>`)
    : x.from == null ? fdInv("#/paysvc", `تسویه‌ی پی <em class="tag">ورود</em>`, `${dstr(x.day)} · به ${nm(x.to)}`, `<span class="bal cr">${sgR(x.v)}</span>`)
    : fdInv("#/till", `جابه‌جایی <em class="tag">داخلی</em>`, `${dstr(x.day)} · ${nm(x.from)} ← ${nm(x.to)}`, `<span class="bal muted">${sgR(x.v)}</span>`);
  const acc = C.list.map(X => `<section class="card fd-acct"><h2>${esc(X.a.name)}${X.a.off ? ' <em class="tag off">بسته</em>' : ""}</h2>
    <div class="fd-flow"><div><span>اول ماه</span><b>${sgR(X.open)}</b></div><div class="${X.in ? "cr" : ""}"><span>ورودی</span><b>${fa(X.in)}</b></div><div class="${X.out ? "dr" : ""}"><span>خروجی</span><b>${fa(X.out)}</b></div><div><span>آخر ماه</span><b>${sgR(X.close)}</b></div></div>
    ${X.xin || X.xout ? `<div class="kv"><span>جابه‌جایی داخلی</span><b>${X.xin ? `<bdi dir="ltr">+${fa(X.xin)}</bdi>` : ""}${X.xin && X.xout ? " / " : ""}${X.xout ? `<bdi dir="ltr">−${fa(X.xout)}</bdi>` : ""}</b></div>` : ""}
    ${X.src.length ? `<details class="fd-drill"><summary class="fd-a">${fa(X.src.length)} سند این ماه</summary><div class="list mini">${X.src.map(src).join("")}</div></details>` : `<p class="note">این ماه گردشی نداشته.</p>`}</section>`).join("");
  return `<section class="card fd-hero"><h2>پول ${fdMon(M)} <small>همه‌ی حساب‌ها</small></h2>
    <div class="kpis"><div><span>ورودی</span><b class="${T.in ? "cr" : ""}">${fa(T.in)}</b></div><div><span>خروجی</span><b class="${T.out ? "dr" : ""}">${fa(T.out)}</b></div>
      <div><span>خالص ورودی و خروجی</span><b class="${fdCls(op)}">${sgR(op)}</b></div><div><span>جابه‌جایی داخلی</span><b>${fa(T.xin)}</b></div></div>
    <p class="note">جابه‌جایی بین حساب‌های خود مغازه درآمد یا هزینه نیست و در ورودی و خروجی نیامده؛ جمعش روی همه‌ی حساب‌ها صفر است.</p>
    <p class="note fd-chk ${C.ok ? "ok" : "bad"}">${C.ok ? "مانده‌ی آخر ماه هر حساب با صفحه‌ی صندوق برابر است." : "مانده‌ها با صفحه‌ی صندوق نمی‌خواند؛ لطفاً به برنامه‌نویس خبر دهید."}</p></section>${acc}`;
}
function fdPosHTML(st) {
  const P = FD.position(st, day()), U = Object.keys(P).sort((a, b) => (a === "r" ? -2 : a === "g" ? -1 : 0) - (b === "r" ? -2 : b === "g" ? -1 : 0));
  return `<p class="note">امروز، از همان حساب اشخاص (بخش تحلیل مالی). برای فهرست اشخاص و سن بدهی، روی هر کارت بزنید.</p>${U.length ? U.map(u => { const X = P[u];
    return `<a class="card fd-pos" href="#/fi"><h2>${uName(u)}</h2><div class="fd-flow two"><div class="${X.dr ? "cr" : ""}"><span>طلب ما <small>${fa(X.nDr)} نفر</small></span><b>${uAmt(u, X.dr)}</b></div>
      <div class="${X.cr ? "dr" : ""}"><span>بدهی ما <small>${fa(X.nCr)} نفر</small></span><b>${uAmt(u, X.cr)}</b></div></div>
      <div class="kv big"><span>خالص</span><b class="${fdCls(X.net)}">${fdU(u, X.net)}</b></div></a>`; }).join("") : `<p class="empty">همه‌ی حساب‌ها تسویه است.</p>`}`;
}

/* ---------- دانلود برنامه‌ها (owner 2026-12-13): the Windows app «ولور» (desktop/, Tauri) from GitHub Releases. The button
   always points at the newest installer (releases/latest/download/vellor-setup.exe, a fixed name set in desktop.yml);
   version, size and date come from GitHub's API and are kept on this device for when the API doesn't answer. ---------- */
const APPS_REL = "https://api.github.com/repos/LEON-Gold/vellor/releases/latest";
const APPS_DL = "https://github.com/LEON-Gold/vellor/releases/latest/download/vellor-setup.exe";
function appsInfo(r) {
  const a = (r.assets || []).find(x => x.name === "vellor-setup.exe") || (r.assets || []).find(x => /setup\.exe$/i.test(x.name));
  return { v: String(r.tag_name || "").replace(/^v/, ""), size: a ? a.size : 0, at: r.published_at || "" };
}
function appsView() {
  let info = null; try { info = JSON.parse(lsGet("vellor.apps") || "null"); } catch {}
  const meta = i => !i ? `<span>در حال خواندن نسخه…</span>`
    : `<span>نسخه‌ی ${faDigits(i.v)}</span>${i.size ? `<span>${faDigits((i.size / 1048576).toFixed(1))} مگابایت</span>` : ""}${i.at ? `<span>${faDigits(J.str(J.dayOf(new Date(i.at))))}</span>` : ""}`;
  shell("دانلود برنامه‌ها", `<p class="note">ولور را روی کامپیوتر مثل یک برنامه‌ی جدا باز کنید؛ همان اطلاعات و همان ورود، بدون مرورگر.</p>
    <section class="card appc"><div class="apph"><span class="appi" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 5.5l7.5-1v7H3zM11.5 4.4L21 3v8.5h-9.5zM3 12.5h7.5v7L3 18.5zM11.5 12.5H21V21l-9.5-1.4z"/></svg></span>
      <div><h2>ولور برای ویندوز</h2><p class="appm" id="appm">${meta(info)}</p></div></div>
      <a class="btn pri wide appdl" href="${APPS_DL}" download>دانلود</a>
      <ol class="hsteps appst"><li>فایل «⁨vellor-setup.exe⁩» را باز کنید.</li>
        <li>فقط بار اول ممکن است ویندوز بگوید «⁨Windows protected your PC⁩»؛ «⁨More info⁩» و بعد «⁨Run anyway⁩» را بزنید.</li>
        <li>نصب چند ثانیه طول می‌کشد و «ولور» در منوی استارت می‌آید؛ بازش کنید و با نام و رمز خودتان وارد شوید.</li></ol>
      <p class="note">نسخه‌های تازه خودشان نصب می‌شوند: برنامه پیام «نسخه‌ی تازه آمد — نصب کن» را نشان می‌دهد و بعد از نصب دوباره باز می‌شود.</p></section>`);
  fetch(APPS_REL, { headers: { Accept: "application/vnd.github+json" } }).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(r => {
    const i = appsInfo(r); if (!i.v) return; lsSet("vellor.apps", JSON.stringify(i));
    const m = document.getElementById("appm"); if (m) m.innerHTML = meta(i);
  }).catch(() => { const m = document.getElementById("appm"); if (m && !info) m.innerHTML = `<span>تازه‌ترین نسخه</span>`; });
}

FE.ui({ shell, toast, me }); // FI phase E screens use the same page frame
/* ---------- راهنما (owner 2026-12-09): «؟» in each page's header opens that page's help (a bottom sheet on the phone, a side
   panel on the computer); #/help lists every section, a seller only theirs. The text lives in js/help.js. ---------- */
// the page's help key comes from js/help.js (tab ۳); its fallback to «home» is not used for pages it doesn't know (#/more, #/help)
function pageHelp(h) {
  const first = h.slice(1).split("?")[0].split("/").filter(Boolean)[0], k = helpKey(h);
  return k && HELP[k] && (k !== "home" || !first) && (HELP[k].who === "all" || isOwner()) ? k : null;
}
const HGROUPS = [["کار روزانه", ["home", "invoices", "inv-new", "parties", "party", "payments"]], ["کالا و طلا", ["products", "cats", "prices", "market", "melt", "metal", "metal-count"]],
  ["پول", ["till", "paysvc", "expenses", "xcats", "report"]], ["مدیر", ["fi-home", "fi-audit", "fi", "fi-profit", "log", "hist", "users"]], ["تنظیمات", ["settings", "sync", "apps"]]];
const helpSeen = k => HELP[k] && (HELP[k].who === "all" || isOwner());
const helpBody = H => `${(H.p || []).map(x => `<p>${esc(x)}</p>`).join("")}
  ${H.steps && H.steps.length ? `<h3>قدم‌به‌قدم</h3><ol class="hsteps">${H.steps.map(x => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}
  ${H.tips && H.tips.length ? `<h3>نکته‌ها</h3><ul class="htips">${H.tips.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`;
function openHelp(k) {
  const H = HELP[k]; if (!H || !helpSeen(k)) return;
  const d = document.createElement("dialog"); d.className = "help-dlg"; d.setAttribute("aria-label", "راهنما: " + H.t);
  d.innerHTML = `<div class="hgrip" aria-hidden="true"></div><header class="hhead"><span class="hmark" aria-hidden="true">؟</span><div><small>راهنما</small><h2>${esc(H.t)}</h2></div>
    <button class="ic" data-x aria-label="بستن"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
    <div class="hbody">${helpBody(H)}</div><footer class="hfoot"><a class="btn sm ghost" href="#/help/${k}">همه‌ی راهنما</a></footer>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  d.onclick = e => { if (e.target === d || e.target.closest("[data-x]") || e.target.closest("a")) d.close(); };
}
function helpView(open) {
  const G = HGROUPS.concat([["سایر", Object.keys(HELP).filter(k => !HGROUPS.some(([, L]) => L.includes(k)))]]).map(([g, L]) => [g, L.filter(helpSeen)]).filter(([, L]) => L.length);
  shell("راهنما", `<p class="note">راهنمای هر بخش برنامه. در هر صفحه هم دکمه‌ی «؟» بالای صفحه راهنمای همان صفحه را باز می‌کند.</p>
    ${G.map(([g, L]) => `<section class="hgrp"><h2 class="sgrp">${g}</h2>${L.map(k => `<details class="card hcard" id="h-${k}"${k === open ? " open" : ""}><summary><span class="t">${esc(HELP[k].t)}</span>${HELP[k].p && HELP[k].p[0] ? `<span class="s">${esc(HELP[k].p[0])}</span>` : ""}</summary><div class="hbody">${helpBody({ ...HELP[k], p: (HELP[k].p || []).slice(1) })}</div></details>`).join("")}</section>`).join("") || `<p class="empty">هنوز راهنمایی نوشته نشده.</p>`}`);
  if (open) { const e = document.getElementById("h-" + open); if (e) e.scrollIntoView({ block: "start" }); }
}

export function render() {
  const h = location.hash || "#/";
  if (h.startsWith("#join=")) { const k = decodeURIComponent(h.slice(6)); history.replaceState(null, "", location.pathname); main().innerHTML = `<div class="gate"><p class="note">در حال اتصال…</p></div>`;
    DB.connect(k).then(() => render(), () => connectView("این لینک اتصال معتبر نیست یا اینترنت وصل نیست.")); return; }
  if (h === "#/connect") return connectView();
  if (!DB.info().connected && !lsGet("vellor.local") && !DB.count()) return connectView();
  if (!DB.all("users").length) return DB.info().status === "sync" ? (main().innerHTML = `<div class="gate"><p class="note">در حال دریافت اطلاعات…</p></div>`) : ownerSetup();
  if (!me()) return loginView();
  movePayments(); autoBackup(); syncSvc();
  const [path, qs] = h.slice(1).split("?"), P = new URLSearchParams(qs || ""), seg = path.split("/").filter(Boolean);
  // a seller sent to a managers-only page sees home, and the address says so too (FI A, 2026-12-09)
  const owner = isOwner(), R = (fn, own) => own && !owner ? (history.replaceState(null, "", location.pathname + location.search + "#/"), homeView()) : fn();
  document.body.classList.toggle("printing", seg[0] === "print");
  switch (seg[0]) {
    case undefined: return homeView();
    case "invoices": return invoicesView();
    case "inv": return seg[1] === "new" ? invFormView("new", P) : seg[2] === "edit" ? R(() => invFormView(seg[1], P), 1) : invView(seg[1]);
    case "parties": return partiesView();
    case "party": return seg[1] === "new" || seg[2] === "edit" ? partyForm(seg[1], P) : partyView(seg[1]);
    case "print": return seg[1] === "inv" ? printInv(seg[2]) : printParty(seg[2]);
    case "payments": case "pay": return go("#/invoices");
    case "products": return productsView();
    case "product": return seg[1] === "new" || seg[2] === "edit" ? R(() => productForm(seg[1]), 1) : productView(seg[1]);
    case "cats": return R(catsView, 1);
    case "xcats": return R(() => catsView("xcats"), 1);
    case "till": return R(tillView, 1);
    case "paysvc": return R(paysvcView, 1);
    case "expenses": return R(expensesView, 1);
    case "expense": return R(() => expenseForm(seg[1]), 1);
    case "report": return R(reportView, 1);
    case "prices": return R(pricesView, 1);
    case "settings": return R(settingsView, 1);
    case "users": return R(usersView, 1);
    case "sync": return syncView();
    case "fi": return R(() => seg[1] === "p" ? fiParty(seg[2]) : seg[1] === "profit" ? fiProfit() : seg[1] === "home" ? FE.home() : seg[1] === "audit" ? FE.auditView(P) : seg[1] === "who" ? FE.whoView(P) : seg[1] === "sales" ? FE.salesView() : fiView(), 1);
    case "metal": return R(() => metalView(seg), 1);
    case "log": return R(logView, 1);
    case "hist": return R(() => histView(seg[1], seg[2]), 1);
    case "market": return seg[1] ? marketItem(seg[1]) : marketView();
    case "melt": return meltView();
    case "more": return moreView();
    case "apps": return appsView();
    case "help": return helpView(seg[1]);
    default: return homeView();
  }
}
addEventListener("hashchange", () => { animate = true; if (location.hash !== "#/settings") S.lgFor = null; if (!/^#\/inv\/(new|[^/]+\/edit)/.test(location.hash)) S.inv = null; if (!/^#\/(party\/[^/]+\/edit|party\/new)/.test(location.hash)) S.pfFor = null; if (!/^#\/pay\//.test(location.hash)) S.payFor = null; if (!/^#\/product\/[^/]+\/edit/.test(location.hash)) S.prFor = null; S.devOpen = false; render(); scrollTo(0, 0); });
let rt = 0;
DB.subscribe(w => { // another device's change, or the sync light: repaint unless someone is typing in a form
  if (w === "status") { const s = $(".sync"); if (s) { const i = DB.info(); s.className = "sync " + { ok: "ok", sync: "busy", offline: "warn", error: "bad", auth: "bad", local: "off" }[i.status]; } if (!$("form")) { clearTimeout(rt); rt = setTimeout(render, 100); } else if (!me() && $("#lg") && !$("#lg").p.value && $("#lg").dataset.us !== usersSig()) { clearTimeout(rt); rt = setTimeout(render, 100); } return; }
  if (!$("form") && !document.body.classList.contains("printing")) { clearTimeout(rt); rt = setTimeout(render, 150); }
  else if (!me() && $("#lg") && !$("#lg").p.value && $("#lg").dataset.us !== usersSig()) { clearTimeout(rt); rt = setTimeout(render, 150); } // a new user arrived: refresh the list, never while a password is typed
});
(async () => {
  const t = lsGet("vellor.theme"); if (t) document.documentElement.dataset.theme = t;
  await DB.init(); render();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
window.__vellor = { DB, S, render }; // for the tests
