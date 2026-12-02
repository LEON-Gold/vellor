// «حساب من» for Velor's customers (owner, 2026-12-02). Most of them are walk-in buyers, so it is four big tabs and nothing
// to learn: ویترین (the shop's pieces, out-of-stock ones still orderable), کلکسیون (every piece they bought, to order again),
// فاکتورها, and حساب من (balance, details, contacts). Velor's own page, not Leon's: no analysis, no market, no dashboards.
// The page is static; its data is files the shop's data is turned into every few minutes (tools/portal.mjs): the vitrin is
// public, each customer's file is encrypted with their link. What a customer sends (missing details, an order) leaves
// through the phone's own share sheet, signed, and the shop app adds it with one tap.
import { fileOf, open, packMsg } from "../js/portal-crypto.js";
import { nidOk, digits, faDigits } from "../js/calc.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
const lsJson = (k, d) => { try { return JSON.parse(lsGet(k) || "null") ?? d; } catch { return d; } };
const BASE = new URL("../", location.href).href, P = BASE + "p/";
const fresh = u => u + (u.includes("?") ? "&" : "?") + "t=" + Date.now();
const S = { tab: "", inv: null, piece: null, coll: null, cat: "all", edit: false, send: null, v: null, me: null, bad: "" };

// the customer's link: hesab/#<party id>.<secret>; kept on this phone so the page opens again without it
function cred() {
  const h = decodeURIComponent(location.hash.slice(1)), m = /^([\w-]+)\.([\w-]{16,})$/.exec(h);
  if (m) lsSet("vellor.hesab", h);
  const c = m ? h : lsGet("vellor.hesab"), x = c && /^([\w-]+)\.([\w-]{16,})$/.exec(c);
  return x ? { pid: x[1], k: x[2] } : null;
}

