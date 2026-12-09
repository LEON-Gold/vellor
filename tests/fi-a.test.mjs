// FI Phase A, the change log: an edited invoice keeps its old version with who and when; a deleted one keeps its content;
// two devices editing the same record at once lose no log entry; a backup restored on a new device brings the log back;
// a seller never sees the log; a report «as of» a past moment equals the numbers it showed then. A stand-in plays GitHub.
// node tests/fi-a.test.mjs   (Chrome; runs beside app.test.mjs: its own ports 8792 / 8774 / 9344)
//
// The contract these checks expect (tab ۲, 2026-12-09; tell LEON CODER if Phase A names it differently):
//   DB.all("log")  → entries { id, col, rid, prev, by, at }: prev = the whole record before the change (null when new),
//                    by = the signed-in user's id, at = ms. Entries are never changed or deleted, and sync like any record.
//   invoices       → `by` stays the first maker; `editedBy` = who changed it last.
//   DB.asOf(ms)    → { invoices, payments, prices, expenses, … } as arrays of the live records at that moment.
//   #/log          → the owner's change list; a seller gets no link to it and the route shows none of it.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const root = path.dirname(path.dirname(import.meta.filename));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };

// ---- stand-in GitHub: contents API for one repo (same as app.test.mjs) ----
const files = new Map(); let n = 0;
const gh = http.createServer(async (q, r) => {
  const H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, If-None-Match, Accept", "Access-Control-Allow-Methods": "GET, PUT, OPTIONS", "Access-Control-Expose-Headers": "ETag" };
  if (q.method === "OPTIONS") { r.writeHead(204, H); return r.end(); }
  if (q.headers.authorization !== "Bearer good-key") { r.writeHead(401, H); return r.end("{}"); }
  const u = new URL(q.url, "http://x"), m = /^\/repo(?:\/contents\/(.+))?$/.exec(u.pathname);
  if (!m) { r.writeHead(404, H); return r.end("{}"); }
  if (!m[1]) { r.writeHead(200, { ...H, "Content-Type": "application/json" }); return r.end(JSON.stringify({ permissions: { push: true } })); }
  const f = files.get(m[1]);
  if (q.method === "GET") {
    if (!f) { r.writeHead(404, H); return r.end("{}"); }
    if (/raw/.test(q.headers.accept || "")) { r.writeHead(200, H); return r.end(Buffer.from(f.b64, "base64")); }
    if (q.headers["if-none-match"] === '"' + f.sha + '"') { r.writeHead(304, H); return r.end(); }
    r.writeHead(200, { ...H, "Content-Type": "application/json", ETag: '"' + f.sha + '"' }); return r.end(JSON.stringify({ sha: f.sha, content: f.b64, encoding: "base64" }));
  }
  let b = ""; for await (const c of q) b += c; const j = JSON.parse(b);
  if (f && j.sha !== f.sha) { r.writeHead(f && !j.sha ? 422 : 409, H); return r.end("{}"); }
  const s = "s" + (++n); files.set(m[1], { sha: s, b64: j.content });
  r.writeHead(200, { ...H, "Content-Type": "application/json" }); r.end(JSON.stringify({ content: { sha: s } }));
}).listen(8792);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); const f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8774);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-fia-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9344", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9344/json/version")).json(); } catch {} }
const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map(), errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value || a.description).join(" "));
  if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true }, m.sessionId); };
