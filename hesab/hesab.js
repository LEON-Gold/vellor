// «حساب من» for Velor's customers (owner, 2026-12-02): the vitrin, their invoices, their balance and details. Most of them
// are walk-in buyers, so it is three big tabs and nothing to learn. The page is static; its data is files the shop's data is
// turned into every few minutes (tools/portal.mjs): the vitrin is public, each customer's file is encrypted with their link.
// A customer whose details are incomplete is asked for them first; they go to the shop on WhatsApp, signed, and the shop app
// adds them to the customer's record with one tap.
import { fileOf, open, packFill } from "../js/portal-crypto.js";
import { nidOk, digits, faDigits } from "../js/calc.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
const BASE = new URL("../", location.href).href, P = BASE + "p/";
const fresh = u => u + (u.includes("?") ? "&" : "?") + "t=" + Date.now();
const S = { tab: "", inv: null, piece: null, cat: "all", edit: false, v: null, me: null, bad: "" };

// the customer's link: hesab/#<party id>.<secret>; kept on this phone so the page opens again without it
function cred() {
  const h = decodeURIComponent(location.hash.slice(1)), m = /^([\w-]+)\.([\w-]{16,})$/.exec(h);
  if (m) lsSet("vellor.hesab", h);
  const c = m ? h : lsGet("vellor.hesab"), x = c && /^([\w-]+)\.([\w-]{16,})$/.exec(c);
  return x ? { pid: x[1], k: x[2] } : null;
}