const I = { // small line icons
  vit: '<path d="M4 9h16l-1.5 10.5a1 1 0 0 1-1 .5H6.5a1 1 0 0 1-1-.5z"/><path d="M8 9V7a4 4 0 0 1 8 0v2"/>',
  col: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 16 3-16"/>',
  inv: '<path d="M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21z"/><path d="M10 8h4M10 12h4"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>',
  back: '<path d="M9 6l6 6-6 6"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const OUT = `<em class="hs-tag">ناموجود · قابل سفارش</em>`;

function shell(body, title) {
  const tabs = [["vit", "ویترین"], ...(S.me ? [["col", "کلکسیون"], ["inv", "فاکتورها"]] : []), ["me", "حساب من"]];
  $("#hs").innerHTML = `<header class="hs-top">${title ? `<button class="hs-back" data-a="back" aria-label="بازگشت">${icon("back")}</button><h1>${title}</h1>`
      : `<img src="../logo.jpg" alt="" width="40" height="40"><div><b>${esc(S.v ? S.v.shop.name : "ولور")}</b><span>${S.me ? "سلام، " + esc(S.me.me.name) : "حساب من"}</span></div>`}</header>
    <div class="hs-body">${body}</div>
    ${title ? "" : `<nav class="hs-tabs">${tabs.map(([k, t]) => `<button data-a="tab" data-k="${k}" class="${S.tab === k ? "on" : ""}" aria-current="${S.tab === k ? "page" : "false"}">${icon(k === "col" ? "col" : k)}<span>${t}</span></button>`).join("")}</nav>`}`;
  scrollTo(0, 0);
}

// ---------- ویترین ----------
function vitrin() {
  const V = S.v; if (!V) return shell(`<p class="empty">ویترین باز نشد. اینترنت را ببینید و دوباره امتحان کنید.</p>`);
  const L = V.pieces.filter(p => S.cat === "all" || p.cat === S.cat);
  shell(`${V.cats.length > 1 ? `<div class="hs-chips">${[{ k: "all", name: "همه" }, ...V.cats].map(c => `<button data-a="cat" data-k="${c.k}" class="${S.cat === c.k ? "on" : ""}">${esc(c.name)}</button>`).join("")}</div>` : ""}
    ${L.length ? `<div class="hs-grid">${L.map(p => card(p, `data-a="piece" data-id="${p.id}"`, p.out ? OUT : `<span>${esc(wrange(p))}</span>`)).join("")}</div>`
      : `<p class="empty">به‌زودی کارهای تازه این‌جا می‌آید.</p>`}`);
}
const card = (p, attrs, sub) => `<button class="hs-piece${p.out ? " out" : ""}" ${attrs}>${p.photo ? `<img src="${P + p.photo}" alt="${esc(p.name)}" loading="lazy">` : `<i class="noph">${icon("col")}</i>`}<b>${esc(p.name)}</b>${sub}</button>`;
const wrange = p => { const w = p.models.map(m => m.weight); return w.length === 1 ? w[0] + " گرم" : w.length ? `${faDigits(w.length)} مدل` : p.catName; };
function piece() {
  const p = S.v.pieces.find(x => x.id === S.piece); if (!p) { S.piece = null; return render(); }
  shell(`<figure class="hs-photo"><img src="${P + p.photo}" alt="${esc(p.name)}"></figure>
    <section class="card"><div class="hs-pt"><b>${esc(p.name)}</b>${p.out ? OUT : ""}</div><div class="kv"><span>کد</span><b>${esc(p.code)}</b></div><div class="kv"><span>عیار</span><b>${esc(p.karat)}</b></div>
      ${p.models.map(m => `<div class="kv"><span>${m.size ? "سایز " + esc(m.size) : "وزن"}</span><b>${esc(m.weight)} گرم${m.out && !p.out ? " <small>(ناموجود · قابل سفارش)</small>" : ""}</b></div>`).join("")}</section>
    ${orderForm({ productId: p.id, name: p.name, code: p.code, models: p.models })}`, esc(p.name));
  bindOrder();
}

// ---------- ordering (from the vitrin, or again from کلکسیون) ----------
function orderForm(o) {
  if (!S.me) return `<section class="card hs-hello"><p>برای سفارش، لینک «حساب من» را از ولور بگیرید؛ بعد از همین‌جا سفارش می‌دهید.</p></section>${contacts()}`;
  const M = o.models || [];
  S.order = o;
  return `<form id="of" class="card hs-order" novalidate><h2>سفارش</h2>
    ${M.length > 1 ? `<label class="f"><span>سایز / مدل</span><select name="v">${M.map(m => `<option value="${esc(m.id)}"${m.id === o.variantId ? " selected" : ""}>${m.size ? "سایز " + esc(m.size) + " · " : ""}${esc(m.weight)} گرم${m.out ? " · ناموجود، قابل سفارش" : ""}</option>`).join("")}</select></label>` : ""}
    <div class="hs-qty"><span>تعداد</span><div><button type="button" data-a="qty" data-d="-1" aria-label="کمتر">−</button><b id="oq">۱</b><button type="button" data-a="qty" data-d="1" aria-label="بیشتر">+</button></div></div>
    <label class="f"><span>توضیح (اختیاری)</span><textarea name="note" rows="2" placeholder="مثلاً رنگ، حک اسم، زمان تحویل"></textarea></label>
    <button class="btn pri wide hs-big">ثبت سفارش</button></form>`;
}
let qty = 1;
function bindOrder() {
  const f = $("#of"); if (!f) return; qty = 1;
  f.onsubmit = async e => {
    e.preventDefault(); const o = S.order, m = (o.models || []).find(x => x.id === (f.v ? f.v.value : (o.models[0] || {}).id)) || {};
    const data = { o: "o" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), productId: o.productId || "", variantId: m.id || "", name: o.name, code: o.code || "", size: m.size || o.size || "", qty, note: f.note.value.trim().slice(0, 300) };
    const c = cred(), pack = await packMsg(c.pid, c.k, "order", data);
    prepare("سفارش شما", `<div class="kv"><span>کار</span><b>${esc(o.name)}${o.code ? " (کد " + esc(o.code) + ")" : ""}</b></div>${data.size ? `<div class="kv"><span>سایز</span><b>${esc(data.size)}</b></div>` : ""}<div class="kv"><span>تعداد</span><b>${faDigits(qty)}</b></div>${data.note ? `<div class="kv"><span>توضیح</span><b>${esc(data.note)}</b></div>` : ""}`,
      `سلام، سفارش از «حساب من»:\n${S.me.me.name}\n${o.name}${o.code ? " (کد " + o.code + ")" : ""}${data.size ? "\nسایز: " + data.size : ""}\nتعداد: ${faDigits(qty)}${data.note ? "\nتوضیح: " + data.note : ""}\n\nثبت در حسابداری ولور:\n${BASE}#order=${pack}`,
      () => { const L = lsJson(okey(), []); L.unshift({ id: data.o, name: o.name, size: data.size, qty: faDigits(qty), at: Date.now() }); lsSet(okey(), JSON.stringify(L.slice(0, 30))); S.piece = S.coll = null; S.tab = "col"; });
  };
}
const okey = () => "vellor.hesab.orders." + S.me.me.id;

