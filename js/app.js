// Vellor gallery accounting: screens. Data lives in store.js, arithmetic in calc.js.
import * as DB from "./store.js";
import * as J from "./jalali.js";
import { num, digits, fa, gr, r0, g3, faDigits, saleLine, buyLine, invoiceTotals, balance, priceOn, period, report, nidOk, cardOk, latin } from "./calc.js";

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

export const PAY = { cash: "نقد", pos: "کارتخوان", card: "کارت به کارت", check: "چک" };
const RECEIPT = new Set(["pos", "card"]);
export const XCAT = { rent: "اجاره", wage: "حقوق و دستمزد", bills: "قبض‌ها", repair: "تعمیر و ساخت", pack: "بسته‌بندی", ads: "تبلیغات", tax: "مالیات و عوارض", bank: "کارمزد بانک", other: "سایر" };

// ---------- state ----------
const st = () => ({ invoices: DB.all("invoices"), payments: DB.all("payments"), prices: DB.all("prices"), expenses: DB.all("expenses") });
const shop = () => DB.get("settings", "shop") || { name: "گالری ولور", tax: 0, wage: 0, profit: 0, terms: "" };
const todayPrice = () => priceOn(DB.all("prices"), day());
const me = () => { const u = DB.get("users", lsGet("vellor.user") || ""); return u && !u.off ? u : null; };
const isOwner = () => (me() || {}).role === "owner";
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

