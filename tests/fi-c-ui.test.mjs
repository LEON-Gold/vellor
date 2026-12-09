// FI phase C screens in a real browser: #/metal flow (750 g), the stock-take form → difference report → the owner's
// «اصلاح» (logged), 390/1366 light/dark without sideways scroll, a seller sent home. node tests/fi-c-ui.test.mjs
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
}).listen(8796);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); const f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8777);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-ficui-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9347", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9347/json/version")).json(); } catch {} }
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
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8796/repo')" }, sessionId);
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
  const A = await device("http://127.0.0.1:8777");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(nav("#/users") + click("[data-act=uadd][data-r=seller]") + T(200) + set("#uf [name=n]", "دانیال") + set("#uf [name=p]", "1234") + "document.getElementById('uf').requestSubmit();" + T(1200));
  const OWN = await A("return localStorage.getItem('vellor.user')");
  const S = await A(`const D=__vellor.DB,t=(await import('./js/jalali.js')).today();
    D.save('settings',{id:'hold',melt:10,misc:1.5,fx:{usd:100}});
    const p=D.save('products',{name:'انگشتر آزمون',code:'R1',karat:18,variants:[{id:'v1',weight:2,open:3}]});
    D.save('invoices',{day:t,no:'801',items:[{dir:'out',mode:'r',productId:p.id,variantId:'v1',qty:1,weight:2,karat:18}],melt:[{dir:'out',type:'ab',weight:4,purity:750}]});
    return {p:p.id}`);
  const mv = await A(nav("#/metal") + text);
  check("owner: #/metal shows melt 10 → out 4 → 6", /آبشده/.test(mv) && /۶٫?۰*\s*گرم|۶ گرم/.test(mv) && /۴/.test(mv), mv.slice(mv.indexOf("آبشده"), mv.indexOf("آبشده") + 200));
  check("pieces shown with count (3 → 2)", /کالا \(قطعه‌ها\)/.test(mv) && /۲ عدد/.test(mv));
  check("books match the «موجودی» page", /با صفحه‌ی «موجودی» برابر است/.test(mv));
  check("ریز گردش links each row to its invoice", await A(nav("#/metal/k/melt") + "return !!document.querySelector('a.row[href^=\"#/inv/\"]')"));
  // stock-take: melt counted 5.9 (book 6), ring 2 (book 2)
  await A(nav("#/metal/count") + set("#cnt [name='n:melt']", "۵٫۹") + set(`#cnt [name='n:p:${S.p}']`, "2") + "document.getElementById('cnt').requestSubmit();" + T(600));
  const cv = await A(text), h = await A("return location.hash");
  check("count saved, report shows 1 difference (melt 0.1 g less)", /^#\/metal\/count\//.test(h) && /۱ قلم با دفتر نمی‌خواند/.test(cv) && /کمتر/.test(cv), cv.slice(-300));
  check("the count alone changes nothing", /۶/.test(await A(nav("#/metal/k/melt") + text)) && (await A("return __vellor.DB.all('counts')[0].lines.every(l=>!l.adj)")));
  await A("window.confirm=()=>true;" + nav(h) + "document.querySelector('[data-adj]').click();" + T(500));
  const cv2 = await A(text), c = await A("return JSON.parse(JSON.stringify(__vellor.DB.all('counts')[0]))");
  check("«اصلاح» marks the line with who and when", /اصلاح شد/.test(cv2) && c.lines.find(l => l.k === "melt").adj.by === OWN);
  const L = await A(`return JSON.parse(JSON.stringify(__vellor.DB.all('log').filter(e=>e.col==='counts')))`);
  check("the change log keeps the count and the adjustment (old version kept)", L.length >= 2 && L.some(e => e.prev && e.prev.lines.every(l => !l.adj)), String(L.length));
  const mv2 = await A(nav("#/metal") + text);
  check("after «اصلاح» melt closes at 5.9 with an «اصلاح انبارگردانی» row", /اصلاح انبارگردانی/.test(mv2) && /۵٫۹/.test(mv2));
  check("…and the plain books still match «موجودی» (adjustments shown apart)", /برابر است/.test(mv2));
  for (const [w, mob] of [[390, true], [1366, false]]) for (const th of ["light", "dark"]) for (const hh of ["#/metal", "#/metal/count", h, "#/metal/k/pieces"]) {
    await A.size(w, mob); const m = await A(`document.documentElement.dataset.theme=${JSON.stringify(th)};` + nav(hh) + "const d=document.documentElement,n=document.querySelector('nav.side').getBoundingClientRect();return [d.scrollWidth,d.clientWidth,Math.round(n.right),Math.round(n.left)]");
    check(`no sideways scroll: ${hh.replace(/count\/.+/, "count/…")} at ${w} ${th}`, m[0] <= m[1] && m[2] <= m[1] + 1 && m[3] >= -1, JSON.stringify(m)); }
  const onOf = async hh => A(nav(hh) + "return [...document.querySelectorAll('nav.side a.on')].map(a=>a.getAttribute('href'))");
  const ow = await onOf("#/fi/who"), os = await onOf("#/fi/sales");
  check("#/fi/who and #/fi/sales light «داشبورد مدیر» only", ow.includes("#/fi/home") && os.includes("#/fi/home") && !ow.includes("#/fi") && !os.includes("#/fi"), JSON.stringify([ow, os]));
  const order = await A("return [...document.querySelectorAll('nav.side a')].map(a=>a.getAttribute('href'))");
  // v58 menu groups (owner 2026-12-09): «گردش طلا» lives in «کالا و طلا», after «آبشده» and before «صندوق»
  check("side menu: «گردش طلا» in «کالا و طلا», right after «آبشده», before «صندوق»", order.indexOf("#/metal") === order.indexOf("#/melt") + 1 && order.indexOf("#/till") === order.indexOf("#/metal") + 1, JSON.stringify(order));
  await A.size(390, true);
  const cover = await A(nav("#/metal/count") + "const b=document.querySelector('#cnt .btn.pri');scrollTo(0,document.documentElement.scrollHeight);await new Promise(r=>setTimeout(r,200));const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.left+12,r.top+r.height/2);return [!document.querySelector('.fab'), !!hit&&b.contains(hit), hit&&hit.tagName+'.'+hit.className, Math.round(r.top), Math.round(r.bottom), innerHeight]");
  check("390: no FAB on the count form, «ثبت شمارش» is clickable at its edge", cover[0] && cover[1], JSON.stringify(cover));
  await A.size(1366, false);
  await A("localStorage.removeItem('vellor.user');" + nav("#/") + T(300));
  await A(set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(800));
  const sv = await A(nav("#/metal/count") + text), sh = await A("return location.hash");
  check("seller: #/metal sends home", sh === "#/" && !/انبارگردانی تازه/.test(sv), sh);
  check("seller: no «گردش طلا» link", !(await A("return [...document.querySelectorAll('a')].some(a=>(a.getAttribute('href')||'').startsWith('#/metal'))")) && !/گردش طلا/.test(await A(nav("#/more") + text)));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
process.exit(fails ? 1 : 0);