const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
async function device(origin, hash = "", fresh) { // fresh: a browser of its own, like a new computer
  const ctx = fresh ? (await send("Target.createBrowserContext", {})).result.browserContextId : undefined;
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank", ...(ctx ? { browserContextId: ctx } : {}) });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  for (const d of ["Page", "Runtime"]) await send(d + ".enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8792/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  return async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
}
const T = ms => `await new Promise(r=>setTimeout(r,${ms}));`;
const set = (sel, v) => `{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click();`;
const nav = h => `location.hash=${JSON.stringify(h)};` + T(750);
const text = "return document.getElementById('main').innerText";
const recs = c => `return JSON.parse(JSON.stringify(__vellor.DB.all('${c}')))`;
const LOGS = "try{return JSON.parse(JSON.stringify(__vellor.DB.all('log')))}catch{return []}";
const logOf = (L, rid) => (L || []).filter(e => e.rid === rid).sort((a, b) => a.at - b.at);
const strip = r => { if (!r) return r; const { u, ...x } = r; return x; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// today's report computed in the page, from the live records or from DB.asOf(at)
const repNow = "const C=await import('./js/calc.js');const D=__vellor.DB;const d=(await import('./js/jalali.js')).today();"
  + "return JSON.parse(JSON.stringify(C.report({invoices:D.all('invoices'),payments:D.all('payments'),prices:D.all('prices'),expenses:D.all('expenses')},d,d)))";
const repAt = at => "const C=await import('./js/calc.js');const D=__vellor.DB;const d=(await import('./js/jalali.js')).today();"
  + `if(typeof D.asOf!=='function')return {missing:'DB.asOf'};const s=await D.asOf(${at});`
  + "return JSON.parse(JSON.stringify(C.report({invoices:s.invoices||[],payments:s.payments||[],prices:s.prices||[],expenses:s.expenses||[]},d,d)))";

try {
  // ---- the owner's device: key, owner, today's price, a seller, a customer ----
  const A = await device("http://127.0.0.1:8774");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(nav("#/users") + click("[data-act=uadd][data-r=seller]") + T(200) + set("#uf [name=n]", "دانیال") + set("#uf [name=p]", "1234") + "document.getElementById('uf').requestSubmit();" + T(1200));
  const OWN = await A("return localStorage.getItem('vellor.user')");
  check("the log collection exists", await A("try{return Array.isArray(__vellor.DB.all('log'))}catch{return false}"));
  const P = await A("return __vellor.DB.save('parties',{name:'مشتری آزمون',kind:'retail'})");

  // ---- an invoice made in the form, 1 g sold ----
  await A(nav("#/inv/new?party=" + P.id) + click("[data-act=addrow][data-s=sale]") + T(200) + set("#sec-sale [name=desc]", "انگشتر") + set("#sec-sale [name=weight]", "1") + set("#inv [name=seller]", "مدیر") + T(200) + "document.getElementById('inv').requestSubmit();" + T(700));
  const I0 = (await A(recs("invoices"))).find(i => i.partyId === P.id);
  check("the invoice is saved (1 g)", I0 && I0.items[0].weight == 1, JSON.stringify(I0 && I0.items));
  const R0 = await A(repNow), t0 = await A("await new Promise(r=>setTimeout(r,30));return Date.now()");
  await A(T(30));

  // ---- 1) editing keeps the old version, with who and when ----
  await A(nav("#/inv/" + I0.id + "/edit") + T(300) + set("#sec-sale [name=weight]", "2") + T(200) + "document.getElementById('inv').requestSubmit();" + T(700));
  const t1 = await A("return Date.now()");
  const I1 = (await A(recs("invoices"))).find(i => i.id === I0.id);
  check("the edit is saved (2 g)", I1 && I1.items[0].weight == 2);
  const L1 = logOf(await A(LOGS), I0.id), e1 = L1.find(e => e.prev && e.prev.u === I0.u);
  check("editing keeps the old version in the log", !!e1 && e1.col === "invoices" && same(strip(e1.prev), strip(I0)), JSON.stringify(L1.map(e => ({ col: e.col, prevU: e.prev && e.prev.u, at: e.at }))) + " want prev.u " + I0.u);
  check("… with who changed it (the owner) and when", !!e1 && e1.by === OWN && e1.at >= t0 && e1.at <= t1, JSON.stringify(e1 && { by: e1.by, at: e1.at, t0, t1, OWN }));
  check("the invoice keeps its first maker; editedBy = who edited", I1 && I1.by === I0.by && I1.editedBy === OWN, JSON.stringify(I1 && { by: I1.by, first: I0.by, editedBy: I1.editedBy }));

  // ---- 6) a report «as of» before the edit equals the numbers shown then ----
  const Rnow = await A(repNow), Rpast = await A(repAt(t0));
  check("the report changed with the edit (sanity: 1 g → 2 g)", Rnow.soldW !== R0.soldW || Rnow.saleR !== R0.saleR, JSON.stringify({ was: R0.saleR, now: Rnow.saleR }));
  check("report «as of» before the edit = the numbers saved then", !Rpast.missing && same(Rpast, R0), Rpast.missing ? "missing " + Rpast.missing : JSON.stringify({ then: R0.saleR, asOf: Rpast.saleR, w: [R0.soldW, Rpast.soldW] }));
  check("report «as of» now = today's report", same(await A(repAt(Date.now() + 1000)), Rnow));

  // ---- 2) a delete keeps its content ----
  const J = await A(`const I=__vellor.DB.get('invoices','${I0.id}');return __vellor.DB.save('invoices',{...I,id:undefined,no:'7345',note:'برای حذف'})`);
  await A(T(30)); const t2 = await A("return Date.now()"); await A(T(30));
  await A("window.confirm=()=>true;" + nav("#/inv/" + J.id + "/edit") + T(300) + click("[data-act=delinv]") + T(700));
  check("the invoice is gone from the list", !(await A(recs("invoices"))).some(i => i.id === J.id));
  const eD = logOf(await A(LOGS), J.id).find(e => e.prev && e.prev.no === "7345" && e.at > t2);
  check("a delete keeps its content in the log (number, note, rows), with who and when", !!eD && eD.prev.note === "برای حذف" && eD.prev.items.length === 1 && eD.by === OWN && eD.at >= t2, JSON.stringify(eD && { by: eD.by, at: eD.at }));
  check("report «as of» before the delete still has it", ((await A(repAt(t2))).n || 0) === (await A(repNow)).n + 1);

  // ---- 3) two devices change the same record at once: no log entry lost ----
  await A("await __vellor.DB.sync();" + T(300));
  const link = await A("return __vellor.DB.joinLink()");
  const D = await device("http://localhost:8774", link.slice(link.indexOf("#")));
  await D(T(1500) + set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(1000));
  const SEL = await D("return localStorage.getItem('vellor.user')");
  check("the seller's device joined and signed in", !!SEL && SEL !== OWN);
  await Promise.all([A(`const p=__vellor.DB.get('parties','${P.id}');__vellor.DB.save('parties',{...p,phone:'09120000001'})`), D(`const p=__vellor.DB.get('parties','${P.id}');__vellor.DB.save('parties',{...p,address:'تهران'})`)]);
  for (let k = 0; k < 2; k++) { await A("await __vellor.DB.sync();"); await D("await __vellor.DB.sync();"); }
  const LA = logOf(await A(LOGS), P.id), LD = logOf(await D(LOGS), P.id);
  check("both changes are in the log on both devices", LA.some(e => e.by === OWN) && LA.some(e => e.by === SEL) && same(LA.map(e => e.id).sort(), LD.map(e => e.id).sort()), JSON.stringify({ A: LA.map(e => e.by), D: LD.map(e => e.by) }));
  const allA = (await A(LOGS)).map(e => e.id).sort(), allD = (await D(LOGS)).map(e => e.id).sort();
  check("the whole log is the same on both devices after sync", allA.length > 0 && same(allA, allD), allA.length + " vs " + allD.length);

  // ---- 5) a seller can't see the log ----
  { const ol = await A(nav("#/log") + T(300) + text);
    check("owner: #/log lists the edit and the deleted invoice 7345", (await A("return location.hash")) === "#/log" && /۷۳۴۵|7345/.test(ol) && /انگشتر|مشتری آزمون/.test(ol), ol.slice(0, 200)); }
  const dMenu = await D(nav("#/more") + "return document.body.innerHTML");
  const dLog = await D(nav("#/log") + text), dInv = await D(nav("#/inv/" + I0.id) + text);
  check("seller: no link to the log in the menus", !/#\/log/.test(dMenu) && !/تاریخچه|تغییرات/.test(await D("return document.querySelector('.side')?.innerText||''")));
  check("seller: #/log shows nothing of the log", !/۷۳۴۵|7345|برای حذف/.test(dLog), (dLog.match(/.{0,40}(۷۳۴۵|7345|برای حذف).{0,40}/s) || [""])[0]);
  check("seller: the invoice page shows no history", !/تاریخچه|نسخه‌ی قبل|نسخه قبل/.test(dInv), (dInv.match(/.{0,40}(تاریخچه|نسخه‌ی قبل|نسخه قبل).{0,40}/s) || [""])[0]);

  // ---- 4) backup → restore on a new computer keeps the log ----
  const bk = await A("return await (await __vellor.DB.exportAll()).text()");
  const LOG = await A(LOGS);
  check("the backup file holds the log", LOG.length > 0 && (JSON.parse(bk).data.log && Object.keys(JSON.parse(bk).data.log).length) === LOG.length, String(LOG.length));
  const F = await device("http://127.0.0.1:8774", "", true);
  await F(`await __vellor.DB.importAll(new File([${JSON.stringify(bk)}],'vellor-backup.json',{type:'application/json'}));` + T(300));
  const LF = await F(LOGS), byId = new Map(LF.map(e => [e.id, e]));
  check("restore brings back every log entry, unchanged (who, when, old version)", LOG.length > 0 && LOG.every(e => byId.has(e.id) && same(strip({ ...byId.get(e.id), u: 0 }), strip({ ...e, u: 0 }))), LF.length + " of " + LOG.length);
  check("on the restored copy the deleted invoice is still readable from the log", logOf(LF, J.id).some(e => e.prev && e.prev.no === "7345"));
  check("on the restored copy, report «as of» before the edit = the numbers saved then", same(await F(repAt(t0)), R0));

  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
process.exit(fails ? 1 : 0);