// sending to the shop: the phone's own share sheet (WhatsApp, Telegram, a message…), never one app only
function prepare(title, summary, text, done) { S.send = { title, summary, text, done }; history.pushState({ d: 1 }, ""); render(); }
function sendView() {
  const s = S.send;
  shell(`<section class="card">${s.summary}</section>
    <button class="btn pri wide hs-big" data-a="share">${icon("share")} ارسال برای ولور</button>
    <p class="hs-small">پنجره‌ی ارسال گوشی باز می‌شود؛ واتساپ یا تلگرام یا پیامک را بزنید و ولور را انتخاب کنید.</p>`, esc(s.title));
}
async function share() {
  const s = S.send; if (!s) return;
  if (navigator.share) { try { await navigator.share({ text: s.text }); } catch (e) { if (e && e.name === "AbortError") return; } }
  else { const ph = S.v && S.v.shop.wa; location.href = ph ? `https://wa.me/${ph}?text=${encodeURIComponent(s.text)}` : `sms:?&body=${encodeURIComponent(s.text)}`; }
  s.done(); S.send = null; S.ok = true; history.replaceState(null, "", location.href); render();
}

// ---------- کلکسیون: what they bought, to order again ----------
function collection() {
  const M = S.me, sent = lsJson(okey(), []).filter(x => !M.orders.some(o => o.id === x.id) && Date.now() - x.at < 14 * 864e5);
  const ord = [...sent.map(x => ({ ...x, stName: "فرستاده شد", st: "sent" })), ...M.orders];
  shell(`${S.ok ? `<p class="hs-ok">فرستاده شد. ولور سفارش را ثبت می‌کند و همین‌جا وضعیتش را می‌بینید.</p>` : ""}
    ${ord.length ? `<section class="card"><h2>سفارش‌های من</h2>${ord.map(o => `<div class="kv"><span>${esc(o.name)}${o.size ? " · سایز " + esc(o.size) : ""} · ${esc(o.qty)} عدد</span><b class="hs-st ${esc(o.st)}">${esc(o.stName)}</b></div>`).join("")}</section>` : ""}
    ${M.coll.length ? `<div class="hs-grid">${M.coll.map((c, i) => card({ ...c, out: false }, `data-a="coll" data-i="${i}"`, `<span>${c.size ? "سایز " + esc(c.size) + " · " : ""}${esc(c.weight)} گرم</span><span>خرید ${esc(c.day)}</span>`)).join("")}</div>`
      : `<p class="empty">کارهایی که از ولور بخرید این‌جا می‌آید و از همین‌جا دوباره سفارششان می‌دهید.</p>`}`);
  S.ok = false;
}
function collItem() {
  const c = S.me.coll[S.coll]; if (!c) { S.coll = null; return render(); }
  shell(`${c.photo ? `<figure class="hs-photo"><img src="${P + c.photo}" alt="${esc(c.name)}"></figure>` : ""}
    <section class="card"><div class="hs-pt"><b>${esc(c.name)}</b></div>${c.code ? `<div class="kv"><span>کد</span><b>${esc(c.code)}</b></div>` : ""}${c.size ? `<div class="kv"><span>سایز</span><b>${esc(c.size)}</b></div>` : ""}
      <div class="kv"><span>وزن</span><b>${esc(c.weight)} گرم</b></div><div class="kv"><span>خرید</span><b>${esc(c.day)}${c.n > 1 ? " · " + faDigits(c.n) + " عدد" : ""}</b></div></section>
    ${orderForm({ productId: c.productId, name: c.name, code: c.code, size: c.size, variantId: c.variantId, models: c.models })}`, "سفارش دوباره");
  bindOrder();
}

