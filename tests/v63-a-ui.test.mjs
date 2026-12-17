// v63 lane A in a real browser: party search (newest first), goods search, % rows, currency at a rate, «تسویه», grams bought.
// 390 and 1366 without sideways scroll. node tests/v63-a-ui.test.mjs   (SHOT_DIR=<dir> saves screenshots)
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
}).listen(8851);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); const f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8852);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-v63a-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9451", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9451/json/version")).json(); } catch {} }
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
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8851/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  const f = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
  f.size = (w, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile }, sessionId);
  f.shot = async name => { if (!process.env.SHOT_DIR) return; fs.mkdirSync(process.env.SHOT_DIR, { recursive: true }); const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sessionId); fs.writeFileSync(path.join(process.env.SHOT_DIR, name + ".png"), Buffer.from(r.result.data, "base64")); };
  return f;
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
  const A = await device("http://127.0.0.1:8852");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(`const D=__vellor.DB;
    D.save('parties',{name:'قدیمی آزمون',phone:'09120000001',kind:'retail',c:1000});
    D.save('parties',{name:'میانی آزمون',phone:'09120000002',kind:'retail',c:2000});
    D.save('parties',{name:'تازه آزمون',phone:'09120000003',kind:'retail',c:Date.now()});
    D.save('products',{name:'انگشتر ساده',code:'R1',karat:18,variants:[{id:'v1',size:'52',weight:2,open:3}]});
    D.save('products',{name:'دستبند کارتیه',code:'B7',karat:18,variants:[{id:'v2',size:'L',weight:5,open:2}]});`);
  await A(nav("#/inv/new"));
  // 1 + 2: the search box first, then the menu; newest first in the menu and in the results
  check("party search sits above the menu", await A("const q=document.getElementById('pq'),m=document.getElementById('psel');return !!q&&!!m&&(q.compareDocumentPosition(m)&Node.DOCUMENT_POSITION_FOLLOWING)>0"));
  check("menu: «تازه‌ترین‌ها» starts with the newest party", (await A("return document.querySelector('#psel optgroup option').textContent")).startsWith("تازه آزمون"));
  const res = await A(set("#pq", "آزمون") + T(100) + "return [...document.querySelectorAll('#pr [data-act=pick] .t')].map(e=>e.textContent)");
  check("search results newest first", JSON.stringify(res) === JSON.stringify(["تازه آزمون", "میانی آزمون", "قدیمی آزمون"]), JSON.stringify(res));
  const byPhone = await A(set("#pq", "۰۹۱۲۰۰۰۰۰۰۲") + T(100) + "return [...document.querySelectorAll('#pr [data-act=pick] .t')].map(e=>e.textContent)");
  check("search by phone in Persian digits", JSON.stringify(byPhone) === JSON.stringify(["میانی آزمون"]), JSON.stringify(byPhone));
  await A(click("#pr [data-act=pick]") + T(300));
  check("party picked", await A("return __vellor.S.inv.partyId && !!document.querySelector('#pp .chosen')"));
  // 9: goods search narrows the stock menu
  const opts = await A(set("[name=pfind][data-s=sale][data-i='0']", "کارتیه") + T(100) + "return [...document.querySelectorAll('select[name=prod][data-s=sale] option')].map(o=>o.value)");
  check("goods search «کارتیه» leaves one product (and the free row)", opts.length === 2 && opts[0] === "" && /\|v2$/.test(opts[1]), JSON.stringify(opts));
  const bySize = await A(set("[name=pfind][data-s=sale][data-i='0']", "۵۲") + T(100) + "return [...document.querySelectorAll('select[name=prod][data-s=sale] option')].map(o=>o.value).filter(Boolean)");
  check("goods search by size «۵۲»", bySize.length === 1 && /\|v1$/.test(bySize[0]), JSON.stringify(bySize));
  await A(set("select[name=prod][data-s=sale][data-i='0']", bySize[0]) + T(200));
  check("picked from the search: 2 g in the row", await A("return __vellor.S.inv.sale[0].weight") === 2);
  await A(set("[name=wage][data-s=sale][data-i='0']", "10") + set("[name=profit][data-s=sale][data-i='0']", "") + T(100));
  // 3: percentage rows; 7: a currency at a rate
  await A(click("[data-act=secadd][data-s=pays]") + T(200) + click("[data-act=addrow][data-s=pays][data-d=pctr]") + T(200));
  await A(set("[name=pct][data-s=pays][data-i='0']", "2") + T(150));
  const l0 = await A("return document.getElementById('ls-pays-0').innerText");
  check("2 % rial row shows 4,444,444 rials", /۴٬۴۴۴٬۴۴۴ ریال/.test(l0), l0);
  await A(click("[data-act=addrow][data-s=pays][data-d=fx]") + T(200) + set("[name=n][data-s=pays][data-i='1']", "10") + set("[name=rate][data-s=pays][data-i='1']", "1000000") + T(150));
  const l1 = await A("return document.getElementById('ls-pays-1').innerText");
  check("10 $ × 1,000,000 = 10,000,000 rials", /۱۰٬۰۰۰٬۰۰۰ ریال/.test(l1), l1);
  check("retail invoice: no «+ درصد طلایی» (its gold total is 0)", await A("return !document.querySelector('[data-act=addrow][data-d=pctg]') && !!document.querySelector('[data-act=addrow][data-d=pctr]')"));
  // 4: «تسویه» fills the rest of the rial: 222,222,222 + 4,444,444 − 10,000,000 = 216,666,666
  check("«تسویه» button is there", await A("return !!document.querySelector('#tot [data-act=settle]')"));
  await A(click("#tot [data-act=settle]") + T(300));
  const p3 = await A("return JSON.parse(JSON.stringify(__vellor.S.inv.pays[2]))");
  check("settle adds one received row of 216,666,666", p3 && p3.dir === "in" && p3.amount === 216666666, JSON.stringify(p3));
  check("after «تسویه» the account is settled and the button is gone", await A("return !document.querySelector('#tot [data-act=settle]') && /تسویه/.test(document.getElementById('totbar').innerText)"));
  await A.size(390, true); await A(T(300)); await A.shot("v63a-form-390");
  const w390 = await A("return [document.documentElement.scrollWidth, innerWidth]");
  check("390: no sideways scroll on the form", w390[0] <= w390[1], JSON.stringify(w390));
  await A.size(1440, false); await A(T(300)); await A.shot("v63a-form-1440");
  await A("document.getElementById('inv').requestSubmit();" + T(800));
  const inv = await A("const L=__vellor.DB.all('invoices');return JSON.parse(JSON.stringify(L[L.length-1]))");
  check("saved: the % row by its percent, the currency with its rial amount, and the settle row",
    inv && inv.pays.length === 3 && inv.pays[0].method === "pct" && inv.pays[1].method === "fx" && inv.pays[1].amount === 10000000, JSON.stringify(inv && inv.pays));
  const iv = await A(text);
  check("saved invoice shows «درصدها» and «۱۰ دلار × …»", /درصدها/.test(iv) && /۱۰ دلار ×/.test(iv), iv.slice(0, 400));
  await A.shot("v63a-saved-1440");
  // 8: grams bought, with and without wage
  await A(nav("#/inv/new") + set("#pq", "تازه") + T(100) + click("#pr [data-act=pick]") + T(300));
  await A(click("[data-act=ikindset][data-k=g]") + T(300) + click("[data-act=secadd][data-s=pays]") + T(200));
  check("wholesale invoice: «+ درصد طلایی» is there", await A("return !!document.querySelector('[data-act=addrow][data-d=pctg]')"));
  await A(click("[data-act=ikindset][data-k=r]") + T(300));
  await A(click("[data-act=secadd][data-s=buys]") + T(200) + set("[name=weight][data-s=buys][data-i='0']", "3") + T(150));
  const tt = await A("return document.getElementById('tot').innerText");
  check("totals: bought without wage 3 g, with wage 0", /بدون اجرت[^\n]*\n?[^\n]*۳ گرم/.test(tt) && /با اجرت/.test(tt), tt);
  await A.size(390, true); await A(T(300)); await A.shot("v63a-bought-390");
  const w2 = await A("return [document.documentElement.scrollWidth, innerWidth]");
  check("390: no sideways scroll with the bought totals", w2[0] <= w2[1], JSON.stringify(w2));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
process.exit(fails ? 1 : 0);
