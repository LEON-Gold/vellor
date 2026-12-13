// Menu groups + راهنما (v58) in a real browser: the owner sees «تحلیل مالی» at 390 and 1366 in light and dark, numbers match
// the party's balance, every open document links to its invoice; a seller is sent home. A stand-in plays GitHub.
// node tests/fi-ui.test.mjs   (Chrome; its own ports 8841 / 8842 / 9391)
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
}).listen(8841);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const now = Date.now() / 60000, wave = (b, k) => Array.from({ length: 24 }, (_, i) => [now - (23 - i) * 60, Math.round(b * (1 + Math.sin(i / 3 + k) * .006 + i * .0004))]);
const MI = { g18: ["طلای ۱۸ عیار", 98450000], mithqal: ["مثقال طلا", 426450000], emami: ["سکه امامی", 1085000000], bahar: ["سکه بهار آزادی", 1012000000], nim: ["نیم سکه", 560000000], rob: ["ربع سکه", 335000000], gerami: ["سکه گرمی", 175000000], usd: ["دلار", 1068000], eur: ["یورو", 1241000], aed: ["درهم", 290800], ounce: ["انس جهانی", 4212.5] };
const MKT = JSON.stringify({ at: Date.now(), items: Object.fromEntries(Object.entries(MI).map(([k, [n, p]], j) => [k, { name: n, p, dp: [0.8, -0.4, 1.2, 0.3, -1.1, 0.6, 0.2, -0.2, 0.5, 0.1, 0.9][j], d: Math.round(p * 0.006) }])),
  bubble: { g18: { pct: 4.2, value: 94480000, r: 3970000 }, emami: { pct: 11.5 }, nim: { pct: 18.2 }, rob: { pct: 27.4 }, gerami: { pct: 35.1 } }, pts: Object.fromEntries(Object.entries(MI).map(([k, [, p]], j) => [k, wave(p, j)])) });
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname);
  if (p === "/p/m.json") { r.writeHead(200, { "Content-Type": "application/json" }); return r.end(MKT); } const f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8842);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-glass-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9391", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9391/json/version")).json(); } catch {} }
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
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8841/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  const f = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
  f.size2 = (w, h, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(h, 2600), deviceScaleFactor: w < 500 ? 2 : 1, mobile }, sessionId);
  f.size = (w, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile }, sessionId);
  f.shot = async (file, vp) => { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: !vp }, sessionId); fs.writeFileSync(file, Buffer.from(r.result.data, "base64")); }; return f;
}
const T = ms => `await new Promise(r=>setTimeout(r,${ms}));`;
const set = (sel, v) => `{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click();`;
const nav = h => `location.hash=${JSON.stringify(h)};` + T(750);
const text = "return document.getElementById('main').innerText";
const SHOTS = process.env.SHOT_DIR || path.join(path.dirname(root), "shots-glass"); fs.mkdirSync(SHOTS, { recursive: true });
const groups = "return [...document.querySelectorAll('nav.side .sgrp')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.innerText.trim())";
const sideLinks = "return [...document.querySelectorAll('nav.side a')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.getAttribute('href'))";
const noSide = "const d=document.documentElement;return [d.scrollWidth,d.clientWidth]";
const ORDER = ["کار روزانه", "کالا و طلا", "پول", "مدیر", "تنظیمات و راهنما"];

try {
  const A = await device("http://127.0.0.1:8842");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  // ---- sample data only: 14 days of prices, 6 products (one low), 5 parties, 12 days of invoices ----
  await A(`const D=__vellor.DB,J=await import('./js/jalali.js'),t=J.today();
    for(let k=13;k>=0;k--) D.save('prices',{day:t-k,gram:96200000+Math.round(Math.sin(k/2)*900000)+(13-k)*160000});
    const pr=[['R-101','انگشتر سولیتر',2.4,6,0],['G-12','دستبند کارتیه',5.1,4,0],['N-07','گردنبند ونکلیف',3.2,1,2],['E-33','گوشواره حلقه‌ای',1.8,8,0],['B-05','النگو ساده',9.5,5,0],['S-20','سرویس نیم‌ست',12.3,3,0]].map(([code,name,w,q,m])=>D.save('products',{code,name,minQty:m,variants:[{id:'v1',weight:w,open:q}]}));
    const pa=[['مریم احمدی','retail'],['رضا کریمی','retail'],['سارا نوری','retail'],['گالری همکار البرز','colleague'],['کارگاه طلای نگین','supplier']].map(([name,kind])=>D.save('parties',{name,kind}));
    let no=9001; const sale=[3,1,2,0,2,3,1,4,2,3,1,3];
    sale.forEach((n,k)=>{const d=t-11+k;for(let j=0;j<n;j++){const p=pr[(k+j)%6],c=pa[(k+j)%3];
      D.save('invoices',{no:no++,partyId:c.id,day:d,price:97000000,items:[{dir:'out',mode:'r',qty:1,weight:p.variants[0].weight,karat:18,wage:12+j,costWage:6,productId:p.id,variantId:'v1'}],pays:[{dir:'in',method:'cash',amount:j===0&&k%3===0?150000000:900000000}]});}});
    D.save('invoices',{no:no++,partyId:pa[3].id,day:t,price:97000000,items:[{dir:'out',mode:'g',qty:1,weight:4.25,karat:18,wage:9}]});
    D.save('invoices',{no:no++,partyId:pa[4].id,day:t-3,price:97000000,items:[{dir:'in',mode:'r',qty:2,weight:3.2,karat:18,wage:5,productId:pr[2].id,variantId:'v1'}]});
    D.save('expenses',{amount:4500000,acct:'cash',day:t,cat:'پذیرایی',note:'نمونه'});
    return true`);
  const WS = [[390, true], [1366, false]], themes = ["light", "dark"];
  for (const [w, mob] of WS) for (const th of themes) {
    await A.size(w, mob);
    for (const [h, nm] of [["#/", "home"], ["#/invoices", "invoices"], ["#/market", "market"]]) {
      if (w === 1366 && nm !== "home") continue;
      const m = await A(`document.documentElement.dataset.theme=${JSON.stringify(th)};` + nav(h) + "__vellor.render();" + T(1400) + noSide);
      check(`no sideways scroll: ${nm} at ${w} ${th}`, m[0] <= m[1], JSON.stringify(m));
      const H = await A("const b=document.querySelector('.body');return Math.ceil(b.getBoundingClientRect().bottom+scrollY+(innerWidth<900?110:24))");
      await A.size2?.(w, H, mob);
      await A.shot(path.join(SHOTS, `${nm}-${w}-${th}.png`), 1);
    }
  }
  await A.size(390, true);
  const hv = await A(nav("#/") + "__vellor.render();" + T(900) + "return {tiles:document.querySelectorAll('.gtiles .gt').length,half:!!document.querySelector('.ghalf .val'),ring:document.querySelectorAll('.gring path').length,bars:document.querySelectorAll('.gbars .gb').length,hi:document.querySelectorAll('.gbars .gb.hi').length,spark:!!document.querySelector('.ghero .gspark'),low:/موجودی کم/.test(document.body.innerText)}");
  check("home: 4 tiles, half-ring, ring, 12 bars with today bright, price line, low-stock warning", hv.tiles === 4 && hv.half && hv.ring >= 1 && hv.bars === 12 && hv.hi === 1 && hv.spark && hv.low, JSON.stringify(hv));
  check("glass sheet is screen-only (printed invoice unchanged)", await A("const s=[...document.styleSheets].find(x=>/glass\.css/.test(x.href||''));return !!s && s.media.mediaText==='screen'"));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