// ---------- فاکتورها ----------
function invoices() {
  const L = S.me.invoices;
  shell(L.length ? `<div class="hs-list">${L.map(i => `<button class="hs-inv" data-a="inv" data-id="${i.id}">${i.first ? `<img src="${P + i.first}" alt="" loading="lazy">` : `<i class="ph">${icon("inv")}</i>`}
      <span class="t">فاکتور ${esc(i.no)}</span><span class="s">${esc(i.day)}${i.pieces ? " · " + faDigits(i.pieces) + " کالا" : ""}</span><b>${esc(i.total)}</b></button>`).join("")}</div>`
    : `<p class="empty">هنوز فاکتوری برای شما ثبت نشده.</p>`);
}
function invoice() {
  const i = S.me.invoices.find(x => x.id === S.inv); if (!i) { S.inv = null; return render(); }
  shell(`<section class="card hs-ihead"><div class="kv"><span>تاریخ</span><b>${esc(i.day)}</b></div>${i.price ? `<div class="kv"><span>قیمت روز (هر گرم ۱۸)</span><b>${esc(i.price)}</b></div>` : ""}</section>
    ${i.secs.map(s => `<section class="card"><h2>${esc(s.t)}</h2>${s.rows.map(r => `<div class="hs-line"><b>${esc(r[0] || s.head[0] || "")}</b><dl>${r.slice(1).map((c, n) => c && c !== "—" ? `<div><dt>${esc(s.head[n + 1])}</dt><dd>${esc(c)}</dd></div>` : "").join("")}</dl></div>`).join("")}</section>`).join("")}
    <section class="card">${i.total ? `<div class="kv big"><span>جمع کالاها</span><b>${esc(i.total)}</b></div>` : ""}${i.disc ? `<div class="kv"><span>تخفیف</span><b>${esc(i.disc)}</b></div>` : ""}
      <div class="kv"><span>اثر در حساب شما</span><b>${esc(i.effect)}</b></div>${i.note ? `<div class="kv"><span>توضیحات</span><b>${esc(i.note)}</b></div>` : ""}</section>`, "فاکتور " + esc(i.no));
}