const I = { // small line icons
  vit: '<path d="M4 9h16l-1.5 10.5a1 1 0 0 1-1 .5H6.5a1 1 0 0 1-1-.5z"/><path d="M8 9V7a4 4 0 0 1 8 0v2"/>',
  inv: '<path d="M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21z"/><path d="M10 8h4M10 12h4"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c.5 2 2.5 4 4.5 4.5l1-1 2 1-.5 1.5c-3 .5-7-3.5-6.5-6.5L11 8.5l1 2z"/>',
  back: '<path d="M9 6l6 6-6 6"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const waLink = (text) => S.v && S.v.shop.wa ? `https://wa.me/${S.v.shop.wa}?text=${encodeURIComponent(text)}` : "";

function shell(body, title) {
  const tabs = [["vit", "ویترین"], ...(S.me ? [["inv", "فاکتورها"]] : []), ["me", "حساب من"]];
  $("#hs").innerHTML = `<header class="hs-top">${title ? `<button class="hs-back" data-a="back" aria-label="بازگشت">${icon("back")}</button><h1>${title}</h1>`
      : `<img src="../logo.jpg" alt="" width="40" height="40"><div><b>${esc(S.v ? S.v.shop.name : "ولور")}</b><span>${S.me ? "سلام، " + esc(S.me.me.name) : "حساب من"}</span></div>`}</header>
    <div class="hs-body">${body}</div>
    ${title ? "" : `<nav class="hs-tabs">${tabs.map(([k, t]) => `<button data-a="tab" data-k="${k}" class="${S.tab === k ? "on" : ""}" aria-current="${S.tab === k ? "page" : "false"}">${icon(k)}<span>${t}</span></button>`).join("")}</nav>`}`;
  scrollTo(0, 0);
}

// ---------- vitrin ----------
function vitrin() {
  const V = S.v; if (!V) return shell(`<p class="empty">ویترین باز نشد. اینترنت را ببینید و دوباره امتحان کنید.</p>`);
  const L = V.pieces.filter(p => S.cat === "all" || p.cat === S.cat);
  shell(`${V.cats.length > 1 ? `<div class="hs-chips">${[{ k: "all", name: "همه" }, ...V.cats].map(c => `<button data-a="cat" data-k="${c.k}" class="${S.cat === c.k ? "on" : ""}">${esc(c.name)}</button>`).join("")}</div>` : ""}
    ${L.length ? `<div class="hs-grid">${L.map(p => `<button class="hs-piece" data-a="piece" data-id="${p.id}"><img src="${P + p.photo}" alt="${esc(p.name)}" loading="lazy"><b>${esc(p.name)}</b><span>${p.models.length ? esc(wrange(p)) : esc(p.catName)}</span></button>`).join("")}</div>`
      : `<p class="empty">به‌زودی کارهای تازه این‌جا می‌آید.</p>`}`);
}
const wrange = p => { const w = p.models.map(m => m.weight); return w.length === 1 ? w[0] + " گرم" : `${faDigits(w.length)} مدل`; };
function piece() {
  const p = S.v.pieces.find(x => x.id === S.piece); if (!p) { S.piece = null; return render(); }
  const ask = waLink(`سلام، درباره‌ی این کار در ویترین سؤال دارم: ${p.name} (کد ${p.code})`);
  shell(`<figure class="hs-photo"><img src="${P + p.photo}" alt="${esc(p.name)}"></figure>
    <section class="card"><div class="kv"><span>کد</span><b>${esc(p.code)}</b></div>${p.catName ? `<div class="kv"><span>دسته</span><b>${esc(p.catName)}</b></div>` : ""}<div class="kv"><span>عیار</span><b>${esc(p.karat)}</b></div></section>
    ${p.models.length ? `<section class="card"><h2>مدل‌ها</h2>${p.models.map(m => `<div class="kv"><span>${m.size ? "سایز " + esc(m.size) : "مدل"}</span><b>${esc(m.weight)} گرم</b></div>`).join("")}</section>` : ""}
    ${ask ? `<a class="btn pri wide hs-big" href="${ask}" target="_blank" rel="noopener">${icon("wa")} پرسیدن قیمت و سفارش در واتساپ</a>` : ""}`, esc(p.name));
}

// ---------- invoices ----------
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

// ---------- my account ----------
const FIELDS = { phone: ["شماره موبایل", "tel", "۰۹۱۲۱۲۳۴۵۶۷"], nid: ["کد ملی", "tel", "۱۰ رقم"], address: ["نشانی", "text", "شهر، خیابان، کوچه، پلاک"] };
function account() {
  if (!S.me) {
    const ask = waLink("سلام، لطفاً لینک «حساب من» را برایم بفرستید.");
    return shell(`<section class="card hs-hello"><h2>فاکتورها و حساب شما</h2><p>برای دیدن فاکتورهای خریدتان، لینک «حساب من» را از ولور بگیرید. با همان لینک، این صفحه روی گوشی شما باز می‌ماند.</p>
      ${S.bad ? `<p class="hs-warn">${esc(S.bad)}</p>` : ""}${ask ? `<a class="btn pri wide hs-big" href="${ask}" target="_blank" rel="noopener">${icon("wa")} درخواست لینک در واتساپ</a>` : ""}</section>${contacts()}`);
  }
  const M = S.me, b = M.bal, sent = sentOf();
  shell(`<section class="card hs-bal">${b.length ? b.map(x => `<div class="${x.k}"><span>${x.k === "owe" ? "بدهی شما به ولور" : "طلب شما از ولور"}</span><b>${esc(x.t)}</b></div>`).join("") : `<div class="zero"><span>حساب شما</span><b>تسویه است</b></div>`}</section>
    <section class="card"><h2>اطلاعات شما</h2><div class="kv"><span>نام</span><b>${esc(M.me.name)}</b></div>${Object.entries(FIELDS).map(([k, [t]]) => `<div class="kv"><span>${t}</span><b>${esc(M.me[k] || (sent && sent.f[k] ? faDigits(sent.f[k]) + " (در حال ثبت)" : "—"))}</b></div>`).join("")}
      <button class="btn wide" data-a="edit">ویرایش اطلاعات</button></section>
    ${contacts()}
    <button class="btn ghost wide hs-out" data-a="out">خروج از حساب روی این گوشی</button>
    <p class="hs-at">به‌روزرسانی: ${esc(new Date(M.at).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" }))}</p>`);
}
function contacts() {
  const s = S.v && S.v.shop; if (!s) return "";
  return `<section class="card"><h2>تماس با ${esc(s.name)}</h2>${s.phones.map(p => `<div class="kv"><span>${esc(p.label || "تلفن")}</span><a href="tel:${esc(digits(p.n))}">${esc(p.n)}</a></div>`).join("")}
    ${s.instagram ? `<div class="kv"><span>اینستاگرام</span><a href="https://instagram.com/${esc(s.instagram.replace(/^@/, ""))}" target="_blank" rel="noopener">${esc(s.instagram)}</a></div>` : ""}${s.address ? `<div class="kv"><span>نشانی</span><b>${esc(s.address)}</b></div>` : ""}</section>`;
}
const sentOf = () => { try { return JSON.parse(lsGet("vellor.hesab.sent." + S.me.me.id) || "null"); } catch { return null; } };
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
      <button class="btn pri wide hs-big">${icon("wa")} ثبت و ارسال برای ولور</button>${first ? "" : `<button type="button" class="btn ghost wide" data-a="back">انصراف</button>`}</form>
    <p class="hs-small">با زدن دکمه، واتساپ با پیامی آماده باز می‌شود؛ فقط «ارسال» را بزنید.</p></div>`;
  $("#hf").onsubmit = async e => {
    e.preventDefault(); const f = e.target, v = {}, er = $("#he");
    for (const k of keys) v[k] = k === "address" ? f[k].value.trim() : digits(f[k].value);
    const bad = keys.find(k => k === "phone" ? !/^0?9\d{9}$/.test(v[k]) : k === "nid" ? !nidOk(v[k]) : v[k].length < 8);
    if (bad) { er.hidden = false; er.textContent = { phone: "شماره موبایل را درست بنویسید (۱۱ رقم، با ۰۹).", nid: "کد ملی درست نیست؛ دوباره نگاه کنید.", address: "نشانی را کامل‌تر بنویسید." }[bad]; f[bad].focus(); return; }
    if (v.phone && !v.phone.startsWith("0")) v.phone = "0" + v.phone;
    const c = cred(), pack = await packFill(c.pid, c.k, v), link = BASE + "#fill=" + pack;
    const text = `سلام، اطلاعات من برای پرونده‌ام در ولور:\nنام: ${M.name}\n${keys.map(k => `${FIELDS[k][0]}: ${k === "address" ? v[k] : faDigits(v[k])}`).join("\n")}\n\nثبت در حسابداری ولور:\n${link}`;
    lsSet("vellor.hesab.sent." + M.id, JSON.stringify({ at: Date.now(), f: { ...sent, ...v } }));
    const to = waLink(text) || (S.v && S.v.shop.phones[0] ? `sms:${digits(S.v.shop.phones[0].n)}?&body=${encodeURIComponent(text)}` : "");
    S.edit = false; S.tab = S.tab || "vit"; render();
    // straight to WhatsApp (a window opened after the signing would be blocked on iPhone)
    if (to) location.href = to;
  };
}

// ---------- start ----------
function render() {
  if (S.me && !S.edit && missing().length) return form(true);
  if (S.edit) return form(false);
  if (S.piece) return piece();
  if (S.inv && S.me) return invoice();
  return S.tab === "inv" && S.me ? invoices() : S.tab === "me" ? account() : vitrin();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const a = b.dataset.a, push = () => history.pushState({ d: 1 }, "");
  if (a === "tab") { S.tab = b.dataset.k; S.inv = S.piece = null; render(); }
  else if (a === "cat") { S.cat = b.dataset.k; render(); }
  else if (a === "piece") { S.piece = b.dataset.id; push(); render(); }
  else if (a === "inv") { S.inv = b.dataset.id; push(); render(); }
  else if (a === "edit") { S.edit = true; push(); render(); }
  else if (a === "back") history.back();
  else if (a === "out") { if (confirm("از حساب روی این گوشی خارج شوید؟ برای ورود دوباره، لینک را لازم دارید.")) { lsSet("vellor.hesab", null); S.me = null; history.replaceState(null, "", location.pathname); render(); } }
});
addEventListener("popstate", () => { S.piece = S.inv = null; S.edit = false; render(); });

(async () => {
  const c = cred();
  const [v, me] = await Promise.all([
    fetch(fresh(P + "v.json")).then(r => r.ok ? r.json() : null).catch(() => null),
    c ? (async () => { try { const r = await fetch(fresh(P + "i/" + await fileOf(c.pid, c.k) + ".json"));
      if (r.status === 404) { S.bad = "این لینک دیگر کار نمی‌کند. لینک تازه را از ولور بخواهید."; return null; }
      return r.ok ? await open(c.k, await r.text()) : null; } catch { S.bad = S.bad || "حساب باز نشد. اینترنت را ببینید و دوباره امتحان کنید."; return null; } })() : null]);
  S.v = v; S.me = me; S.tab = me ? "inv" : "vit";
  if (c && !me) S.tab = "me";
  render();
})();
window.__hesab = { S, render }; // for the tests
