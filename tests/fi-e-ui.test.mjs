// FI phase E in a real browser: the owner's dashboard and «هشدارها». Alerts show a duplicate, an overdue invoice and a
// late edit, each with its invoice link; «بررسی شد» is saved and logged, and changes no invoice or party; every dashboard
// number opens its list; 390 and 1366, light and dark, no sideways scroll; a seller is sent home. A stand-in plays GitHub.
// node tests/fi-e-ui.test.mjs   (Chrome; its own ports 8794 / 8776 / 9346; SHOT_DIR=<dir> for 390 screenshots)
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const root = path.dirname(path.dirname(import.meta.filename));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x && !ok ? "  " + x : "")); if (!ok) fails++; };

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
}).listen(8794);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); const f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8776);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-fieui-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9346", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9346/json/version")).json(); } catch {} }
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
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8794/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  const f = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
  f.shot = async () => (await send("Page.captureScreenshot", { format: "png" }, sessionId)).result.data;
  f.size = (w, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile }, sessionId); return f;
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

const SHOTS = process.env.SHOT_DIR;
async function shot(A, name) { if (!SHOTS) return; const r = await A.shot(); fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(r, "base64")); }
try {
  const A = await device("http://127.0.0.1:8776");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(nav("#/users") + click("[data-act=uadd][data-r=seller]") + T(200) + set("#uf [name=n]", "دانیال") + set("#uf [name=p]", "1234") + "document.getElementById('uf').requestSubmit();" + T(1200));
  // a customer with the same invoice twice on one day, one overdue; a supplier we owe; one invoice made 3 days ago and edited now
  const seed = `const D=__vellor.DB,J=await import('./js/jalali.js'),t=J.today(),old=Date.now()-3*864e5;
    const c=D.save('parties',{name:'مشتری الف',kind:'retail'});const s=D.save('parties',{name:'تأمین‌کننده ب',kind:'supplier'});
    const d1=D.save('invoices',{partyId:c.id,day:t-1,no:'901',pays:[{dir:'out',method:'cash',amount:5000000}]});
    const d2=D.save('invoices',{partyId:c.id,day:t-1,no:'902',pays:[{dir:'out',method:'cash',amount:5000000}]});
    const o=D.save('invoices',{partyId:c.id,day:t-40,no:'903',c:old,due:J.str(t-10),pays:[{dir:'out',method:'cash',amount:2000000}]});
    D.save('invoices',{partyId:s.id,day:t-20,no:'904',pays:[{dir:'in',method:'cash',amount:7000000}]});
    return {c:c.id,s:s.id,d1:d1.id,d2:d2.id,o:o.id}`;
  const S = await A(seed);
  // the late edit: invoice 903 was made 3 days ago (c), edited now
  await A(`const D=__vellor.DB;const i=D.get('invoices',${JSON.stringify(S.o)});D.save('invoices',{...i,pays:[{dir:'out',method:'cash',amount:2500000}]});`);
  const before = await A("const D=__vellor.DB;return JSON.stringify([D.all('invoices'),D.all('parties'),D.all('payments')])");
  const home = await A(nav("#/fi/home") + text);
  check("dashboard: open alerts, this month's sales, what is owed both ways", /هشدارهای باز/.test(home) && /فروش این ماه/.test(home) && /طلب ما/.test(home) && /بدهی ما/.test(home), home.slice(0, 300));
  check("dashboard: owed to us in rials = 12,500,000 (5M + 5M + 2.5M, as balance())", /۱۲٬?۵۰۰٬?۰۰۰/.test(home), home.slice(0, 500));
  const who = await A(click('a[href="#/fi/who?u=r&s=dr"]') + T(500) + text);
  check("«طلب ما» opens the parties behind it", /مشتری الف/.test(who), who.slice(0, 200));
  const al = await A(nav("#/fi/audit") + text);
  check("alerts: duplicate 901/902", /فاکتور تکراری/.test(al) && /۹۰۱/.test(al) && /۹۰۲/.test(al), al.slice(0, 400));
  check("alerts: 903 overdue 10 days", /سررسید گذشته/.test(al) && /۱۰ روز از سررسید/.test(al), al.slice(0, 600));
  check("alerts: 903 edited 3 days after it was made", /ویرایش یا حذف دیرهنگام/.test(al) && /۳ روز بعد از ثبت ویرایش شد/.test(al), al);
  check("each finding links its invoice", await A(`return !!document.querySelector('a[href="#/inv/${S.d1}"]') && !!document.querySelector('a[href="#/inv/${S.o}"]')`));
  await A.size(390, true); await shot(A, "fi-e-audit-390"); await A(nav("#/fi/home")); await shot(A, "fi-e-home-390"); await A.size(1366, false);
  const nOpen = await A(nav("#/fi/audit") + "return document.querySelectorAll('[data-fe=rev]').length");
  await A(click("[data-fe=rev]") + T(400));
  const after = await A("return document.querySelectorAll('[data-fe=rev]').length");
  check("«بررسی شد» hides the finding from the open list", after === nOpen - 1, `${nOpen} → ${after}`);
  const lg = await A(LOGS);
  check("the mark is in the change log, by the owner", lg.some(e => e.col === "settings" && e.rid === "fiaudit"), JSON.stringify(lg.filter(e => e.col === "settings").map(e => e.rid)));
  const now2 = await A("const D=__vellor.DB;return JSON.stringify([D.all('invoices'),D.all('parties'),D.all('payments')])");
  check("checks and marks changed no invoice, party or payment", before === now2);
  const sh = await A(click("[data-fe=done]") + T(300) + "return document.querySelectorAll('[data-fe=rev][aria-pressed=true]').length");
  check("«نمایش بررسی‌شده‌ها هم» shows it again, marked", sh === 1, String(sh));
  await A(set("#fedays [name=d]", "۵") + "document.getElementById('fedays').requestSubmit();" + T(400));
  const al5 = await A(text);
  check("N = 5 days: the 3-day edit is no longer flagged", !/روز بعد از ثبت ویرایش شد/.test(al5));
  const sales = await A(nav("#/fi/sales") + text);
  check("«فروش این ماه» opens its list", /فروش این ماه/.test(sales));
  for (const [w, mob] of [[390, true], [1366, false]]) for (const th of ["light", "dark"]) for (const h of ["#/fi/home", "#/fi/audit", "#/fi/who?u=r&s=dr", "#/fi/sales"]) {
    await A.size(w, mob); const m = await A(`document.documentElement.dataset.theme=${JSON.stringify(th)};` + nav(h) + "const d=document.documentElement;return [d.scrollWidth,d.clientWidth]");
    check(`no sideways scroll: ${h} at ${w} ${th}`, m[0] <= m[1], JSON.stringify(m)); }
  await A.size(1366, false);
  await A("localStorage.removeItem('vellor.user');" + nav("#/") + T(300));
  await A(set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(800));
  for (const h of ["#/fi/home", "#/fi/audit"]) { const sv = await A(nav(h) + text), hh = await A("return location.hash");
    check(`seller: ${h} sends home`, hh === "#/" && !/هشدارهای باز|فاکتور تکراری/.test(sv), hh); }
  check("seller: no dashboard or alerts link", !(await A("return [...document.querySelectorAll('a')].some(a=>/^#\\/fi/.test(a.getAttribute('href')))")));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.stack); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
process.exit(fails ? 1 : 0);
