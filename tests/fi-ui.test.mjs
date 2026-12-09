// FI screens (phases B–E) in a real browser: the owner sees «تحلیل مالی» at 390 and 1366 in light and dark, numbers match
// the party's balance, every open document links to its invoice; a seller is sent home. A stand-in plays GitHub.
// node tests/fi-ui.test.mjs   (Chrome; its own ports 8793 / 8775 / 9345)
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
}).listen(8793);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); const f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8775);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-fiui-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9345", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9345/json/version")).json(); } catch {} }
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
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8793/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  const f = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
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

try {
  // ---- the owner's device: key, owner, today's price, a seller, a customer ----
  const A = await device("http://127.0.0.1:8775");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(nav("#/users") + click("[data-act=uadd][data-r=seller]") + T(200) + set("#uf [name=n]", "دانیال") + set("#uf [name=p]", "1234") + "document.getElementById('uf').requestSubmit();" + T(1200));
  // a customer who owes from two documents (one 40 days old with a due date gone by), paid in part; a supplier we owe; a coin balance
  const seed = `const D=__vellor.DB,J=await import('./js/jalali.js'),t=J.today();
    const c=D.save('parties',{name:'مشتری الف',kind:'retail',openR:1000000});const s=D.save('parties',{name:'تأمین‌کننده ب',kind:'supplier'});
    const i1=D.save('invoices',{partyId:c.id,day:t-40,no:'901',due:J.str(t-10),pays:[{dir:'out',method:'cash',amount:5000000}]});
    const i2=D.save('invoices',{partyId:c.id,day:t-5,no:'902',pays:[{dir:'out',method:'cash',amount:2000000}]});
    D.save('invoices',{partyId:c.id,day:t-2,no:'903',pays:[{dir:'in',method:'cash',amount:3000000}]});
    D.save('invoices',{partyId:s.id,day:t-100,no:'904',pays:[{dir:'in',method:'cash',amount:7000000}]});
    D.save('payments',{partyId:c.id,day:t-1,dir:'out',unit:'usd',amount:50});
    const L=D.save('parties',{name:'مشتری‌با‌نام‌بسیار‌بلند‌'.repeat(12),kind:'retail'});D.save('invoices',{partyId:L.id,day:t-3,no:'9'.repeat(60),pays:[{dir:'out',method:'cash',amount:1000}]});
    return {c:c.id,s:s.id,i1:i1.id,i2:i2.id,L:L.id}`;
  const S = await A(seed);
  const fi = await A(nav("#/fi") + text);
  check("owner: #/fi opens «حساب اشخاص»", /حساب اشخاص/.test(fi) && /مشتری الف/.test(fi), fi.slice(0, 200));
  check("owed-to-us aging shows the rial total 5,000,000 (1M opening + 5M + 2M − 3M)", /۵٬?۰۰۰٬?۰۰۰/.test(fi), fi.slice(0, 400));
  check("the usd coin balance has its own card", /دلار|usd/i.test(fi));
  const cr = await A(click("[data-act=fiside][data-k=cr]") + T(300) + text);
  check("we-owe side lists the supplier (7,000,000, 91–180 days)", /تأمین‌کننده ب/.test(cr) && /۷٬?۰۰۰٬?۰۰۰/.test(cr), cr.slice(0, 300));
  const pd = await A(nav("#/fi/p/" + S.c) + text);
  check("party page: totals match the account balance", /با مانده‌ی حساب همین طرف برابر است/.test(pd) && !/نمی‌خواند/.test(pd), pd.slice(0, 300));
  check("party page: FIFO left invoice 901 part-paid and 902 whole", /۹۰۱/.test(pd) && /۹۰۲/.test(pd) && /روز گذشته/.test(pd), pd.slice(0, 400));
  check("each open document links to its invoice", await A(`return !!document.querySelector('a[href="#/inv/${S.i1}"]') && !!document.querySelector('a[href="#/inv/${S.i2}"]')`));
  const debts = await A(nav("#/report") + "__vellor.S.rt='debt';__vellor.render();" + T(300) + text);
  check("report «بدهی‌ها» now counts the usd balance too", /دلار|usd/i.test(debts), debts.slice(0, 300));
  for (const [w, mob] of [[390, true], [1366, false]]) for (const th of ["light", "dark"]) for (const h of ["#/fi", "#/fi/p/" + S.c, "#/fi/p/" + S.L]) {
    await A.size(w, mob); const m = await A(`document.documentElement.dataset.theme=${JSON.stringify(th)};` + nav(h) + "const d=document.documentElement,n=document.querySelector('nav.side').getBoundingClientRect();return [d.scrollWidth,d.clientWidth,Math.round(n.right),Math.round(n.left)]");
    check(`no sideways scroll, menu in place: ${h.replace(S.c, "c").replace(S.L, "long-name")} at ${w} ${th}`, m[0] <= m[1] && m[2] <= m[1] + 1 && m[3] >= -1, JSON.stringify(m)); }
  await A.size(390, true);
  const due390 = await A(nav("#/fi") + "return [...document.querySelectorAll('.hdiff .hd')].filter(e=>/سررسید نرسیده|بدون سررسید/.test(e.innerText)).map(e=>{const b=e.querySelector('b').getBoundingClientRect();return [e.innerText.replace(/\\s+/g,' '),b.width>0&&b.left>=0&&b.right<=innerWidth]})");
  check("at 390 «سررسید نرسیده» / «بدون سررسید» show their numbers on screen", due390.length >= 2 && due390.every(x => x[1] && /[۰-۹—]/.test(x[0])), JSON.stringify(due390));
  await A.size(1366, false);
  // seller
  await A("localStorage.removeItem('vellor.user');" + nav("#/") + T(300));
  await A(set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(800));
  const sv = await A(nav("#/fi") + text), sh = await A("return location.hash");
  check("seller: #/fi sends home and shows none of it", sh === "#/" && !/حساب اشخاص|مشتری الف.*روز/.test(sv), sh);
  check("seller: no «تحلیل مالی» link", !(await A("return [...document.querySelectorAll('a')].some(a=>a.getAttribute('href')==='#/fi')")));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
process.exit(fails ? 1 : 0);
