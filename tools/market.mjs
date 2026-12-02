// Velor's market prices (owner, 2026-12-02), its own feed: node tools/market.mjs <out dir> [live site base]
// Runs in the site workflow every 10 minutes. Reads the public tgju feed, keeps the last two days at 10-minute steps by
// adding to the copy already on the live site, and refreshes the daily closes (two years) once a day. Writes:
//   p/m.json   now: each item's price, change, time; the bubbles; the last 48 hours of points
//   p/mh.json  daily closes for two years, for the longer charts
// Prices are rials (the ounce is dollars). If the feed fails, the live copy is kept as it is.
import fs from "node:fs";
import path from "node:path";

const [out, base = "https://leon-gold.github.io/vellor/"] = process.argv.slice(2);
if (!out) { console.error("usage: node tools/market.mjs <out dir> [site base]"); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

// what Velor shows, and the feed's names for it
export const ITEMS = [
  ["g18", "geram18", "طلای ۱۸ عیار", "هر گرم", "gold"], ["mithqal", "mesghal", "مثقال طلا", "آبشده", "gold"],
  ["emami", "sekee", "سکه امامی", "", "coin"], ["bahar", "sekeb", "سکه بهار آزادی", "", "coin"], ["nim", "nim", "نیم سکه", "", "coin"], ["rob", "rob", "ربع سکه", "", "coin"], ["gerami", "gerami", "سکه گرمی", "", "coin"],
  ["usd", "price_dollar_rl", "دلار", "", "fx"], ["eur", "price_eur", "یورو", "", "fx"], ["aed", "price_aed", "درهم امارات", "", "fx"],
  ["ounce", "ons", "انس جهانی طلا", "دلار", "world"],
];
// pure gold in each coin, grams (Bahar Azadi standard: 8.133 g at 900‰; the halves follow; the gram coin 1.01 g at 900‰)
const PURE = { emami: 8.133 * 0.9, bahar: 8.133 * 0.9, nim: 4.0665 * 0.9, rob: 2.03325 * 0.9, gerami: 1.01 * 0.9 };
const n = s => +String(s ?? "").replace(/,/g, "") || 0;
const get = async (u, ms = 20000) => { const r = await fetch(u, { signal: AbortSignal.timeout(ms), headers: { "User-Agent": "Mozilla/5.0 (velor market)" } }); if (!r.ok) throw new Error(u + " " + r.status); return r; };
const prev = async f => { try { return await (await get(base + "p/" + f + "?t=" + Date.now(), 15000)).json(); } catch { return null; } };

const [old, oldH] = await Promise.all([prev("m.json"), prev("mh.json")]);
let cur = null;
try { cur = (await (await get("https://call1.tgju.org/ajax.json")).json()).current; } catch (e) { console.log("feed failed:", e.message); }

const now = Math.round(Date.now() / 60000); // minutes
const m = { at: new Date().toISOString(), items: {}, bubble: {}, pts: {} };
for (const [k, src, name, sub, group] of ITEMS) {
  const c = cur && cur[src], o = old && old.items && old.items[k];
  m.items[k] = c && n(c.p) > 0 ? { name, sub, group, p: n(c.p), d: n(c.d) * (c.dt === "low" ? -1 : 1), dp: (+c.dp || 0) * (c.dt === "low" ? -1 : 1), t: c.t || "" } : o || { name, sub, group, p: 0, d: 0, dp: 0, t: "" };
  // the last 48 hours at 10-minute steps
  const P = ((old && old.pts && old.pts[k]) || []).filter(x => x[0] > now - 48 * 60);
  if (m.items[k].p && (!P.length || P[P.length - 1][0] <= now - 9 || P[P.length - 1][1] !== m.items[k].p)) P.push([now, m.items[k].p]);
  m.pts[k] = P;
}
// bubbles: a coin against its own gold at today's 18-karat price; Tehran's 18-karat against the world ounce at today's dollar
const g = m.items.g18.p, usd = m.items.usd.p, oz = m.items.ounce.p;
if (g) for (const [k, pure] of Object.entries(PURE)) { const v = pure * g / 0.75, p = m.items[k].p; if (p && v) m.bubble[k] = { value: Math.round(v), r: Math.round(p - v), pct: +((p - v) / v * 100).toFixed(1) }; }
if (g && usd && oz) { const v = oz / 31.1035 * 0.75 * usd; m.bubble.g18 = { value: Math.round(v), r: Math.round(g - v), pct: +((g - v) / v * 100).toFixed(1) }; }
fs.writeFileSync(path.join(out, "m.json"), JSON.stringify(m));

// daily closes, refreshed once a day (Tehran date)
const today = new Date(Date.now() + 3.5 * 3600e3).toISOString().slice(0, 10);
let h = oldH && oldH.day === today ? oldH : null;
if (!h) {
  h = { day: today, d: {} };
  for (const [k, src] of ITEMS) {
    try {
      const j = await (await get(`https://api.tgju.org/v1/market/indicator/summary-table-data/${src}?lang=fa&order_dir=desc&start=0&length=730`)).json();
      h.d[k] = j.data.map(r => [String(r[6]).replace(/\//g, "-"), n(r[3])]).filter(x => x[1] > 0).reverse();
    } catch { h.d[k] = (oldH && oldH.d && oldH.d[k]) || []; }
  }
}
// today's close follows the live price
for (const k of Object.keys(m.items)) { const L = h.d[k] || (h.d[k] = []), p = m.items[k].p; if (!p) continue; if (L.length && L[L.length - 1][0] === today) L[L.length - 1][1] = p; else L.push([today, p]); }
fs.writeFileSync(path.join(out, "mh.json"), JSON.stringify(h));
// the site is published again only when something changed: the market's prices join the data's fingerprint
const sf = path.join(out, "stamp.txt"); if (fs.existsSync(sf)) fs.writeFileSync(sf, fs.readFileSync(sf, "utf8").split("|")[0] + "|" + Object.values(m.items).map(x => x.p).join(","));
console.log(`market: ${Object.values(m.items).filter(x => x.p).length} prices${cur ? "" : " (feed failed, kept the live copy)"}, ${Object.keys(h.d).length} histories`);
