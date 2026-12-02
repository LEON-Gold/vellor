// Builds «حساب من»'s files from the shop's data (2026-12-02): node tools/portal.mjs <vellor-data checkout> <out dir>
// Runs on GitHub Actions (.github/workflows/site.yml) every few minutes and publishes <out> as the site's p/ folder:
//   p/v.json         the public vitrin: pieces marked for it, with their photo, models and weights (no prices, no stock counts)
//   p/ph/<id>.jpg    those pieces' photos (never an ID-card photo)
//   p/i/<hash>.json  one encrypted file per customer who has a link: their details, balance and invoices as printed
//   p/stamp.txt      a fingerprint of the inputs, so an unchanged shop is not published again
// What a customer sees is what their printed invoice shows: never who made it, the party kind, costs or the shop's margins.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { invCalc, balance, fa, gr, faDigits, lab, meltCalc, fxName, fxFmt, FX } from "../js/calc.js";
import * as J from "../js/jalali.js";
import { seal, fileOf } from "../js/portal-crypto.js";

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error("usage: node tools/portal.mjs <data dir> <out dir>"); process.exit(2); }
const raw = fs.readFileSync(path.join(src, "db.json"), "utf8"), db = JSON.parse(raw);
const all = c => Object.values(db[c] || {}).filter(r => r && !r.del);
const get = (c, id) => { const r = (db[c] || {})[id]; return r && !r.del ? r : null; };

// the same names the app uses
const PAY = { cash: "نقد", pos: "کارتخوان", card: "کارت به کارت", check: "چک", snapp: "اسنپ‌پی", digi: "دیجی‌پی", tara: "تارا", azki: "ازکی‌پی", torob: "ترب‌پی" };
const CATS = [["ring", "انگشتر"], ["necklace", "گردنبند"], ["bracelet", "دستبند"], ["earring", "گوشواره"], ["halfset", "نیم‌ست"], ["set", "سرویس"], ["medal", "مدال"], ["chain", "زنجیر"], ["anklet", "پابند"], ["bangle", "النگو"], ["pendant", "پلاک و آویز"]].map(([k, name]) => ({ k, name }));
const catList = ((get("settings", "cats") || {}).list || CATS);
const catName = k => (catList.find(c => c.k === k) || CATS.find(c => c.k === k) || { name: "" }).name;
const shop = get("settings", "shop") || { name: "ولور" };
const dstr = d => faDigits(J.str(d));
const rial = n => fa(n) + " ریال";

// the shop's WhatsApp: its first mobile number
const mobiles = [...(shop.phones || []).map(p => p && p.n), shop.phone].map(x => String(x || "").replace(/\D/g, "")).filter(x => /^0?9\d{9}$/.test(x));
const wa = mobiles.length ? "98" + mobiles[0].replace(/^0/, "") : "";
const shopPub = { name: shop.name || "ولور", wa, phones: (shop.phones || []).filter(p => p && p.n).map(p => ({ n: faDigits(p.n), label: p.label || "" })), instagram: shop.instagram || "", website: shop.website || "", address: shop.address || "" };

// one invoice as its printed tables, in plain text
function sections(i) {
  const S = [], add = (t, head, rows) => rows.length && S.push({ t, head, rows });
  const sold = i.items.filter(l => l.dir !== "in"), recv = i.items.filter(l => l.dir === "in"), tax = sold.some(l => l.tax);
  add("کالاها", ["شرح", "تعداد", "وزن", "عیار", "اجرت", "سود", ...(tax ? ["مالیات"] : []), "مبلغ"], sold.map(l => [faDigits(l.desc || catName(l.cat)) + (l.size ? ` (سایز ${faDigits(l.size)})` : ""), fa(l.qty || 1), gr(l.weight), fa(l.karat),
    l.mode === "g" ? fa(l.wage || 0, 2) + "٪" : `${fa(l.wageR)} (${fa(l.wage || 0, 2)}٪)`, l.mode === "g" ? "—" : `${fa(l.profitR)} (${fa(l.profit || 0, 2)}٪)`, ...(tax ? [fa(l.tax)] : []), l.mode === "g" ? gr(l.totalG) + " گرم" : rial(l.amount)]));
  add("کالای دریافتی", ["شرح", "تعداد", "وزن", "عیار", "اجرت", "جمع"], recv.map(l => { const p = get("products", l.productId) || {}; return [(l.desc || p.name || "") + (l.size ? ` (سایز ${faDigits(l.size)})` : ""), fa(l.qty || 1), gr(l.weight), fa(l.karat), fa(l.wage || 0, 2) + "٪", l.mode === "g" ? gr(l.totalG) + " گرم" : rial(l.amount)]; }));
  add("طلای شما (خرید از شما)", ["شرح", "وزن", "عیار", "مبلغ"], i.buys.map(l => [l.desc || "طلا", gr(l.weight), fa(l.karat), l.mode === "g" ? "به حساب گرمی" : rial(l.amount)]));
  add("آبشده", ["", "وزن", "عیار", "۷۵۰"], i.melt.map(l => [l.dir === "in" ? "از شما" : "به شما", gr(l.weight), fa(l.purity || 750), gr(l.w750)]));
  add("متفرقه", ["", "شرح", "وزن", "عیار"], i.misc.map(l => [l.dir === "in" ? "از شما" : "به شما", l.desc || "", gr(l.weight), fa(l.karat)]));
  add("ارز و سکه", ["", "ارز یا سکه", "مقدار"], i.fx.map(l => [l.dir === "in" ? "از شما" : "به شما", fxName(l.cur), fxFmt(l.cur, l.n)]));
  add("پرداخت‌ها", ["", "روش", "مبلغ"], i.pays.map(p => [p.dir === "out" ? "به شما" : "از شما", PAY[p.method] || "", rial(p.amount)]));
  return S;
}
// a balance in the reader's words: positive = they owe the shop
function balWords(b) {
  const L = [];
  if (Math.abs(b.r) >= 1) L.push({ k: b.r > 0 ? "owe" : "due", t: rial(Math.abs(b.r)) });
  if (Math.abs(b.g) >= 0.0005) L.push({ k: b.g > 0 ? "owe" : "due", t: gr(Math.abs(b.g)) + " گرم طلای ۱۸" });
  for (const [k, v] of Object.entries(b.fx || {})) if (Math.abs(v) > 1e-9) L.push({ k: v > 0 ? "owe" : "due", t: fxFmt(k, Math.abs(v)) + " " + fxName(k) });
  return L;
}
const effectWords = e => balWords(e).map(x => (x.k === "owe" ? "بدهی " : "طلب ") + x.t).join(" · ") || "تسویه";

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "i"), { recursive: true }); fs.mkdirSync(path.join(out, "ph"), { recursive: true });