// ---------- حساب من ----------
const FIELDS = { phone: ["شماره موبایل", "tel", "۰۹۱۲۱۲۳۴۵۶۷"], nid: ["کد ملی", "tel", "۱۰ رقم"], address: ["نشانی", "text", "شهر، خیابان، کوچه، پلاک"] };
function account() {
  if (!S.me) return shell(`<section class="card hs-hello"><h2>فاکتورها و حساب شما</h2><p>برای دیدن فاکتورها و کارهایی که خریده‌اید و سفارش دوباره، لینک «حساب من» را از ولور بگیرید. با همان لینک، این صفحه روی گوشی شما باز می‌ماند.</p>
      ${S.bad ? `<p class="hs-warn">${esc(S.bad)}</p>` : ""}</section>${contacts()}`);
  const M = S.me, b = M.bal, sent = sentOf();
  shell(`${S.ok ? `<p class="hs-ok">فرستاده شد. ولور آن را در پرونده‌ی شما ثبت می‌کند.</p>` : ""}<section class="card hs-bal">${b.length ? b.map(x => `<div class="${x.k}"><span>${x.k === "owe" ? "بدهی شما به ولور" : "طلب شما از ولور"}</span><b>${esc(x.t)}</b></div>`).join("") : `<div class="zero"><span>حساب شما</span><b>تسویه است</b></div>`}</section>
    <section class="card"><h2>اطلاعات شما</h2><div class="kv"><span>نام</span><b>${esc(M.me.name)}</b></div>${Object.entries(FIELDS).map(([k, [t]]) => `<div class="kv"><span>${t}</span><b>${esc(M.me[k] || (sent && sent.f[k] ? faDigits(sent.f[k]) + " (در حال ثبت)" : "—"))}</b></div>`).join("")}
      <button class="btn wide" data-a="edit">ویرایش اطلاعات</button></section>
    ${contacts()}
    <button class="btn ghost wide hs-out" data-a="out">خروج از حساب روی این گوشی</button>
    <p class="hs-at">به‌روزرسانی: ${esc(new Date(M.at).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" }))}</p>`);
  S.ok = false;
}
function contacts() {
  const s = S.v && S.v.shop; if (!s) return "";
  return `<section class="card"><h2>تماس با ${esc(s.name)}</h2>${s.phones.map(p => `<div class="kv"><span>${esc(p.label || "تلفن")}</span><a href="tel:${esc(digits(p.n))}">${esc(p.n)}</a></div>`).join("")}
    ${s.instagram ? `<div class="kv"><span>اینستاگرام</span><a href="https://instagram.com/${esc(s.instagram.replace(/^@/, ""))}" target="_blank" rel="noopener">${esc(s.instagram)}</a></div>` : ""}${s.address ? `<div class="kv"><span>نشانی</span><b>${esc(s.address)}</b></div>` : ""}</section>`;
}
const sentOf = () => lsJson("vellor.hesab.sent." + S.me.me.id, null);
// what is still missing and not already sent from this phone
const missing = () => S.me.need.filter(k => !(sentOf() || { f: {} }).f[k]);

function form(first) {
  const M = S.me.me, keys = first ? missing() : Object.keys(FIELDS), sent = (sentOf() || { f: {} }).f;
  $("#hs").innerHTML = `<div class="hs-form"><img src="../logo.jpg" alt="" width="64" height="64">
    <h1>${first ? `${esc(M.name)}، خوش آمدید` : "ویرایش اطلاعات"}</h1><p>${first ? "برای کامل شدن پرونده‌ی شما در ولور، این‌ها را بنویسید. فقط یک بار." : "هر چه عوض شده را بنویسید؛ برای ولور فرستاده می‌شود."}</p>
    <form id="hf" novalidate>${keys.map(k => { const [t, type, ph] = FIELDS[k], v = sent[k] || M[k] || "";
      return k === "address" ? `<label class="f"><span>${t}</span><textarea name="${k}" rows="2" placeholder="${ph}" required>${esc(v)}</textarea></label>`
        : `<label class="f"><span>${t}</span><input name="${k}" type="${type}" inputmode="numeric" dir="ltr" placeholder="${ph}" value="${esc(v)}" required></label>`; }).join("")}
      <p class="hs-warn" id="he" hidden></p>
      <button class="btn pri wide hs-big">ادامه</button>${first ? "" : `<button type="button" class="btn ghost wide" data-a="back">انصراف</button>`}</form></div>`;
  $("#hf").onsubmit = async e => {
    e.preventDefault(); const f = e.target, v = {}, er = $("#he");
    for (const k of keys) v[k] = k === "address" ? f[k].value.trim() : digits(f[k].value);
    const bad = keys.find(k => k === "phone" ? !/^0?9\d{9}$/.test(v[k]) : k === "nid" ? !nidOk(v[k]) : v[k].length < 8);
    if (bad) { er.hidden = false; er.textContent = { phone: "شماره موبایل را درست بنویسید (۱۱ رقم، با ۰۹).", nid: "کد ملی درست نیست؛ دوباره نگاه کنید.", address: "نشانی را کامل‌تر بنویسید." }[bad]; f[bad].focus(); return; }
    if (v.phone && !v.phone.startsWith("0")) v.phone = "0" + v.phone;
    const c = cred(), pack = await packMsg(c.pid, c.k, "fill", v);
    S.edit = false;
    prepare("اطلاعات شما", keys.map(k => `<div class="kv"><span>${FIELDS[k][0]}</span><b>${esc(k === "address" ? v[k] : faDigits(v[k]))}</b></div>`).join(""),
      `سلام، اطلاعات من برای پرونده‌ام در ولور:\nنام: ${M.name}\n${keys.map(k => `${FIELDS[k][0]}: ${k === "address" ? v[k] : faDigits(v[k])}`).join("\n")}\n\nثبت در حسابداری ولور:\n${BASE}#fill=${pack}`,
      () => { lsSet("vellor.hesab.sent." + M.id, JSON.stringify({ at: Date.now(), f: { ...sent, ...v } })); S.tab = "me"; });
  };
}

