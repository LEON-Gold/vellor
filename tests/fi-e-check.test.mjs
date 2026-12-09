// FI phase E, tab ۲'s own checks (independent of tab ۳'s fi-e.test.mjs): every alert kind on hand-made data, including the
// edges that must NOT raise one (exactly 3 × the median, due today, an edit within N days), and the dashboard totals.
// The «بررسی شد» mark is checked in a browser at the end (it is saved through the store and must show in the change log).
// node tests/fi-e-check.test.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import * as E from "../js/fi-e.js";
import * as J from "../js/jalali.js";

let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };
const DAY = 864e5, T = J.today(), P = 100000000;            // 18k gram 100,000,000 → 0.1 g = 10,000,000 rials
const c0 = Date.now() - 20 * DAY, d0 = J.dayOf(new Date(c0)); // x, y, z, w were made 20 days ago
const inv = (id, partyId, day, w, extra = {}) => ({ id, partyId, day, no: id, c: extra.c || 0, price: P, items: [{ dir: "out", mode: "r", qty: 1, weight: w, karat: 18 }], ...extra });
const parties = ["A", "B", "C", "D", "Eh", "F"].map(id => ({ id, name: "طرف " + id }));
const invoices = [
  // dup: A, two 0.1 g invoices on the same day → one extra = 10,000,000
  inv("a1", "A", T - 2, 0.1), inv("a2", "A", T - 2, 0.1),
  // due: B b1 due 45 days ago (mid), b2 due 10 days ago (low); C c1 due 61 days ago (high), c2 due today (none)
  inv("b1", "B", T - 80, 0.2, { due: J.str(T - 45) }), inv("b2", "B", T - 70, 0.1, { due: J.str(T - 10) }),
  inv("c1", "C", T - 90, 0.1, { due: J.str(T - 61) }), inv("c2", "C", T - 3, 0.1, { due: J.str(T) }),
  // big: D five 0.1 g, then 0.35 g (3.5 × median 10M → mid), 0.6 g (6 × → high), 0.3 g (exactly 3 × → none)
  ...[1, 2, 3, 4, 5].map(k => inv("d" + k, "D", T - 60 + k, 0.1)), inv("d6", "D", T - 50, 0.35), inv("d7", "D", T - 49, 0.6), inv("d8", "D", T - 48, 0.3),
  // neg: one piece in stock, three sold → −2
  { id: "e1", partyId: "Eh", day: T - 1, no: "e1", price: P, items: [{ dir: "out", mode: "r", qty: 3, weight: 6, karat: 18, productId: "pr", variantId: "v1" }] },
  // edit: x 0.1 → 0.2 g three days after it was made; z note changed 10 days after; w edited half a day after (none)
  inv("x", "F", d0, 0.2, { c: c0 }), inv("z", "F", d0 + 1, 0.1, { c: c0, note: "تازه" }), inv("w", "F", d0 + 2, 0.1, { c: c0 })];
const products = [{ id: "pr", code: "7", name: "گوشواره", variants: [{ id: "v1", size: "", weight: 2, open: 1 }] }];
const L = (id, rid, act, at, prev) => ({ id, col: "invoices", rid, act, at, prev, by: "own" });
const log = [
  L("l1", "x", "n", c0, null), L("l2", "x", "e", c0 + 3 * DAY, inv("x", "F", d0, 0.1, { c: c0 })),
  L("l3", "y", "n", c0, null), L("l4", "y", "d", c0 + 2 * DAY, inv("y", "F", d0, 0.1, { c: c0 })),
  L("l5", "z", "n", c0, null), L("l6", "z", "e", c0 + 10 * DAY, inv("z", "F", d0 + 1, 0.1, { c: c0, note: "قدیم" })),
  L("l7", "w", "n", c0, null), L("l8", "w", "e", c0 + DAY / 2, inv("w", "F", d0 + 2, 0.05, { c: c0 }))];
const F = E.audit({ parties, invoices, payments: [], products, log, today: T, days: 1 });
const by = (kind, f = () => true) => F.filter(x => x.kind === kind && f(x));

// dup
{ const d = by("dup");
  check("dup: one finding for a1 + a2, «مهم», one extra invoice = 10,000,000", d.length === 1 && d[0].sev === "high" && d[0].r === 10000000 && d[0].invs.map(x => x.id).sort().join() === "a1,a2", JSON.stringify(d.map(x => ({ r: x.r, i: x.invs.map(y => y.id) })))); }