// ---------- layout ----------
// [href, label, icon path, managers only, where: "" both · "m" phone tabs only · "d" side menu only]
const NAV = [["#/", "خانه", "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z", 0, ""], ["#/invoices", "فاکتورها", "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5", 0, ""],
  ["#/parties", "طرف‌حساب‌ها", "M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 19v-1a3 3 0 0 0-2-2.8M17 5.2a3 3 0 0 1 0 5.6", 0, ""],
  ["#/report", "سود و گزارش", "M4 20V10M10 20V4M16 20v-7M22 20H2", 1, ""],
  ["#/payments", "پرداخت و دریافت", "M4 7h13l-3-3M20 17H7l3 3", 1, "d"], ["#/products", "موجودی کالا", "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8", 0, "d"],
  ["#/expenses", "هزینه‌های مغازه", "M3 7h18v12H3zM3 11h18M16 15h2", 1, "d"], ["#/prices", "تعیین قیمت", "M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6", 1, "d"],
  ["#/users", "پنل مدیر", "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z", 1, "d"], ["#/settings", "سربرگ و تنظیمات", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z", 1, "d"],
  ["#/sync", "همگام‌سازی و پشتیبان", "M20 11a8 8 0 0 0-14.9-3M4 13a8 8 0 0 0 14.9 3M20 4v4h-4M4 20v-4h4", 0, "d"], ["#/more", "بیشتر", "M4 6h16M4 12h16M4 18h16", 0, "m"]];
const SYNC = { ok: "همگام", sync: "در حال همگام‌سازی", offline: "بدون اینترنت", error: "خطا", auth: "کلید نامعتبر", local: "فقط این دستگاه" };
const DOT = { ok: "ok", sync: "busy", offline: "warn", error: "bad", auth: "bad", local: "off" };
let animate = true; // a new page slides in and its numbers count up; a repaint for another device's change stays still
function shell(title, body, o = {}) {
  const i = DB.info(), h = location.hash || "#/", u = me() || {};
  const on = href => href === "#/" ? h === "#/" || h === "" : h.startsWith(href) || (href === "#/invoices" && h.startsWith("#/inv/")) || (href === "#/parties" && h.startsWith("#/party/")) || (href === "#/payments" && h.startsWith("#/pay/")) || (href === "#/products" && h.startsWith("#/product/")) || (href === "#/expenses" && h.startsWith("#/expense/"));
  main().innerHTML = `<nav class="side${o.noNav ? " nonav" : ""}" aria-label="بخش‌ها"><div class="sbrand"><div class="mark">V</div><div><b>VELLOR</b><span>${esc(shop().name || "گالری ولور")}</span></div></div>
      <button class="btn pri snew" data-act="newdoc">+ سند جدید</button>
      ${NAV.filter(n => !n[3] || isOwner()).map(([href, t, d, , w]) => `<a href="${href}" class="${w}${on(href) ? " on" : ""}"${on(href) ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24"><path d="${d}"/></svg><span>${t}</span></a>`).join("")}
      <div class="sfoot"><span>${esc(u.name || "")} · ${u.role === "owner" ? "مدیر" : "فروشنده"}</span><button class="lnk" data-act="logout">خروج</button></div></nav>
    <div class="page"><header class="top"><div class="ttl">${o.back ? `<button class="ic back" data-act="back" aria-label="بازگشت"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>` : `<div class="mark m" aria-hidden="true">V</div>`}<div><h1>${esc(title)}</h1>${o.sub ? `<p>${o.sub}</p>` : ""}</div></div>
      <button class="sync ${DOT[i.status]}" data-act="syncinfo" aria-label="همگام‌سازی: ${SYNC[i.status]}"><i></i><span>${SYNC[i.status]}</span></button></header>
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
  main().innerHTML = `<div class="gate"><div class="brand"><div class="mark big">V</div><b>VELLOR</b><span>حسابداری گالری ولور</span></div>
    <form id="cn" class="card"><h2>همگام‌سازی دستگاه‌ها</h2><p class="note">اطلاعات همه‌ی دستگاه‌های مغازه در یک مخزن خصوصی گیت‌هاب نگه داشته می‌شود. کلید گیت‌هاب را بچسبانید، یا لینکی را که از دستگاه دیگر گرفته‌اید باز کنید.</p>
    <label class="f wide"><span>کلید گیت‌هاب</span><input name="k" type="password" dir="ltr" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
    <p class="err">${esc(msg)}</p><button class="btn pri wide">اتصال</button>
    <button type="button" class="btn ghost wide" data-act="localonly">فعلاً فقط روی همین دستگاه</button></form></div>`;
  $("#cn").onsubmit = async e => { e.preventDefault(); const b = $("button", e.target); b.disabled = true; b.textContent = "در حال اتصال…";
    try { await DB.connect(e.target.k.value); render(); } catch (x) { connectView(x.status === 401 || x.status === 403 ? "این کلید اجازه‌ی خواندن و نوشتن مخزن vellor-data را ندارد." : x.status === 0 ? "کلید را بنویسید." : "به گیت‌هاب وصل نشد؛ اینترنت را بررسی کنید."); } };
}
async function hashPin(pin, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 120000 }, k, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function setPin(u, pin) { const salt = DB.newId() + DB.newId(); return { ...u, salt, pin: await hashPin(pin, salt) }; }
function ownerSetup() {
  main().innerHTML = `<div class="gate"><div class="brand"><div class="mark big">V</div><b>VELLOR</b><span>حسابداری گالری ولور</span></div>
    <form id="ow" class="card"><h2>مدیر مغازه</h2><p class="note">اولین کاربر، مدیر است: همه‌ی بخش‌ها را می‌بیند و فروشنده‌ها را اضافه می‌کند.</p>
    ${field("نام", "n", "", { wide: 1, req: 1 })}${field("رمز (۴ تا ۸ رقم)", "p", "", { wide: 1, tel: 1, type: "password" })}<p class="err"></p><button class="btn pri wide">شروع</button></form></div>`;
  $("#ow").onsubmit = async e => { e.preventDefault(); const f = e.target, n = f.n.value.trim(), p = digits(f.p.value);
    if (!n || !/^\d{4,8}$/.test(p)) { $(".err", f).textContent = "نام و یک رمز ۴ تا ۸ رقمی بنویسید."; return; }
    const u = DB.save("users", await setPin({ name: n, role: "owner" }, p)); lsSet("vellor.user", u.id);
    if (!DB.get("settings", "shop")) DB.save("settings", { id: "shop", name: "گالری ولور", tax: 0, wage: 0, profit: 0, terms: "" });
    go("#/"); };
}
function loginView() {
  const us = DB.all("users").filter(u => !u.off);
  main().innerHTML = `<div class="gate"><div class="brand"><div class="mark big">V</div><b>VELLOR</b><span>حسابداری گالری ولور</span></div>
    <form id="lg" class="card"><h2>ورود</h2>${select("کاربر", "u", Object.fromEntries(us.map(u => [u.id, u.name + (u.role === "owner" ? " (مدیر)" : "")])), us[0] && us[0].id, { wide: 1 })}
    ${field("رمز", "p", "", { wide: 1, tel: 1, type: "password" })}<p class="err"></p><button class="btn pri wide">ورود</button></form></div>`;
  $("#lg").onsubmit = async e => { e.preventDefault(); const f = e.target, u = DB.get("users", f.u.value);
    if (!u || (await hashPin(digits(f.p.value), u.salt)) !== u.pin) { $(".err", f).textContent = "رمز درست نیست."; return; }
    lsSet("vellor.user", u.id); go("#/"); };
}

// ---------- home ----------
function homeView() {
  const d = day(), price = todayPrice(), R = report(st(), d, d), mine = me();
  const recent = DB.all("invoices").sort((a, b) => b.u - a.u).slice(0, 6);
  shell(shop().name || "گالری ولور", `
    <section class="card price"><div><small>قیمت هر گرم طلای ۱۸ عیار امروز</small><b>${price ? moneyC(price) : "تعیین نشده"}</b></div>
      ${isOwner() ? `<a class="btn sm" href="#/prices">تعیین قیمت</a>` : ""}</section>
    <div class="quick home-q"><a class="btn pri" href="#/inv/new?type=sale">فاکتور فروش</a><a class="btn" href="#/inv/new?type=buy">خرید از مشتری</a>
      ${isOwner() ? `<a class="btn" href="#/pay/new">پرداخت / دریافت</a><a class="btn" href="#/expense/new">هزینه</a>` : ""}</div>
    ${isOwner() ? `<section class="card"><h2>امروز</h2><div class="kpis">
      <div><small>فروش</small><b>${cnt(R.sales)} فاکتور</b><span>${money(R.saleR)}</span></div>
      <div><small>سود</small><b>${moneyC(R.profitR)}</b><span>${cnt(R.profitG, "g")} گرم</span></div>
      <div><small>خرید از مشتری</small><b>${cnt(R.buyG, "g")} گرم</b><span>${money(R.buyR)}</span></div>
      <div><small>هزینه‌ها</small><b>${moneyC(R.expR)}</b><span>${gr(R.expG)} گرم</span></div></div></section>`
    : `<section class="card"><h2>فروش امروز ${esc(mine.name)}</h2><p class="big">${fa((R.sellers[mine.name] || {}).n || 0)} فاکتور · ${money((R.sellers[mine.name] || {}).total || 0)}</p></section>`}
    <section class="card"><h2>آخرین فاکتورها</h2>${recent.length ? `<div class="list">${recent.map(invRow).join("")}</div>` : `<p class="empty">هنوز فاکتوری ثبت نشده.</p>`}</section>`, { sub: dstr(d) });
}
const invRow = i => { const t = invoiceTotals(i);
  return `<a class="row" href="#/inv/${i.id}"><span class="t">${esc(partyName(i.partyId))}<em class="tag ${i.type}">${i.type === "buy" ? "خرید" : "فروش"} ${faDigits(i.no || "")}</em></span>
    <span class="s">${dstr(i.day)}${i.seller ? " · " + esc(i.seller) : ""}</span><span class="v">${money(t.total)}${t.remain ? `<small class="${i.type === "buy" ? "cr" : "dr"}">مانده ${fa(Math.abs(t.remain))}</small>` : ""}</span></a>`; };

// ---------- invoices ----------
function invoicesView() {
  const q = (S.iq || "").trim(), L = DB.all("invoices").filter(i => (S.it || "all") === "all" || i.type === S.it)
    .filter(i => !q || (partyName(i.partyId) + " " + (i.no || "") + " " + (i.seller || "")).includes(latin(q)) || (partyName(i.partyId)).includes(q)).sort((a, b) => b.day - a.day || b.u - a.u);
  shell("فاکتورها", `<div class="filters"><input id="iq" type="search" placeholder="جستجو: نام، شماره، فروشنده" value="${esc(S.iq || "")}">
    <div class="seg">${[["all", "همه"], ["sale", "فروش"], ["buy", "خرید از مشتری"]].map(([k, t]) => `<button data-act="itype" data-k="${k}" class="${(S.it || "all") === k ? "on" : ""}">${t}</button>`).join("")}</div></div>
    ${L.length ? `<div class="list">${L.slice(0, 300).map(invRow).join("")}</div>` : `<p class="empty">فاکتوری پیدا نشد.</p>`}`);
  const iq = $("#iq"); iq.oninput = () => { S.iq = iq.value; const p = iq.selectionStart; invoicesView(); const n = $("#iq"); n.focus(); n.setSelectionRange(p, p); };
}
const S = {}; // screen state that survives re-renders (filters, the invoice being typed)

function newInvoice(type, partyId) {
  const sh = shop(), u = me();
  return { type, partyId: partyId || "", day: day(), price: todayPrice(), seller: u.role === "seller" ? u.name : "", discount: 0, note: "", tax: +sh.tax || 0,
    lines: [type === "buy" ? { desc: "", weight: "", karat: 18, price: "" } : { desc: "", weight: "", karat: 18, wage: sh.wage || "", profit: sh.profit || "" }], pays: [] };
}
function invFormView(id, params) {
  const old = id !== "new" ? DB.get("invoices", id) : null;
  if (old && !isOwner()) return invView(id);
  if (!S.inv || S.invFor !== (id + (params.get("type") || ""))) { S.inv = old ? structuredClone(old) : newInvoice(params.get("type") === "buy" ? "buy" : "sale", params.get("party")); S.invFor = id + (params.get("type") || ""); }
  const I = S.inv, buy = I.type === "buy", sellers = DB.all("users").filter(u => !u.off);
  shell(old ? `ویرایش ${buy ? "خرید" : "فاکتور"} ${faDigits(old.no)}` : buy ? "خرید از مشتری" : "فاکتور فروش", `<form id="inv" class="inv-form" autocomplete="off"><div class="stack inv-main">
    <section class="card"><h2>${buy ? "فروشنده‌ی طلا (مشتری)" : "خریدار"}</h2>${partyPicker(I.partyId)}</section>
    <section class="card"><h2>مشخصات</h2><div class="grid">
      ${field("تاریخ", "date", dstr(I.day), { tel: 1 })}${field("قیمت هر گرم ۱۸ عیار (ریال)", "price", moneyIn(I.price), { num: 1 }).replace('class="num"', 'class="num money"')}
      ${isOwner() ? select("فروشنده", "seller", Object.fromEntries([["", "—"]].concat(sellers.map(u => [u.name, u.name]))), I.seller) : `<div class="f"><span>فروشنده</span><b class="fixed">${esc(I.seller)}</b></div>`}
      ${buy ? "" : field("مالیات بر ارزش افزوده (٪ اجرت و سود)", "tax", I.tax ? fa(I.tax, 2) : "", { num: 1 })}</div></section>
    <section class="card"><h2>${buy ? "طلای خریداری‌شده" : "اقلام"}</h2><div id="lines">${I.lines.map((l, i) => lineCard(I, l, i)).join("")}</div>
      <button type="button" class="btn ghost wide" data-act="addline">+ ردیف دیگر</button></section>
    <section class="card"><h2>${buy ? "پرداخت به مشتری" : "دریافت از مشتری"}</h2>${field("تخفیف (ریال)", "discount", moneyIn(I.discount), { num: 1 }).replace('class="num"', 'class="num money"')}
      <div id="pays">${I.pays.map((p, i) => payRow(p, i)).join("")}</div><button type="button" class="btn ghost wide" data-act="addpay">+ ${buy ? "پرداخت" : "دریافت"}</button></section>
    <section class="card">${field("توضیحات", "note", I.note, { wide: 1 })}</section></div>
    <aside class="inv-side"><section class="card totals" id="tot"></section>
    <div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old ? `<button type="button" class="btn danger" data-act="delinv" data-id="${old.id}">حذف</button>` : ""}</div></aside></form>`, { back: 1, noNav: 1, wide: 1 });
  bindPartyPicker(pid => { I.partyId = pid; });
  const f = $("#inv");
  f.addEventListener("input", () => { readInv(f); paintTotals(); });
  f.addEventListener("change", e => { readInv(f); if (e.target.name === "pmethod") { $("#pays").innerHTML = I.pays.map(payRow).join(""); } if (e.target.name === "lprod") { const pr = DB.get("products", e.target.value), l = I.lines[+e.target.dataset.i];
      if (pr) Object.assign(l, { productId: pr.id, desc: (pr.code ? pr.code + " " : "") + pr.name, weight: pr.weight, karat: pr.karat || 18, wage: pr.wage ?? l.wage, costWage: pr.costWage || "" }); else delete l.productId;
      $("#lines").innerHTML = I.lines.map((x, i) => lineCard(I, x, i)).join(""); } paintTotals(); });
  f.onsubmit = e => { e.preventDefault(); readInv(f); saveInvoice(old); };
  paintTotals();
}
function partyPicker(pid) {
  const p = DB.get("parties", pid);
  return `<div class="picker" id="pp">${p ? `<div class="chosen"><b>${esc(p.name)}</b><span>${esc(faDigits(p.phone || ""))}${p.nid ? " · کد ملی " + faDigits(p.nid) : ""}</span><button type="button" class="btn sm ghost" data-act="pclear">تغییر</button></div>`
    : `<input id="pq" type="search" placeholder="نام، تلفن یا کد ملی" aria-label="جستجوی طرف‌حساب"><div id="pr" class="list mini"></div>`}</div>`;
}
let onPick = null;
function bindPartyPicker(cb) {
  onPick = cb; const q = $("#pq"); if (!q) return;
  const paint = () => { const v = latin(q.value.trim()), L = DB.all("parties").filter(p => !v || (p.name + " " + (p.phone || "") + " " + (p.nid || "")).includes(v) || p.name.includes(q.value.trim())).sort((a, b) => b.u - a.u).slice(0, 8);
    $("#pr").innerHTML = L.map(p => `<button type="button" class="row" data-act="pick" data-id="${p.id}"><span class="t">${esc(p.name)}</span><span class="s">${esc(faDigits(p.phone || ""))}</span></button>`).join("")
      + `<button type="button" class="row add" data-act="pnew"><span class="t">+ طرف‌حساب جدید${q.value.trim() ? ": «" + esc(q.value.trim()) + "»" : ""}</span></button>`; };
  q.oninput = paint; paint();
}
function lineCard(I, l, i) {
  const buy = I.type === "buy", prods = DB.all("products").filter(p => p.status !== "sold" || p.id === l.productId);
  return `<div class="line" data-i="${i}"><div class="lh"><b>ردیف ${fa(i + 1)}</b>${I.lines.length > 1 ? `<button type="button" class="ic" data-act="delline" data-i="${i}" aria-label="حذف ردیف">✕</button>` : ""}</div><div class="grid">
    ${!buy && prods.length ? `<label class="f wide"><span>از موجودی</span><select name="lprod" data-i="${i}"><option value="">— کالای آزاد —</option>${prods.map(p => `<option value="${p.id}"${p.id === l.productId ? " selected" : ""}>${esc(faDigits((p.code ? p.code + " · " : "") + p.name + " · " + gr(p.weight) + " گرم"))}</option>`).join("")}</select></label>` : ""}
    <label class="f wide"><span>شرح</span><input name="ldesc" data-i="${i}" value="${esc(l.desc)}" placeholder="${buy ? "مثلاً النگو کهنه" : "مثلاً انگشتر"}"></label>
    <label class="f"><span>وزن (گرم)</span><input name="lw" data-i="${i}" class="num" inputmode="decimal" value="${esc(l.weight ? faDigits(l.weight) : "")}"></label>
    <label class="f"><span>عیار</span><input name="lk" data-i="${i}" class="num" inputmode="decimal" value="${esc(faDigits(l.karat ?? 18))}"></label>
    ${buy ? `<label class="f wide"><span>قیمت هر گرم ۱۸ (خالی = قیمت بالا)</span><input name="lp" data-i="${i}" class="num money" inputmode="numeric" value="${moneyIn(l.price)}"></label>`
    : `<label class="f"><span>اجرت ٪</span><input name="lwage" data-i="${i}" class="num" inputmode="decimal" value="${esc(l.wage !== "" && l.wage != null ? faDigits(l.wage) : "")}"></label>
       <label class="f"><span>سود ٪</span><input name="lprofit" data-i="${i}" class="num" inputmode="decimal" value="${esc(l.profit !== "" && l.profit != null ? faDigits(l.profit) : "")}"></label>
       <label class="f wide"><span>اجرت خرید ٪ (برای حساب سود، چاپ نمی‌شود)</span><input name="lcost" data-i="${i}" class="num" inputmode="decimal" value="${esc(l.costWage ? faDigits(l.costWage) : "")}"></label>`}
    </div><p class="lsum" id="ls${i}"></p></div>`;
}
function payRow(p, i) {
  const rc = RECEIPT.has(p.method), r = p.rcpt || {};
  return `<div class="pay" data-i="${i}"><div class="grid">${select("روش", "pmethod", PAY, p.method || "cash").replace('name="pmethod"', `name="pmethod" data-i="${i}"`)}
    <label class="f"><span>مبلغ (ریال)</span><input name="pamt" data-i="${i}" class="num money" inputmode="numeric" value="${moneyIn(p.amount)}"></label>
    ${rc ? `<label class="f"><span>شماره رسید / پیگیری</span><input name="rno" data-i="${i}" class="num" inputmode="numeric" value="${esc(faDigits(r.no || ""))}"></label>
      <label class="f"><span>شماره کارت</span><input name="rcard" data-i="${i}" class="num" inputmode="numeric" value="${esc(faDigits(r.card || ""))}" placeholder="۱۶ رقم"></label>
      <label class="f"><span>نام صاحب کارت</span><input name="rname" data-i="${i}" value="${esc(r.name || "")}"></label>
      <label class="f"><span>کد ملی صاحب کارت</span><input name="rnid" data-i="${i}" class="num" inputmode="numeric" value="${esc(faDigits(r.nid || ""))}"></label>` : ""}
    </div><button type="button" class="btn sm ghost" data-act="delpay" data-i="${i}">حذف این ردیف</button></div>`;
}
function readInv(f) {
  const I = S.inv, d = J.parse(f.date.value); if (d) I.day = d;
  I.price = num(f.price.value); if (f.seller) I.seller = f.seller.value; if (f.tax) I.tax = num(f.tax.value);
  I.discount = num(f.discount.value); I.note = f.note.value.trim();
  $$(".line", f).forEach(el => { const i = +el.dataset.i, l = I.lines[i], v = n => { const x = $(`[name=${n}]`, el); return x ? x.value : undefined; };
    l.desc = v("ldesc").trim(); l.weight = num(v("lw")); l.karat = num(v("lk")) || 18;
    if (I.type === "buy") l.price = num(v("lp")); else { l.wage = v("lwage") === "" ? "" : num(v("lwage")); l.profit = v("lprofit") === "" ? "" : num(v("lprofit")); l.costWage = v("lcost") === "" ? "" : num(v("lcost")); } });
  $$(".pay", f).forEach(el => { const p = I.pays[+el.dataset.i], v = n => { const x = $(`[name=${n}]`, el); return x ? x.value : ""; };
    p.method = v("pmethod") || "cash"; p.amount = num(v("pamt"));
    if (RECEIPT.has(p.method)) p.rcpt = { no: digits(v("rno")), card: digits(v("rcard")), name: v("rname").trim(), nid: digits(v("rnid")) }; else delete p.rcpt; });
}
function calcInv(I) {
  const lines = I.lines.filter(l => l.weight > 0).map(l => I.type === "buy" ? buyLine(l, I.price) : saleLine(l, I.price, I.tax));
  return { ...I, lines };
}
function paintTotals() {
  const I = S.inv, C = calcInv(I), T = invoiceTotals(C), buy = I.type === "buy";
  I.lines.forEach((l, i) => { const el = $("#ls" + i); if (!el) return; const c = C.lines.find(x => x === l) || (l.weight > 0 ? (buy ? buyLine(l, I.price) : saleLine(l, I.price, I.tax)) : null);
    el.innerHTML = c ? (buy ? `${gr(c.w750)} گرم ۷۵۰ × ${fa(c.price)} = <b>${fa(c.amount)}</b> ریال` : `طلا ${fa(c.gold)} + اجرت ${fa(c.wageR)} + سود ${fa(c.profitR)}${c.tax ? " + مالیات " + fa(c.tax) : ""} = <b>${fa(c.amount)}</b> ریال`) : ""; });
  $("#tot").innerHTML = `<div class="tr"><span>جمع اقلام</span><b>${money(T.sub)}</b></div>${T.disc ? `<div class="tr"><span>تخفیف</span><b>${money(T.disc)}</b></div>` : ""}
    <div class="tr big"><span>${buy ? "مبلغ خرید" : "مبلغ فاکتور"}</span><b>${money(T.total)}</b></div><div class="tr"><span>${buy ? "پرداخت‌شده" : "دریافت‌شده"}</span><b>${money(T.paid)}</b></div>
    <div class="tr big"><span>مانده</span><b class="${T.remain ? (buy ? "cr" : "dr") : ""}">${money(Math.abs(T.remain))}${T.remain ? (buy ? " (ولور بدهکار)" : " (مشتری بدهکار)") : ""}</b></div>`;
}
function saveInvoice(old) {
  const I = S.inv, C = calcInv(I);
  if (!I.partyId) return toast("خریدار را انتخاب کنید", 1);
  if (!(I.price > 0) && C.lines.some(l => !(l.price > 0))) return toast("قیمت هر گرم را بنویسید", 1);
  if (!C.lines.length) return toast("دست‌کم یک ردیف با وزن بنویسید", 1);
  for (const p of I.pays) { if (!(p.amount > 0)) return toast("مبلغ هر پرداخت را بنویسید یا ردیفش را حذف کنید", 1);
    if (p.rcpt) { if (p.rcpt.card && !cardOk(p.rcpt.card)) return toast("شماره کارت درست نیست (۱۶ رقم)", 1); if (p.rcpt.nid && !nidOk(p.rcpt.nid)) return toast("کد ملی صاحب کارت درست نیست", 1); } }
  if (!I.seller && I.type === "sale") return toast("فروشنده را انتخاب کنید", 1);
  const T = invoiceTotals(C); if (T.remain < 0) return toast("مبلغ پرداخت از مبلغ فاکتور بیشتر است", 1);
  const no = old ? old.no : String(DB.all("invoices").reduce((m, i) => Math.max(m, +i.no || 0), 1000) + 1);
  const rec = DB.save("invoices", { ...C, id: old && old.id, no, by: me().id, total: T.total });
  // pieces sold from stock leave it; a piece taken off this invoice goes back
  const was = new Set(((old || {}).lines || []).map(l => l.productId).filter(Boolean)), now = new Set(rec.lines.map(l => l.productId).filter(Boolean));
  for (const pid of now) { const p = DB.get("products", pid); if (p && p.status !== "sold") DB.save("products", { ...p, status: "sold", soldIn: rec.id }); }
  for (const pid of was) if (!now.has(pid)) { const p = DB.get("products", pid); if (p) DB.save("products", { ...p, status: "in", soldIn: "" }); }
  S.inv = null; toast("ذخیره شد"); go("#/inv/" + rec.id);
}
function invView(id) {
  const i = DB.get("invoices", id); if (!i) return go("#/invoices");
  const t = invoiceTotals(i), buy = i.type === "buy";
  shell(`${buy ? "خرید از مشتری" : "فاکتور فروش"} ${faDigits(i.no)}`, `<section class="card"><div class="kv"><span>${buy ? "فروشنده‌ی طلا" : "خریدار"}</span><a href="#/party/${i.partyId}">${esc(partyName(i.partyId))}</a></div>
    <div class="kv"><span>تاریخ</span><b>${dstr(i.day)}</b></div>${i.seller ? `<div class="kv"><span>فروشنده</span><b>${esc(i.seller)}</b></div>` : ""}<div class="kv"><span>قیمت هر گرم ۱۸</span><b>${money(i.price)}</b></div></section>
    <section class="card"><h2>${buy ? "طلای خریداری‌شده" : "اقلام"}</h2><div class="list">${i.lines.map(l => `<div class="row"><span class="t">${esc(faDigits(l.desc || "—"))}</span><span class="s">${gr(l.weight)} گرم · عیار ${fa(l.karat)}${buy ? "" : ` · اجرت ${fa(l.wage || 0, 2)}٪ · سود ${fa(l.profit || 0, 2)}٪`}</span><span class="v">${money(l.amount)}</span></div>`).join("")}</div></section>
    <section class="card">${i.pays.map(p => `<div class="kv"><span>${PAY[p.method]}${p.rcpt && p.rcpt.no ? " · رسید " + faDigits(p.rcpt.no) : ""}${p.rcpt && p.rcpt.name ? " · " + esc(p.rcpt.name) : ""}</span><b>${money(p.amount)}</b></div>`).join("")}
      <div class="kv big"><span>مبلغ ${buy ? "خرید" : "فاکتور"}</span><b>${money(t.total)}</b></div><div class="kv big"><span>مانده</span><b class="${t.remain ? (buy ? "cr" : "dr") : ""}">${money(Math.abs(t.remain))}</b></div></section>
    <div class="actions"><a class="btn pri" href="#/print/inv/${i.id}">چاپ / PDF</a>${isOwner() ? `<a class="btn" href="#/inv/${i.id}/edit">ویرایش</a>` : ""}</div>`, { back: 1 });
}

// ---------- printing (letterhead with stamp and signature) ----------
function letterhead() {
  const s = shop();
  return `<header class="lh-top"><div class="lh-brand">${s.logo ? `<img data-photo="${esc(s.logo)}" alt="">` : `<div class="mark">V</div>`}<div><b>VELLOR</b><span>${esc(s.name || "گالری ولور")}</span></div></div>
    <div class="lh-contact">${s.phone ? `<span>تلفن: ${esc(faDigits(s.phone))}</span>` : ""}${s.instagram ? `<span dir="ltr">${esc(s.instagram)}</span>` : ""}${s.address ? `<span>${esc(s.address)}</span>` : ""}</div></header>`;
}
const signs = (a, b) => `<div class="signs"><div><span>${a}</span></div><div><span>${b}</span></div></div>`;
function printInv(id) {
  const i = DB.get("invoices", id); if (!i) return go("#/invoices");
  const p = DB.get("parties", i.partyId) || {}, t = invoiceTotals(i), buy = i.type === "buy", s = shop();
  printShell(`${letterhead()}<div class="doc-title"><b>${buy ? "رسید خرید طلا از مشتری" : "فاکتور فروش"}</b><span>شماره ${faDigits(i.no)} · ${dstr(i.day)}${i.seller ? " · فروشنده: " + esc(i.seller) : ""}</span></div>
    <div class="who"><span>${buy ? "فروشنده" : "خریدار"}: <b>${esc(p.name || "")}</b></span>${p.nid ? `<span>کد ملی: ${faDigits(p.nid)}</span>` : ""}${p.phone ? `<span>تلفن: ${faDigits(p.phone)}</span>` : ""}${p.address ? `<span>نشانی: ${esc(p.address)}</span>` : ""}</div>
    <table class="items"><thead><tr><th>#</th><th>شرح</th><th>وزن (گرم)</th><th>عیار</th>${buy ? "<th>قیمت هر گرم ۱۸</th>" : "<th>قیمت طلا</th><th>اجرت</th><th>سود</th>" + (i.lines.some(l => l.tax) ? "<th>مالیات</th>" : "")}<th>مبلغ (ریال)</th></tr></thead>
    <tbody>${i.lines.map((l, n) => `<tr><td>${fa(n + 1)}</td><td>${esc(faDigits(l.desc))}</td><td>${gr(l.weight)}</td><td>${fa(l.karat)}</td>${buy ? `<td>${fa(l.price)}</td>` : `<td>${fa(l.gold)}</td><td>${fa(l.wageR)}<small> (${fa(l.wage || 0, 2)}٪)</small></td><td>${fa(l.profitR)}<small> (${fa(l.profit || 0, 2)}٪)</small></td>${i.lines.some(x => x.tax) ? `<td>${fa(l.tax)}</td>` : ""}`}<td>${fa(l.amount)}</td></tr>`).join("")}</tbody></table>
    <div class="sum"><div class="pays">${i.pays.map(x => `<div>${PAY[x.method]}: ${fa(x.amount)} ریال${x.rcpt ? ` <small>${[x.rcpt.no && "رسید " + faDigits(x.rcpt.no), x.rcpt.card && "کارت " + faDigits(x.rcpt.card.replace(/(\d{4})(?=\d)/g, "$1-")), x.rcpt.name, x.rcpt.nid && "کد ملی " + faDigits(x.rcpt.nid)].filter(Boolean).join(" · ")}</small>` : ""}</div>`).join("")}<div>قیمت هر گرم طلای ۱۸ عیار: ${fa(i.price)} ریال</div>${i.note ? `<div>توضیحات: ${esc(i.note)}</div>` : ""}</div>
      <div class="nums"><div><span>جمع</span><b>${fa(t.sub)}</b></div>${t.disc ? `<div><span>تخفیف</span><b>${fa(t.disc)}</b></div>` : ""}<div class="g"><span>مبلغ نهایی</span><b>${fa(t.total)}</b></div><div><span>${buy ? "پرداخت‌شده" : "دریافت‌شده"}</span><b>${fa(t.paid)}</b></div><div class="g"><span>مانده</span><b>${fa(Math.abs(t.remain))}</b></div></div></div>
    ${s.terms ? `<ol class="terms">${s.terms.split("\n").filter(x => x.trim()).map(x => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}
    ${signs("مهر و امضای گالری ولور", buy ? "امضای فروشنده‌ی طلا" : "امضای خریدار")}`);
}
function printParty(id) {
  const p = DB.get("parties", id); if (!p) return go("#/parties");
  const b = balance(id, DB.all("invoices"), DB.all("payments"), p), rows = statement(id);
  printShell(`${letterhead()}<div class="doc-title"><b>صورت‌حساب</b><span>${esc(p.name)} · ${dstr(day())}</span></div>
    <table class="items"><thead><tr><th>تاریخ</th><th>شرح</th><th>بدهکار</th><th>بستانکار</th></tr></thead><tbody>${rows.map(r => `<tr><td>${dstr(r.day)}</td><td>${esc(r.t)}</td><td>${r.dr ? fa(r.dr) : ""}</td><td>${r.cr ? fa(r.cr) : ""}</td></tr>`).join("")}</tbody></table>
    <div class="sum"><div></div><div class="nums"><div class="g"><span>مانده ریالی</span><b>${fa(Math.abs(b.r))} ${b.r > 0 ? "بدهکار" : b.r < 0 ? "بستانکار" : ""}</b></div>${b.g ? `<div><span>مانده گرمی</span><b>${gr(Math.abs(b.g))} ${b.g > 0 ? "بدهکار" : "بستانکار"}</b></div>` : ""}</div></div>
    ${signs("مهر و امضای گالری ولور", "امضای طرف‌حساب")}`);
}
function printShell(html) {
  main().innerHTML = `<div class="noprint bar"><button class="btn" data-act="back">بازگشت</button><button class="btn pri" data-act="print">چاپ / ذخیره PDF</button></div><article class="sheet">${html}</article>`;
  hydratePhotos(main());
}

// ---------- parties ----------
function partiesView() {
  const inv = DB.all("invoices"), pay = DB.all("payments"), q = (S.pq || "").trim(), f = S.pf || "all";
  const L = DB.all("parties").map(p => ({ p, b: balance(p.id, inv, pay, p) }))
    .filter(({ p, b }) => (!q || (p.name + " " + (p.phone || "") + " " + (p.nid || "")).includes(latin(q)) || p.name.includes(q)) && (f === "all" || (f === "dr" ? b.r > 0 || b.g > 0.0005 : f === "cr" ? b.r < 0 || b.g < -0.0005 : !b.r && Math.abs(b.g) < 0.0005)))
    .sort((a, b) => S.ps === "new" ? b.p.u - a.p.u : S.ps === "big" ? Math.abs(b.b.r) - Math.abs(a.b.r) : a.p.name.localeCompare(b.p.name, "fa"));
  shell("طرف‌حساب‌ها", `<div class="filters"><input id="pq" type="search" placeholder="نام، تلفن یا کد ملی" value="${esc(q)}">
    <div class="seg">${[["all", "همه"], ["dr", "بدهکار"], ["cr", "بستانکار"], ["zero", "تسویه"]].map(([k, t]) => `<button data-act="pfilt" data-k="${k}" class="${f === k ? "on" : ""}">${t}</button>`).join("")}</div>
    <select id="ps" aria-label="ترتیب"><option value="az">ترتیب الفبا</option><option value="new"${S.ps === "new" ? " selected" : ""}>تازه‌ترین</option><option value="big"${S.ps === "big" ? " selected" : ""}>بیشترین مانده</option></select></div>
    <a class="btn wide" href="#/party/new/edit">+ طرف‌حساب جدید</a>
    ${L.length ? `<div class="list">${L.map(({ p, b }) => `<a class="row" href="#/party/${p.id}"><span class="t">${esc(p.name)}</span><span class="s">${esc(faDigits(p.phone || ""))}</span><span class="v">${bal(b.r, "r")}${Math.abs(b.g) >= 0.0005 ? bal(b.g, "g") : ""}</span></a>`).join("")}</div>` : `<p class="empty">طرف‌حسابی پیدا نشد.</p>`}`);
  const pq = $("#pq"); pq.oninput = () => { S.pq = pq.value; const c = pq.selectionStart; partiesView(); const n = $("#pq"); n.focus(); n.setSelectionRange(c, c); };
  $("#ps").onchange = e => { S.ps = e.target.value; partiesView(); };
}
function statement(id) {
  const rows = [];
  for (const i of DB.all("invoices")) if (i.partyId === id) { const t = invoiceTotals(i);
    rows.push({ day: i.day, u: i.u, t: `${i.type === "buy" ? "خرید از او" : "فاکتور فروش"} ${i.no}`, dr: i.type === "buy" ? 0 : t.total, cr: i.type === "buy" ? t.total : 0, href: "#/inv/" + i.id });
    if (t.paid) rows.push({ day: i.day, u: i.u + 1, t: `${i.type === "buy" ? "پرداخت" : "دریافت"} همان فاکتور`, dr: i.type === "buy" ? t.paid : 0, cr: i.type === "buy" ? 0 : t.paid, href: "#/inv/" + i.id }); }
  for (const p of DB.all("payments")) if (p.partyId === id && p.unit !== "g") rows.push({ day: p.day, u: p.u, t: (p.dir === "in" ? "دریافت" : "پرداخت") + " · " + PAY[p.method || "cash"] + (p.note ? " · " + p.note : ""), dr: p.dir === "out" ? r0(p.amount) : 0, cr: p.dir === "in" ? r0(p.amount) : 0, href: "#/pay/" + p.id });
  return rows.sort((a, b) => a.day - b.day || a.u - b.u);
}
function partyView(id) {
  const p = DB.get("parties", id); if (!p) return go("#/parties");
  const b = balance(id, DB.all("invoices"), DB.all("payments"), p), rows = statement(id).reverse();
  shell(p.name, `<section class="card"><div class="balrow">${bal(b.r, "r")}${Math.abs(b.g) >= 0.0005 ? bal(b.g, "g") : ""}</div>
    ${p.phone ? `<div class="kv"><span>تلفن</span><a href="tel:${esc(digits(p.phone))}">${esc(faDigits(p.phone))}</a></div>` : ""}${p.nid ? `<div class="kv"><span>کد ملی</span><b>${faDigits(p.nid)}</b></div>` : ""}${p.address ? `<div class="kv"><span>نشانی</span><b>${esc(p.address)}</b></div>` : ""}${p.note ? `<div class="kv"><span>یادداشت</span><b>${esc(p.note)}</b></div>` : ""}
    ${p.idPhoto ? `<figure class="ph idcard"><img data-photo="${esc(p.idPhoto)}" alt="تصویر کارت ملی"><figcaption>کارت ملی</figcaption></figure>` : `<p class="note">تصویر کارت ملی ندارد.</p>`}</section>
    <div class="quick"><a class="btn pri" href="#/inv/new?type=sale&party=${id}">فاکتور فروش</a><a class="btn" href="#/inv/new?type=buy&party=${id}">خرید از او</a>${isOwner() ? `<a class="btn" href="#/pay/new?party=${id}">پرداخت / دریافت</a>` : ""}<a class="btn" href="#/party/${id}/edit">ویرایش</a><a class="btn" href="#/print/party/${id}">چاپ صورت‌حساب</a></div>
    <section class="card"><h2>گردش حساب</h2>${rows.length ? `<div class="list">${rows.map(r => `<a class="row" href="${r.href}"><span class="t">${esc(r.t)}</span><span class="s">${dstr(r.day)}</span><span class="v">${r.dr ? `<span class="dr">${fa(r.dr)} بدهکار</span>` : `<span class="cr">${fa(r.cr)} بستانکار</span>`}</span></a>`).join("")}</div>` : `<p class="empty">هنوز سندی ندارد.</p>`}</section>`, { back: 1 });
}
function partyForm(id, params) {
  const old = id !== "new" ? DB.get("parties", id) : null, p = old || { name: params.get("name") || "" };
  if (S.pfFor !== id) { S.pfFor = id; S.idPhoto = p.idPhoto || ""; }
  shell(old ? "ویرایش طرف‌حساب" : "طرف‌حساب جدید", `<form id="pfm" class="stack" autocomplete="off"><section class="card"><div class="grid">
    ${field("نام و نام خانوادگی", "name", p.name, { wide: 1, req: 1 })}${field("موبایل", "phone", faDigits(p.phone || ""), { tel: 1 })}${field("کد ملی", "nid", faDigits(p.nid || ""), { tel: 1 })}
    ${select("نوع", "kind", { customer: "مشتری", supplier: "تأمین‌کننده", both: "هر دو" }, p.kind || "customer")}${field("نشانی", "address", p.address, { wide: 1 })}${field("یادداشت", "note", p.note, { wide: 1 })}</div></section>
    <section class="card"><h2>تصویر کارت ملی</h2><div id="idb">${idBox()}</div>
      <div class="quick"><label class="btn"><input type="file" accept="image/*" capture="environment" id="idf" hidden>عکس با دوربین</label><label class="btn ghost"><input type="file" accept="image/*" id="idg" hidden>از گالری</label>${S.idPhoto ? `<button type="button" class="btn ghost" data-act="rmid">حذف عکس</button>` : ""}</div></section>
    ${isOwner() ? `<section class="card"><h2>مانده از قبل</h2><p class="note">اگر از قبل با این شخص حساب دارید. بدهکار یعنی او به مغازه بدهکار است.</p><div class="grid">
      ${field("مانده ریالی", "openR", old && old.openR ? fa(Math.abs(old.openR)) : "", { num: 1 }).replace('class="num"', 'class="num money"')}${select("", "openRt", { dr: "بدهکار", cr: "بستانکار" }, old && old.openR < 0 ? "cr" : "dr")}
      ${field("مانده گرمی (۷۵۰)", "openG", old && old.openG ? faDigits(Math.abs(old.openG)) : "", { num: 1 })}${select("", "openGt", { dr: "بدهکار", cr: "بستانکار" }, old && old.openG < 0 ? "cr" : "dr")}</div></section>` : ""}
    <div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old && isOwner() ? `<button type="button" class="btn danger" data-act="delparty" data-id="${old.id}">حذف</button>` : ""}</div></form>`, { back: 1, noNav: 1 });
  const f = $("#pfm");
  for (const inp of [$("#idf"), $("#idg")]) inp.onchange = async () => { const fl = inp.files[0]; if (!fl) return; $("#idb").innerHTML = `<p class="note">در حال آماده‌سازی عکس…</p>`;
    try { S.idPhoto = await DB.addPhoto(fl); $("#idb").innerHTML = idBox(); hydratePhotos($("#idb")); } catch { $("#idb").innerHTML = idBox(); toast("عکس باز نشد", 1); } };
  f.onsubmit = e => { e.preventDefault(); const name = f.name.value.trim(), nid = digits(f.nid.value), phone = digits(f.phone.value);
    if (!name) return toast("نام را بنویسید", 1);
    if (nid && !nidOk(nid)) return toast("کد ملی درست نیست", 1);
    if (phone && !/^0?9\d{9}$|^0\d{10}$/.test(phone)) return toast("شماره تلفن درست نیست", 1);
    const dup = nid && DB.all("parties").find(x => x.nid === nid && x.id !== (old && old.id)); if (dup) return toast(`این کد ملی برای «${dup.name}» ثبت شده`, 1);
    const sg = (v, t) => (t === "cr" ? -1 : 1) * num(v);
    const rec = DB.save("parties", { ...(old || {}), name, phone, nid, kind: f.kind.value, address: f.address.value.trim(), note: f.note.value.trim(), idPhoto: S.idPhoto || "",
      ...(f.openR ? { openR: r0(sg(f.openR.value, f.openRt.value)), openG: g3(sg(f.openG.value, f.openGt.value)) } : {}) });
    S.pfFor = null; toast("ذخیره شد");
    if (S.inv && S.pickReturn) { S.inv.partyId = rec.id; const h = S.pickReturn; S.pickReturn = null; go(h); } else go("#/party/" + rec.id); };
  hydratePhotos(f);
}
const idBox = () => S.idPhoto ? `<figure class="ph idcard"><img data-photo="${esc(S.idPhoto)}" alt="تصویر کارت ملی"></figure>` : `<p class="note">هنوز عکسی گرفته نشده.</p>`;

// ---------- payments (پرداخت و دریافت) ----------
function paymentsView() {
  const L = DB.all("payments").sort((a, b) => b.day - a.day || b.u - a.u);
  shell("پرداخت و دریافت", `<a class="btn pri wide" href="#/pay/new">+ پرداخت یا دریافت</a>${L.length ? `<div class="list">${L.map(p => `<a class="row" href="#/pay/${p.id}"><span class="t">${esc(partyName(p.partyId))}<em class="tag ${p.dir}">${p.dir === "in" ? "دریافت" : "پرداخت"}</em></span>
    <span class="s">${dstr(p.day)} · ${PAY[p.method || "cash"]}${p.rcpt && p.rcpt.no ? " · رسید " + faDigits(p.rcpt.no) : ""}${p.rcpt && p.rcpt.card ? " · کارت ****" + faDigits(p.rcpt.card.slice(-4)) : ""}</span><span class="v">${p.unit === "g" ? gr(p.amount) + " گرم" : money(p.amount)}</span></a>`).join("")}</div>` : `<p class="empty">هنوز سندی ثبت نشده.</p>`}`);
}
function payForm(id, params) {
  const old = id !== "new" ? DB.get("payments", id) : null, p = old || { dir: "in", unit: "r", method: "card", partyId: params.get("party") || "", day: day() };
  if (S.payFor !== id) { S.payFor = id; S.pay = structuredClone(p); }
  const P = S.pay, r = P.rcpt || {};
  shell(old ? "ویرایش پرداخت / دریافت" : "پرداخت / دریافت", `<form id="pyf" class="stack" autocomplete="off"><section class="card"><h2>طرف‌حساب</h2>${partyPicker(P.partyId)}</section>
    <section class="card"><div class="grid">${select("نوع", "dir", { in: "دریافت از او", out: "پرداخت به او" }, P.dir)}${select("واحد", "unit", { r: "ریال", g: "گرم طلا (۷۵۰)" }, P.unit)}
      ${field(P.unit === "g" ? "مقدار (گرم)" : "مبلغ (ریال)", "amount", P.amount ? (P.unit === "g" ? faDigits(P.amount) : fa(P.amount)) : "", { num: 1 }).replace('class="num"', P.unit === "g" ? 'class="num"' : 'class="num money"')}
      ${P.unit === "g" ? "" : select("روش", "method", PAY, P.method || "cash")}${field("تاریخ", "date", dstr(P.day), { tel: 1 })}${field("توضیحات", "note", P.note, { wide: 1 })}</div></section>
    ${P.unit !== "g" && RECEIPT.has(P.method) ? `<section class="card"><h2>رسید پرداخت</h2><div class="grid">${field("شماره رسید / پیگیری", "rno", faDigits(r.no || ""), { tel: 1 })}${field("شماره کارت", "rcard", faDigits(r.card || ""), { tel: 1, ph: "۱۶ رقم" })}
      ${field("نام صاحب کارت", "rname", r.name)}${field("کد ملی صاحب کارت", "rnid", faDigits(r.nid || ""), { tel: 1 })}</div></section>` : ""}
    <div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old ? `<button type="button" class="btn danger" data-act="delpayment" data-id="${old.id}">حذف</button>` : ""}</div></form>`, { back: 1, noNav: 1 });
  bindPartyPicker(pid => { S.pay.partyId = pid; });
  const f = $("#pyf"), read = () => { P.dir = f.dir.value; P.unit = f.unit.value; P.amount = num(f.amount.value); if (f.method) P.method = f.method.value; const d = J.parse(f.date.value); if (d) P.day = d; P.note = f.note.value.trim();
    if (f.rno) P.rcpt = { no: digits(f.rno.value), card: digits(f.rcard.value), name: f.rname.value.trim(), nid: digits(f.rnid.value) }; };
  f.onchange = e => { read(); if (["unit", "method"].includes(e.target.name)) payForm(id, params); };
  f.onsubmit = e => { e.preventDefault(); read();
    if (!P.partyId) return toast("طرف‌حساب را انتخاب کنید", 1); if (!(P.amount > 0)) return toast("مبلغ را بنویسید", 1);
    if (P.unit === "g" || !RECEIPT.has(P.method)) delete P.rcpt;
    if (P.rcpt) { if (P.rcpt.card && !cardOk(P.rcpt.card)) return toast("شماره کارت درست نیست (۱۶ رقم)", 1); if (P.rcpt.nid && !nidOk(P.rcpt.nid)) return toast("کد ملی صاحب کارت درست نیست", 1); }
    DB.save("payments", { ...P, amount: P.unit === "g" ? g3(P.amount) : r0(P.amount), by: me().id }); S.payFor = null; toast("ذخیره شد"); go("#/party/" + P.partyId); };
}

// ---------- stock ----------
function productsView() {
  const L = DB.all("products"), inS = L.filter(p => p.status !== "sold"), q = (S.prq || "").trim(), show = (S.prs || "in") === "in" ? inS : L.filter(p => p.status === "sold");
  const buys = DB.all("invoices").filter(i => i.type === "buy").reduce((a, i) => a + i.lines.reduce((b, l) => b + (l.w750 || 0), 0), 0);
  const F = show.filter(p => !q || (p.code + " " + p.name).includes(latin(q)) || p.name.includes(q)).sort((a, b) => String(a.code).localeCompare(String(b.code), "fa", { numeric: true }));
  shell("موجودی کالا", `<section class="card"><div class="kpis"><div><small>کالای موجود</small><b>${fa(inS.length)} عدد</b><span>${gr(inS.reduce((a, p) => a + (+p.weight || 0), 0))} گرم</span></div>
    <div><small>طلای خریده‌شده از مشتری</small><b>${gr(buys)} گرم</b><span>عیار ۷۵۰</span></div></div></section>
    <div class="filters"><input id="prq" type="search" placeholder="کد یا نام" value="${esc(q)}"><div class="seg"><button data-act="prs" data-k="in" class="${(S.prs || "in") === "in" ? "on" : ""}">موجود</button><button data-act="prs" data-k="sold" class="${S.prs === "sold" ? "on" : ""}">فروخته‌شده</button></div></div>
    ${isOwner() ? `<a class="btn wide" href="#/product/new">+ کالای جدید</a>` : ""}
    ${F.length ? `<div class="grid-cards">${F.map(p => `<a class="pcard" href="#/product/${p.id}">${p.photo ? `<figure class="ph"><img data-photo="${esc(p.photo)}" alt=""></figure>` : `<figure class="ph none"></figure>`}<b>${esc(p.name)}</b><span>${esc(faDigits(p.code || ""))} · ${gr(p.weight)} گرم · ${fa(p.karat || 18)}</span></a>`).join("")}</div>` : `<p class="empty">کالایی نیست.</p>`}`);
  const e = $("#prq"); e.oninput = () => { S.prq = e.value; const c = e.selectionStart; productsView(); const n = $("#prq"); n.focus(); n.setSelectionRange(c, c); };
}
function productForm(id) {
  const old = id !== "new" ? DB.get("products", id) : null, p = old || { karat: 18, wage: shop().wage || "" };
  if (S.prFor !== id) { S.prFor = id; S.prPhoto = p.photo || ""; }
  const ro = !isOwner();
  shell(old ? p.name : "کالای جدید", `<form id="prf" class="stack" autocomplete="off"><section class="card"><div class="grid">
    ${field("کد", "code", faDigits(p.code || ""), {})}${field("نام", "name", p.name, { req: 1 })}${field("وزن (گرم)", "weight", p.weight ? faDigits(p.weight) : "", { num: 1 })}${field("عیار", "karat", faDigits(p.karat || 18), { num: 1 })}
    ${field("اجرت فروش ٪", "wage", p.wage !== "" && p.wage != null ? faDigits(p.wage) : "", { num: 1 })}${field("اجرت خرید ٪", "costWage", p.costWage ? faDigits(p.costWage) : "", { num: 1 })}
    ${field("تأمین‌کننده / سازنده", "maker", p.maker, { wide: 1 })}</div>${old && old.status === "sold" ? `<p class="note">فروخته شد${old.soldIn ? ` در <a href="#/inv/${old.soldIn}">فاکتور ${faDigits((DB.get("invoices", old.soldIn) || {}).no || "")}</a>` : ""}.</p>` : ""}</section>
    <section class="card"><h2>عکس</h2><div id="prb">${S.prPhoto ? `<figure class="ph"><img data-photo="${esc(S.prPhoto)}" alt=""></figure>` : `<p class="note">عکسی ندارد.</p>`}</div>${ro ? "" : `<label class="btn"><input type="file" accept="image/*" id="prp" hidden>انتخاب عکس</label>`}</section>
    ${ro ? "" : `<div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old ? `<button type="button" class="btn danger" data-act="delprod" data-id="${old.id}">حذف</button>` : ""}</div>`}</form>`, { back: 1, noNav: !ro });
  if (ro) { $$("#prf input").forEach(i => i.disabled = true); hydratePhotos(); return; }
  const f = $("#prf");
  $("#prp").onchange = async e => { const fl = e.target.files[0]; if (!fl) return; S.prPhoto = await DB.addPhoto(fl); $("#prb").innerHTML = `<figure class="ph"><img data-photo="${esc(S.prPhoto)}" alt=""></figure>`; hydratePhotos($("#prb")); };
  f.onsubmit = e => { e.preventDefault(); const w = num(f.weight.value); if (!f.name.value.trim()) return toast("نام را بنویسید", 1); if (!(w > 0)) return toast("وزن را بنویسید", 1);
    const code = latin(f.code.value.trim()); if (code && DB.all("products").some(x => x.code === code && x.id !== (old && old.id))) return toast("این کد قبلاً ثبت شده", 1);
    DB.save("products", { ...(old || { status: "in" }), code, name: f.name.value.trim(), weight: g3(w), karat: num(f.karat.value) || 18, wage: f.wage.value === "" ? "" : num(f.wage.value), costWage: f.costWage.value === "" ? "" : num(f.costWage.value), maker: f.maker.value.trim(), photo: S.prPhoto || "" });
    S.prFor = null; toast("ذخیره شد"); go("#/products"); };
}

// ---------- expenses ----------
function expensesView() {
  const P = period("m", S.xo || 0), L = DB.all("expenses").filter(x => x.day >= P.s && x.day <= P.e).sort((a, b) => b.day - a.day || b.u - a.u);
  const by = {}; L.forEach(x => by[x.cat] = (by[x.cat] || 0) + r0(x.amount));
  shell("هزینه‌های مغازه", `<div class="pnav"><button class="btn sm" data-act="xo" data-n="-1">ماه قبل</button><b>${P.label}</b><button class="btn sm" data-act="xo" data-n="1"${(S.xo || 0) >= 0 ? " disabled" : ""}>ماه بعد</button></div>
    <a class="btn pri wide" href="#/expense/new">+ هزینه</a>
    <section class="card"><div class="kv big"><span>جمع هزینه‌ها</span><b>${money(L.reduce((a, x) => a + r0(x.amount), 0))}</b></div>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="kv"><span>${XCAT[k] || k}</span><b>${money(v)}</b></div>`).join("")}</section>
    ${L.length ? `<div class="list">${L.map(x => `<a class="row" href="#/expense/${x.id}"><span class="t">${XCAT[x.cat] || x.cat}</span><span class="s">${dstr(x.day)}${x.note ? " · " + esc(x.note) : ""}</span><span class="v">${money(x.amount)}</span></a>`).join("")}</div>` : `<p class="empty">در این ماه هزینه‌ای ثبت نشده.</p>`}`);
}
function expenseForm(id) {
  const old = id !== "new" ? DB.get("expenses", id) : null, x = old || { cat: "other", day: day() };
  shell(old ? "ویرایش هزینه" : "هزینه‌ی جدید", `<form id="xf" class="stack"><section class="card"><div class="grid">${select("دسته", "cat", XCAT, x.cat)}
    ${field("مبلغ (ریال)", "amount", x.amount ? fa(x.amount) : "", { num: 1 }).replace('class="num"', 'class="num money"')}${field("تاریخ", "date", dstr(x.day), { tel: 1 })}${field("توضیحات", "note", x.note, { wide: 1 })}</div></section>
    <div class="actions"><button class="btn pri">ذخیره</button><button type="button" class="btn ghost" data-act="back">انصراف</button>${old ? `<button type="button" class="btn danger" data-act="delexp" data-id="${old.id}">حذف</button>` : ""}</div></form>`, { back: 1, noNav: 1 });
  $("#xf").onsubmit = e => { e.preventDefault(); const f = e.target, a = num(f.amount.value), d = J.parse(f.date.value);
    if (!(a > 0)) return toast("مبلغ را بنویسید", 1); if (!d) return toast("تاریخ را درست بنویسید، مثل ۱۴۰۵/۰۹/۰۸", 1);
    DB.save("expenses", { ...(old || {}), cat: f.cat.value, amount: r0(a), day: d, note: f.note.value.trim(), by: me().id }); toast("ذخیره شد"); go("#/expenses"); };
}

// ---------- report ----------
function reportView() {
  const k = S.rk || "d", off = S.ro || 0, P = period(k, off), R = report(st(), P.s, P.e);
  const sel = Object.entries(R.sellers).sort((a, b) => b[1].total - a[1].total);
  shell("سود و گزارش", `<div class="seg wide">${[["d", "روزانه"], ["w", "هفتگی"], ["m", "ماهانه"]].map(([x, t]) => `<button data-act="rk" data-k="${x}" class="${k === x ? "on" : ""}">${t}</button>`).join("")}</div>
    <div class="pnav"><button class="btn sm" data-act="ro" data-n="-1">قبلی</button><b>${P.label}</b><button class="btn sm" data-act="ro" data-n="1"${off >= 0 ? " disabled" : ""}>بعدی</button></div>
    <section class="card hero"><small>سود خالص (سود فروش منهای هزینه‌ها)</small><b class="${R.netR < 0 ? "cr" : ""}">${moneyC(R.netR)}</b><span>${cnt(R.netG, "g")} گرم طلای ۱۸ عیار</span></section>
    <section class="card"><h2>فروش</h2><div class="kv"><span>تعداد فاکتور</span><b>${fa(R.sales)}</b></div><div class="kv"><span>جمع فروش</span><b>${money(R.saleR)}</b></div>
      <div class="kv"><span>سود فروش</span><b>${money(R.profitR)}</b></div><div class="kv"><span>سود فروش به گرم</span><b>${gr(R.profitG)} گرم</b></div>
      ${R.noCost ? `<p class="note">${fa(R.noCost)} قلم «اجرت خرید» نداشت؛ کل اجرتش سود حساب شد.</p>` : ""}</section>
    ${sel.length ? `<section class="card"><h2>به تفکیک فروشنده</h2>${sel.map(([n, s]) => `<div class="kv"><span>${esc(n)} (${fa(s.n)} فاکتور)</span><b>${money(s.total)}<small class="sub">سود ${fa(s.profit)}</small></b></div>`).join("")}</section>` : ""}
    <section class="card"><h2>خرید از مشتری</h2><div class="kv"><span>تعداد</span><b>${fa(R.buys)}</b></div><div class="kv"><span>طلا</span><b>${gr(R.buyG)} گرم (۷۵۰)</b></div><div class="kv"><span>مبلغ</span><b>${money(R.buyR)}</b></div></section>
    <section class="card"><h2>هزینه‌ها و جابه‌جایی پول</h2><div class="kv"><span>هزینه‌های مغازه</span><b>${money(R.expR)}</b></div><div class="kv"><span>هزینه به گرم</span><b>${gr(R.expG)} گرم</b></div>
      <div class="kv"><span>دریافت از طرف‌حساب‌ها</span><b>${money(R.inR)}</b></div><div class="kv"><span>پرداخت به طرف‌حساب‌ها</span><b>${money(R.outR)}</b></div></section>
    <p class="note">گرم‌ها با قیمت همان روزِ هر فاکتور یا هزینه حساب می‌شوند.</p>`);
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

// ---------- more, settings, users ----------
function moreView() {
  const items = [["#/products", "موجودی کالا"], ["#/prices", "تعیین قیمت", 1], ["#/payments", "پرداخت و دریافت", 1], ["#/expenses", "هزینه‌های مغازه", 1], ["#/settings", "سربرگ و تنظیمات", 1], ["#/users", "پنل مدیر: کاربران و دستگاه‌ها", 1], ["#/sync", "همگام‌سازی و پشتیبان"]];
  shell("بیشتر", `<div class="list">${items.filter(x => !x[2] || isOwner()).map(([h, t]) => `<a class="row" href="${h}"><span class="t">${t}</span></a>`).join("")}
    <button class="row" data-act="logout"><span class="t">خروج (${esc(me().name)})</span></button><button class="row" data-act="theme"><span class="t">حالت روشن / تیره</span></button></div>`);
}
function settingsView() {
  const s = shop(); if (S.lgFor !== 1) { S.lgFor = 1; S.logo = s.logo || ""; }
  shell("سربرگ و تنظیمات", `<form id="stf" class="stack"><section class="card"><h2>سربرگ فاکتور</h2><div class="grid">${field("نام مغازه", "name", s.name || "گالری ولور", { wide: 1 })}
    ${field("تلفن", "phone", faDigits(s.phone || ""), { tel: 1 })}${field("اینستاگرام", "instagram", s.instagram)}${field("نشانی", "address", s.address, { wide: 1 })}
    <label class="f wide"><span>شرایط پایین فاکتور (هر خط یک بند)</span><textarea name="terms" rows="3">${esc(s.terms || "")}</textarea></label></div></section>
    <section class="card"><h2>لوگو</h2><div id="lgb">${S.logo ? `<figure class="ph logo"><img data-photo="${esc(S.logo)}" alt=""></figure>` : `<p class="note">لوگو ندارد؛ نشان V چاپ می‌شود.</p>`}</div><label class="btn"><input type="file" accept="image/*" id="lgf" hidden>انتخاب لوگو</label></section>
    <div class="actions"><button class="btn pri">ذخیره</button></div></form>`, { back: 1 });
  $("#lgf").onchange = async e => { const fl = e.target.files[0]; if (!fl) return; S.logo = await DB.addPhoto(fl); $("#lgb").innerHTML = `<figure class="ph logo"><img data-photo="${esc(S.logo)}" alt=""></figure>`; hydratePhotos($("#lgb")); };
  $("#stf").onsubmit = e => { e.preventDefault(); const f = e.target; DB.save("settings", { ...shop(), id: "shop", name: f.name.value.trim() || "گالری ولور", phone: digits(f.phone.value), instagram: f.instagram.value.trim(), address: f.address.value.trim(), terms: f.terms.value.trim(), logo: S.logo || "" }); toast("ذخیره شد"); };
}
/* «پنل مدیر» (owner, 2026-11-29: the shop's own people take it over and must be able to run it): add a manager or a seller,
   remove a user (only here, only a manager), and add a device: a link and a QR code that carry this device's GitHub key,
   so a new phone joins by scanning it, with nothing typed. */
function usersView() {
  const L = DB.all("users").sort((a, b) => (a.role === "owner" ? 0 : 1) - (b.role === "owner" ? 0 : 1) || a.name.localeCompare(b.name, "fa")), add = S.uAdd || "";
  shell("پنل مدیر", `<section class="card"><h2>کاربران</h2><p class="note">مدیر همه‌ی بخش‌ها را می‌بیند. فروشنده فقط فاکتور فروش و خرید از مشتری می‌زند و طرف‌حساب ثبت می‌کند؛ اسمش خودکار روی فاکتورش می‌نشیند.</p>
    <div class="list">${L.map(u => `<div class="row"><span class="t">${esc(u.name)}<em class="tag">${u.role === "owner" ? "مدیر" : "فروشنده"}</em>${u.off ? `<em class="tag off">غیرفعال</em>` : ""}${u.id === me().id ? `<em class="tag">شما</em>` : ""}</span>
      <span class="btns"><button class="btn sm" data-act="upin" data-id="${u.id}">رمز تازه</button>${u.id !== me().id ? `<button class="btn sm ghost" data-act="uoff" data-id="${u.id}">${u.off ? "فعال کن" : "غیرفعال"}</button><button class="btn sm danger" data-act="udel" data-id="${u.id}">حذف</button>` : ""}</span></div>`).join("")}</div></section>
    <div class="quick"><button class="btn${add === "owner" ? " pri" : ""}" data-act="uadd" data-r="owner">+ افزودن مدیر</button><button class="btn${add === "seller" ? " pri" : ""}" data-act="uadd" data-r="seller">+ افزودن فروشنده</button></div>
    ${add ? `<form id="uf" class="card"><h2>${add === "owner" ? "مدیر جدید" : "فروشنده‌ی جدید"}</h2><div class="grid">${field("نام", "n", "", { req: 1 })}${field("رمز (۴ تا ۸ رقم)", "p", "", { tel: 1, type: "password" })}</div><button class="btn pri wide">افزودن</button></form>` : ""}
    <section class="card"><h2>دستگاه‌ها</h2>${DB.info().connected ? `<p class="note">برای وصل کردن گوشی یا کامپیوتر تازه، «افزودن دستگاه» را بزنید و کد را با دوربین آن دستگاه اسکن کنید (یا لینک را برایش بفرستید). بعد با اسم و رمز خودش وارد می‌شود.</p>
      <button class="btn pri wide" data-act="adddev">+ افزودن دستگاه</button><div id="dev"></div>` : `<p class="note">این دستگاه به گیت‌هاب وصل نیست؛ اول از «همگام‌سازی و پشتیبان» وصلش کنید.</p>`}</section>`, { back: 1 });
  if (S.devOpen && $("#dev")) showDevice(); // stays open when another device's change repaints the page
  const f = $("#uf"); if (!f) return; f.n.focus();
  f.onsubmit = async e => { e.preventDefault(); const n = f.n.value.trim(), p = digits(f.p.value);
    if (!n || !/^\d{4,8}$/.test(p)) return toast("نام و رمز ۴ تا ۸ رقمی بنویسید", 1);
    if (DB.all("users").some(u => u.name === n)) return toast("این نام هست", 1);
    DB.save("users", await setPin({ name: n, role: add }, p)); S.uAdd = ""; toast(add === "owner" ? "مدیر اضافه شد" : "فروشنده اضافه شد"); usersView(); };
}
let qrLib = null;
const loadQr = () => qrLib || (qrLib = new Promise((ok, bad) => { if (window.qrcode) return ok(window.qrcode); const s = document.createElement("script"); s.src = "js/vendor/qrcode.min.js"; s.onload = () => ok(window.qrcode); s.onerror = bad; document.head.append(s); }));
async function showDevice() {
  const L = DB.joinLink(), box = $("#dev"); let svg = "";
  try { const q = (await loadQr())(0, "M"); q.addData(L); q.make(); svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch {}
  box.innerHTML = `${svg ? `<div class="qr">${svg}</div>` : ""}<div class="quick"><button class="btn" data-act="devcopy">کپی لینک</button>${navigator.share ? `<button class="btn" data-act="devshare">فرستادن لینک</button>` : ""}</div>
    <p class="note">این کد و لینک کلید دسترسی به حساب‌هاست؛ فقط به دستگاه‌های خود مغازه بدهید و جایی منتشر نکنید.</p>`;
}
function syncView() {
  const i = DB.info();
  shell("همگام‌سازی و پشتیبان", `<section class="card"><h2>همگام‌سازی دستگاه‌ها</h2>
    <div class="kv"><span>وضعیت</span><b>${{ ok: "همگام است", sync: "در حال همگام‌سازی…", offline: "اینترنت نیست؛ تغییرها بعداً فرستاده می‌شوند", error: "خطا در همگام‌سازی", auth: "کلید گیت‌هاب معتبر نیست", local: "فقط روی همین دستگاه" }[i.status]}</b></div>
    ${i.lastSync ? `<div class="kv"><span>آخرین همگام‌سازی</span><b>${new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(i.lastSync))}</b></div>` : ""}${i.waiting ? `<div class="kv"><span>در صف ارسال</span><b>${fa(i.waiting)}</b></div>` : ""}
    ${i.connected ? `<div class="quick"><button class="btn pri" data-act="syncnow">همگام‌سازی الان</button>${isOwner() ? `<a class="btn" href="#/users">افزودن دستگاه</a>` : ""}</div><p class="note" id="jl"></p>`
      : `<a class="btn pri wide" href="#/connect">اتصال به گیت‌هاب</a>`}</section>
    ${isOwner() ? `<section class="card"><h2>پشتیبان</h2><p class="note">یک فایل از همه‌ی اطلاعات و عکس‌ها؛ برای نگه‌داری جدا از گیت‌هاب.</p><div class="quick"><button class="btn" data-act="export">دانلود پشتیبان</button><label class="btn ghost"><input type="file" accept=".json,application/json" id="imp" hidden>بازگردانی از فایل</label></div></section>` : ""}`, { back: 1 });
  const imp = $("#imp"); if (imp) imp.onchange = async () => { try { await DB.importAll(imp.files[0]); toast("بازگردانی شد"); } catch { toast("این فایل پشتیبان ولور نیست", 1); } };
}

// ---------- new-document sheet ----------
function newDocSheet() {
  const d = document.createElement("dialog"); d.className = "sheet-dlg";
  d.innerHTML = `<form method="dialog"><h2>سند جدید</h2><div class="list">
    <a class="row" href="#/inv/new?type=sale"><span class="t">فاکتور فروش</span></a><a class="row" href="#/inv/new?type=buy"><span class="t">خرید از مشتری</span></a>
    ${isOwner() ? `<a class="row" href="#/pay/new"><span class="t">پرداخت / دریافت</span></a><a class="row" href="#/expense/new"><span class="t">هزینه‌ی مغازه</span></a>` : ""}
    <a class="row" href="#/party/new/edit"><span class="t">طرف‌حساب جدید</span></a></div><button class="btn ghost wide">بستن</button></form>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove(); d.onclick = e => { if (e.target === d || e.target.closest("a")) d.close(); };
}

// ---------- actions ----------
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act, id = b.dataset.id;
  const conf = m => confirm(m);
  switch (a) {
    case "back": S.inv = null; back(); break;
    case "newdoc": newDocSheet(); break;
    case "syncinfo": go("#/sync"); break;
    case "localonly": lsSet("vellor.local", "1"); render(); break;
    case "itype": S.it = b.dataset.k; invoicesView(); break;
    case "pfilt": S.pf = b.dataset.k; partiesView(); break;
    case "prs": S.prs = b.dataset.k; productsView(); break;
    case "rk": S.rk = b.dataset.k; S.ro = 0; reportView(); break;
    case "ro": S.ro = Math.min(0, (S.ro || 0) + +b.dataset.n); reportView(); break;
    case "xo": S.xo = Math.min(0, (S.xo || 0) + +b.dataset.n); expensesView(); break;
    case "pick": onPick && onPick(id); $("#pp").outerHTML = partyPicker(id); break;
    case "pclear": onPick && onPick(""); $("#pp").outerHTML = partyPicker(""); bindPartyPicker(onPick); break;
    case "pnew": S.pickReturn = location.hash; go("#/party/new/edit?name=" + encodeURIComponent(($("#pq") || {}).value || "")); break;
    case "addline": readInv($("#inv")); S.inv.lines.push(S.inv.type === "buy" ? { desc: "", weight: "", karat: 18, price: "" } : { desc: "", weight: "", karat: 18, wage: shop().wage || "", profit: shop().profit || "" }); $("#lines").innerHTML = S.inv.lines.map((l, i) => lineCard(S.inv, l, i)).join(""); paintTotals(); break;
    case "delline": readInv($("#inv")); S.inv.lines.splice(+b.dataset.i, 1); $("#lines").innerHTML = S.inv.lines.map((l, i) => lineCard(S.inv, l, i)).join(""); paintTotals(); break;
    case "addpay": { readInv($("#inv")); const T = invoiceTotals(calcInv(S.inv)); S.inv.pays.push({ method: "cash", amount: Math.max(0, T.remain) }); $("#pays").innerHTML = S.inv.pays.map(payRow).join(""); paintTotals(); break; }
    case "delpay": readInv($("#inv")); S.inv.pays.splice(+b.dataset.i, 1); $("#pays").innerHTML = S.inv.pays.map(payRow).join(""); paintTotals(); break;
    case "delinv": if (conf("این فاکتور حذف شود؟")) { const i = DB.get("invoices", id); for (const l of i.lines) if (l.productId) { const p = DB.get("products", l.productId); if (p) DB.save("products", { ...p, status: "in", soldIn: "" }); } DB.remove("invoices", id); S.inv = null; toast("حذف شد"); go("#/invoices"); } break;
    case "delparty": { const used = DB.all("invoices").some(i => i.partyId === id) || DB.all("payments").some(p => p.partyId === id); if (used) return toast("این طرف‌حساب سند دارد؛ اول سندهایش را حذف کنید", 1); if (conf("حذف شود؟")) { DB.remove("parties", id); go("#/parties"); } break; }
    case "delpayment": if (conf("این سند حذف شود؟")) { DB.remove("payments", id); go("#/payments"); } break;
    case "delprod": if (conf("این کالا حذف شود؟")) { DB.remove("products", id); go("#/products"); } break;
    case "delexp": if (conf("این هزینه حذف شود؟")) { DB.remove("expenses", id); go("#/expenses"); } break;
    case "rmid": S.idPhoto = ""; $("#idb").innerHTML = idBox(); b.remove(); break;
    case "print": window.print(); break;
    case "logout": lsSet("vellor.user", null); render(); break;
    case "theme": { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = t; lsSet("vellor.theme", t); break; }
    case "syncnow": await DB.sync(); syncView(); break;
    case "joinlink": { const L = DB.joinLink(); let ok = false; try { await navigator.clipboard.writeText(L); ok = true; } catch {} if (!ok && navigator.share) { try { await navigator.share({ url: L }); ok = true; } catch {} }
      $("#jl").textContent = ok ? "لینک کپی شد. فقط برای دستگاه‌های خود مغازه بفرستید؛ هر کس این لینک را داشته باشد به حساب‌ها دسترسی دارد." : L; break; }
    case "export": { const bl = await DB.exportAll(), u = URL.createObjectURL(bl), x = document.createElement("a"); x.href = u; x.download = `vellor-${J.str(day()).replace(/\//g, "-")}.json`; x.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); break; }
    case "upin": { const p = digits(prompt("رمز تازه (۴ تا ۸ رقم)") || ""); if (!/^\d{4,8}$/.test(p)) return toast("رمز ۴ تا ۸ رقم است", 1); DB.save("users", await setPin(DB.get("users", id), p)); toast("رمز عوض شد"); break; }
    case "uoff": { const u = DB.get("users", id); if (!u.off && u.role === "owner" && DB.all("users").filter(x => x.role === "owner" && !x.off).length < 2) return toast("دست‌کم یک مدیر فعال باید بماند", 1); DB.save("users", { ...u, off: !u.off }); usersView(); break; }
    case "udel": { const u = DB.get("users", id); if (!u || u.id === me().id || !isOwner()) return;
      if (u.role === "owner" && DB.all("users").filter(x => x.role === "owner" && !x.off && x.id !== id).length < 1) return toast("دست‌کم یک مدیر فعال باید بماند", 1);
      if (conf(`«${u.name}» حذف شود؟ دیگر نمی‌تواند وارد شود؛ فاکتورهایی که زده با اسمش می‌مانند.`)) { DB.remove("users", id); toast("حذف شد"); usersView(); } break; }
    case "uadd": S.uAdd = S.uAdd === b.dataset.r ? "" : b.dataset.r; usersView(); break;
    case "adddev": S.devOpen = true; showDevice(); break;
    case "devcopy": { let ok = false; try { await navigator.clipboard.writeText(DB.joinLink()); ok = true; } catch {} toast(ok ? "لینک کپی شد" : "کپی نشد؛ لینک را از «فرستادن لینک» بفرستید", !ok); break; }
    case "devshare": try { await navigator.share({ title: "اتصال به حسابداری ولور", url: DB.joinLink() }); } catch {} break;
  }
});

// ---------- router ----------
export function render() {
  const h = location.hash || "#/";
  if (h.startsWith("#join=")) { const k = decodeURIComponent(h.slice(6)); history.replaceState(null, "", location.pathname); main().innerHTML = `<div class="gate"><p class="note">در حال اتصال…</p></div>`;
    DB.connect(k).then(() => render(), () => connectView("این لینک اتصال معتبر نیست یا اینترنت وصل نیست.")); return; }
  if (h === "#/connect") return connectView();
  if (!DB.info().connected && !lsGet("vellor.local") && !DB.count()) return connectView();
  if (!DB.all("users").length) return DB.info().status === "sync" ? (main().innerHTML = `<div class="gate"><p class="note">در حال دریافت اطلاعات…</p></div>`) : ownerSetup();
  if (!me()) return loginView();
  const [path, qs] = h.slice(1).split("?"), P = new URLSearchParams(qs || ""), seg = path.split("/").filter(Boolean);
  const owner = isOwner(), R = (fn, own) => own && !owner ? homeView() : fn();
  document.body.classList.toggle("printing", seg[0] === "print");
  switch (seg[0]) {
    case undefined: return homeView();
    case "invoices": return invoicesView();
    case "inv": return seg[1] === "new" ? invFormView("new", P) : seg[2] === "edit" ? R(() => invFormView(seg[1], P), 1) : invView(seg[1]);
    case "parties": return partiesView();
    case "party": return seg[1] === "new" || seg[2] === "edit" ? partyForm(seg[1], P) : partyView(seg[1]);
    case "print": return seg[1] === "inv" ? printInv(seg[2]) : printParty(seg[2]);
    case "payments": return R(paymentsView, 1);
    case "pay": return R(() => payForm(seg[1], P), 1);
    case "products": return productsView();
    case "product": return productForm(seg[1]);
    case "expenses": return R(expensesView, 1);
    case "expense": return R(() => expenseForm(seg[1]), 1);
    case "report": return R(reportView, 1);
    case "prices": return R(pricesView, 1);
    case "settings": return R(settingsView, 1);
    case "users": return R(usersView, 1);
    case "sync": return syncView();
    case "more": return moreView();
    default: return homeView();
  }
}
addEventListener("hashchange", () => { animate = true; if (!/^#\/inv\/(new|[^/]+\/edit)/.test(location.hash)) S.inv = null; if (!/^#\/(party\/[^/]+\/edit|party\/new)/.test(location.hash)) S.pfFor = null; if (!/^#\/pay\//.test(location.hash)) S.payFor = null; S.devOpen = false; render(); scrollTo(0, 0); });
let rt = 0;
DB.subscribe(w => { // another device's change, or the sync light: repaint unless someone is typing in a form
  if (w === "status") { const s = $(".sync"); if (s) { const i = DB.info(); s.className = "sync " + { ok: "ok", sync: "busy", offline: "warn", error: "bad", auth: "bad", local: "off" }[i.status]; } if (!$("form") || !me()) { clearTimeout(rt); rt = setTimeout(render, 100); } return; }
  if (!$("form") && !document.body.classList.contains("printing")) { clearTimeout(rt); rt = setTimeout(render, 150); }
});
(async () => {
  const t = lsGet("vellor.theme"); if (t) document.documentElement.dataset.theme = t;
  await DB.init(); render();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
window.__vellor = { DB, S, render }; // for the tests