// ---- the vitrin ----
const photoIn = id => path.join(src, "photos", id + ".jpg");
const pieces = all("products").filter(p => p.photo && p.vitrin !== false && fs.existsSync(photoIn(p.photo)))
  .sort((a, b) => (b.c || b.u || 0) - (a.c || a.u || 0))
  .map(p => { fs.copyFileSync(photoIn(p.photo), path.join(out, "ph", p.photo + ".jpg"));
    return { id: p.id, code: faDigits(p.code || ""), name: p.name || "", cat: p.cat || "", catName: catName(p.cat), karat: fa(p.karat || 18), photo: "ph/" + p.photo + ".jpg",
      models: (p.variants || []).filter(v => +v.weight > 0).map(v => ({ size: faDigits(v.size || ""), weight: gr(v.weight) })) }; });
const at = new Date().toISOString();
fs.writeFileSync(path.join(out, "v.json"), JSON.stringify({ at, shop: shopPub, cats: [...new Set(pieces.map(p => p.cat))].map(k => ({ k, name: catName(k) })).filter(c => c.name), pieces }));

// ---- each customer with a link ----
const INV = all("invoices"), PAYS = all("payments");
let n = 0;
for (const p of all("parties")) {
  const k = p.portal && !p.portal.off && p.portal.k; if (!k) continue;
  const mine = INV.filter(i => i.partyId === p.id).map(raw => ({ raw, i: invCalc(raw) })).sort((a, b) => b.i.day - a.i.day || (b.i.c || b.i.u) - (a.i.c || a.i.u));
  const invoices = mine.map(({ i }) => ({ id: i.id, no: faDigits(i.no || ""), day: dstr(i.day), dayN: i.day,
    total: i.saleR ? rial(i.saleR) : i.saleG ? gr(i.saleG) + " گرم" : "", pieces: i.items.filter(l => l.dir !== "in").reduce((a, l) => a + (+l.qty || 1), 0),
    price: i.price ? rial(i.price) : "", disc: i.disc ? rial(i.disc) : "", note: i.note || "", effect: effectWords({ r: i.r, g: i.g, fx: i.fxd }), secs: sections(i),
    first: (i.items.map(l => l.dir !== "in" && l.productId && pieces.find(x => x.id === l.productId)).find(Boolean) || {}).photo || "" }));
  const need = [["phone", !/^0?9\d{9}$|^0\d{10}$/.test(String(p.phone || ""))], ["nid", !/^\d{10}$/.test(String(p.nid || ""))], ["address", !String(p.address || "").trim()]].filter(x => x[1]).map(x => x[0]);
  const doc = { v: 1, at, shop: shopPub, me: { id: p.id, name: p.name || "", phone: faDigits(p.phone || ""), nid: faDigits(p.nid || ""), address: p.address || "" }, need,
    bal: balWords(balance(p.id, INV, PAYS, p)), invoices };
  fs.writeFileSync(path.join(out, "i", await fileOf(p.id, k) + ".json"), await seal(k, doc)); n++;
}
// the inputs' fingerprint: the data and the photos used (not the encrypted files, which differ on every run)
const stamp = crypto.createHash("sha256").update(raw).update(pieces.map(p => p.photo).join()).update(process.env.APP_SHA || "").digest("hex");
fs.writeFileSync(path.join(out, "stamp.txt"), stamp);
console.log(`vitrin ${pieces.length} pieces, ${n} customer page(s), stamp ${stamp.slice(0, 12)}`);