// due
{ const d = Object.fromEntries(by("due").map(x => [x.inv, x]));
  check("due: b1 45 days late → «متوسط», 20,000,000 open", d.b1 && d.b1.late === 45 && d.b1.sev === "mid" && d.b1.r === 20000000, JSON.stringify(d.b1 && { l: d.b1.late, s: d.b1.sev, r: d.b1.r }));
  check("due: b2 10 days late → «کم»; c1 61 days → «مهم»", d.b2 && d.b2.sev === "low" && d.c1 && d.c1.late === 61 && d.c1.sev === "high");
  check("due: c2 due today raises nothing", !d.c2 && by("due").length === 3, Object.keys(d).join()); }
// edit / delete
{ const d = Object.fromEntries(by("edit").map(x => [x.inv, x]));
  check("edit: x changed 3 days after → «متوسط», account +10,000,000", d.x && d.x.age === 3 && d.x.sev === "mid" && d.x.r === 10000000 && d.x.act === "e", JSON.stringify(d.x && { a: d.x.age, s: d.x.sev, r: d.x.r }));
  check("delete: y deleted 2 days after → «مهم», −10,000,000, marked gone", d.y && d.y.act === "d" && d.y.sev === "high" && d.y.r === -10000000 && d.y.gone === true, JSON.stringify(d.y && { s: d.y.sev, r: d.y.r }));
  check("edit: z only the note, 10 days after → «کم», no money moved", d.z && d.z.sev === "low" && d.z.r === 0 && d.z.age === 10, JSON.stringify(d.z && { s: d.z.sev, r: d.z.r, a: d.z.age }));
  check("edit: w within a day raises nothing", !d.w && by("edit").length === 3, Object.keys(d).join()); }
// big
{ const d = Object.fromEntries(by("big", x => x.id.endsWith(":r")).map(x => [x.inv, x]));
  check("big: d6 35,000,000 = 3.5 × median 10,000,000 → «متوسط»", d.d6 && Math.abs(d.d6.times - 3.5) < 1e-9 && d.d6.sev === "mid" && d.d6.r === 35000000, JSON.stringify(d.d6 && { t: d.d6.times, s: d.d6.sev }));
  check("big: d7 60,000,000 = 6 × → «مهم»", d.d7 && Math.abs(d.d7.times - 6) < 1e-9 && d.d7.sev === "high");
  check("big: d8 exactly 3 × raises nothing; d1–d5 (fewer than 5 earlier) neither", !d.d8 && Object.keys(d).sort().join() === "d6,d7", Object.keys(d).join()); }
// neg
{ const d = by("neg");
  check("neg: «گوشواره» 1 in stock, 3 sold → −2, «مهم», points at e1", d.length === 1 && d[0].qty === -2 && d[0].sev === "high" && d[0].inv === "e1", JSON.stringify(d.map(x => ({ q: x.qty, i: x.inv })))); }
check("most serious first", F.every((x, k) => !k || ({ high: 0, mid: 1, low: 2 })[F[k - 1].sev] <= ({ high: 0, mid: 1, low: 2 })[x.sev]));
// dashboard: owed to us A 20M + B 30M + C 20M + D (50+35+60+30)=175M + Eh 600M + F (20+10+10)=40M = 885,000,000
{ const t = E.totals({ parties, invoices, payments: [], today: T });
  check("dashboard: owed to us 885,000,000 from 6 parties, Eh first (600,000,000)", t.U.r.dr.sum === 885000000 && t.U.r.dr.L.length === 6 && t.U.r.dr.L[0].p.id === "Eh" && t.U.r.dr.L[0].v === 600000000, JSON.stringify({ s: t.U.r.dr.sum, n: t.U.r.dr.L.length }));
  check("dashboard: nothing owed by the shop", !t.U.r.cr.L.length); }