// ---------- start ----------
function render() {
  if (S.send) return sendView();
  if (S.me && !S.edit && missing().length) return form(true);
  if (S.edit) return form(false);
  if (S.piece) return piece();
  if (S.coll != null && S.me) return collItem();
  if (S.inv && S.me) return invoice();
  return S.tab === "inv" && S.me ? invoices() : S.tab === "col" && S.me ? collection() : S.tab === "me" ? account() : vitrin();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const a = b.dataset.a, push = () => history.pushState({ d: 1 }, "");
  if (a === "tab") { S.tab = b.dataset.k; S.inv = S.piece = S.coll = null; render(); }
  else if (a === "cat") { S.cat = b.dataset.k; render(); }
  else if (a === "piece") { S.piece = b.dataset.id; push(); render(); }
  else if (a === "coll") { S.coll = +b.dataset.i; push(); render(); }
  else if (a === "inv") { S.inv = b.dataset.id; push(); render(); }
  else if (a === "edit") { S.edit = true; push(); render(); }
  else if (a === "qty") { qty = Math.max(1, Math.min(20, qty + +b.dataset.d)); $("#oq").textContent = faDigits(qty); }
  else if (a === "share") share();
  else if (a === "back") history.back();
  else if (a === "out") { if (confirm("از حساب روی این گوشی خارج شوید؟ برای ورود دوباره، لینک را لازم دارید.")) { lsSet("vellor.hesab", null); S.me = null; S.tab = "vit"; history.replaceState(null, "", location.pathname); render(); } }
});
addEventListener("popstate", () => { if (S.send) { S.send = null; return render(); } S.piece = S.inv = S.coll = null; S.edit = false; render(); });

(async () => {
  const c = cred();
  const [v, me] = await Promise.all([
    fetch(fresh(P + "v.json")).then(r => r.ok ? r.json() : null).catch(() => null),
    c ? (async () => { try { const r = await fetch(fresh(P + "i/" + await fileOf(c.pid, c.k) + ".json"));
      if (r.status === 404) { S.bad = "این لینک دیگر کار نمی‌کند. لینک تازه را از ولور بخواهید."; return null; }
      return r.ok ? await open(c.k, await r.text()) : null; } catch { S.bad = S.bad || "حساب باز نشد. اینترنت را ببینید و دوباره امتحان کنید."; return null; } })() : null]);
  S.v = v; S.me = me; if (me) { me.coll = me.coll || []; me.orders = me.orders || []; }
  S.tab = c && !me ? "me" : "vit";
  render();
})();
window.__hesab = { S, render }; // for the tests