// ---- «بررسی شد» in the real app: saved in settings «fiaudit» and written to the change log with who and when ----
const root = path.dirname(path.dirname(import.meta.filename));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const files = new Map(); let n = 0;
const gh = http.createServer(async (q, r) => {
  const H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, If-None-Match, Accept", "Access-Control-Allow-Methods": "GET, PUT, OPTIONS", "Access-Control-Expose-Headers": "ETag" };
  if (q.method === "OPTIONS") { r.writeHead(204, H); return r.end(); }
  if (q.headers.authorization !== "Bearer good-key") { r.writeHead(401, H); return r.end("{}"); }
  const m = /^\/repo(?:\/contents\/(.+))?$/.exec(new URL(q.url, "http://x").pathname);
  if (!m) { r.writeHead(404, H); return r.end("{}"); }
  if (!m[1]) { r.writeHead(200, { ...H, "Content-Type": "application/json" }); return r.end(JSON.stringify({ permissions: { push: true } })); }
  const f = files.get(m[1]);
  if (q.method === "GET") { if (!f) { r.writeHead(404, H); return r.end("{}"); }
    if (q.headers["if-none-match"] === '"' + f.sha + '"') { r.writeHead(304, H); return r.end(); }
    r.writeHead(200, { ...H, "Content-Type": "application/json", ETag: '"' + f.sha + '"' }); return r.end(JSON.stringify({ sha: f.sha, content: f.b64, encoding: "base64" })); }
  let b = ""; for await (const c of q) b += c; const j = JSON.parse(b);
  if (f && j.sha !== f.sha) { r.writeHead(409, H); return r.end("{}"); }
  const s = "s" + (++n); files.set(m[1], { sha: s, b64: j.content }); r.writeHead(200, { ...H, "Content-Type": "application/json" }); r.end(JSON.stringify({ content: { sha: s } }));
}).listen(8797);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8779);
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "vellor-fie-"))}`, "--remote-debugging-port=9349", "about:blank"], { stdio: "ignore" });
let ws;
try {
  let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9349/json/version")).json(); } catch {} }
  ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const wait = new Map(), errors = [];
  const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  for (const d of ["Page", "Runtime"]) await send(d + ".enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8797/repo')" }, sessionId);
  await send("Page.navigate", { url: "http://127.0.0.1:8779/" }, sessionId); await sleep(1800);
  const A = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
  const Tm = ms => `await new Promise(r=>setTimeout(r,${ms}));`, set = (sel, v) => `{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}))}`;
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + Tm(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + Tm(1200));
  const OWN = await A("return localStorage.getItem('vellor.user')");
  // two same-day duplicates through the store, then the audit page
  await A(`const DB=__vellor.DB,J=await import('./js/jalali.js'),d=J.today();DB.save('prices',{id:'p'+d,day:d,gram:${P}});const p=DB.save('parties',{name:'مشتری تکراری',kind:'retail'});
    for(const no of ['8101','8102'])DB.save('invoices',{partyId:p.id,day:d,no,price:${P},seller:'مدیر',items:[{dir:'out',mode:'r',qty:1,weight:0.1,karat:18}]});` + Tm(300));
  await A("location.hash='#/fi/audit';" + Tm(900));
  const fid = await A("const E=await import('./js/fi-e.js');const D=__vellor.DB;const f=E.audit({parties:D.all('parties'),invoices:D.all('invoices'),payments:D.all('payments'),products:D.all('products'),log:D.all('log'),today:(await import('./js/jalali.js')).today(),days:E.days()}).find(x=>x.kind==='dup');return f&&f.id");
  check("app: the duplicate shows on #/fi/audit", !!fid && /تکراری/.test(await A("return document.getElementById('main').innerText")), fid);
  const t0 = Date.now();
  const btn = await A(`const b=[...document.querySelectorAll('[data-fe=rev]')].find(b=>b.dataset.id===''+${JSON.stringify(fid)});if(!b)return false;b.click();await new Promise(r=>setTimeout(r,500));return true`);
  if (!btn) await A(`(await import('./js/fi-e.js')).toggleReview(${JSON.stringify(fid)},${JSON.stringify(OWN)});` + Tm(300));
  const rec = await A("return __vellor.DB.get('settings','fiaudit')");
  check("«بررسی شد» saved in settings «fiaudit» for that finding" + (btn ? " (by the page's button)" : " (button not found: called toggleReview)"), !!rec && !!(rec.rev || {})[fid], JSON.stringify(rec && rec.rev));
  const le = await A("return __vellor.DB.all('log').filter(e=>e.col==='settings'&&e.rid==='fiaudit')");
  check("it leaves the open list, and under «نمایش بررسی‌شده‌ها هم» reads «✓ بررسی شد» with who", await A(`const gone=!document.querySelector('[data-fe=rev]');document.querySelector('[data-fe=done]').click();await new Promise(r=>setTimeout(r,400));const b=document.querySelector('[data-fe=rev][aria-pressed=true]');return gone&&!!b&&/مدیر/.test(b.parentElement.innerText)`));
  check("…and the change log has it, with who and when", le.some(e => e.by === OWN && e.at >= t0 - 50), JSON.stringify(le.map(e => ({ by: e.by, at: e.at, t0 }))));
  check("app: no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("browser part finished", false, e.message); }
finally { ws && ws.close(); chrome.kill(); site.close(); gh.close(); }
console.log(fails ? `\n${fails} FAIL` : "\nall ok");
process.exit(fails ? 1 : 0);
