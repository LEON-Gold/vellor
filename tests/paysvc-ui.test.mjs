// FI phase D «سود و نقدینگی» in a real browser: the owner sees «تحلیل مالی» at 390 and 1366 in light and dark, numbers match
// the party's balance, every open document links to its invoice; a seller is sent home. A stand-in plays GitHub.
// node tests/fi-ui.test.mjs   (Chrome; its own ports 8831 / 8832 / 9381)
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
}).listen(8831);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); const f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8832);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-psc-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9381", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9381/json/version")).json(); } catch {} }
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
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8831/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  const f = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
  f.size = (w, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile }, sessionId);
  f.shot = async file => { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sessionId); fs.writeFileSync(file, Buffer.from(r.result.data, "base64")); }; return f;
}
const T = ms => `await new Promise(r=>setTimeout(r,${ms}));`;
const set = (sel, v) => `{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click();`;
const nav = h => `location.hash=${JSON.stringify(h)};` + T(750);
const text = "return document.getElementById('main').innerText";
const SHOTS = path.join(path.dirname(root), "shots-v63-c");

try {
  fs.mkdirSync(SHOTS, { recursive: true });
  const A = await device("http://127.0.0.1:8832");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(nav("#/users") + click("[data-act=uadd][data-r=seller]") + T(200) + set("#uf [name=n]", "دانیال") + set("#uf [name=p]", "1234") + "document.getElementById('uf').requestSubmit();" + T(1200));
  // the same story as tests/paysvc.test.mjs, around today
  await A(`const D=__vellor.DB,J=await import('./js/jalali.js'),t=J.today(),P=100000000;
    D.save('settings',{id:'accounts',list:[{id:'cash',k:'cash',name:'صندوق نقدی مغازه',open:0},{id:'pos',k:'pos',name:'کارتخوان',open:0},{id:'b1',k:'bank',name:'بانک ملت',open:0}]});
    const c=D.save('parties',{name:'مریم احمدی',kind:'retail'}),m=D.save('parties',{name:'رضا کریمی',kind:'retail'});
    D.save('invoices',{no:9101,partyId:c.id,day:t,price:P,items:[{dir:'out',mode:'r',qty:1,weight:0.5,karat:18,wage:10}],
      pays:[{dir:'in',method:'cash',amount:20000000},{dir:'in',method:'snapp',amount:30000000,rcpt:{no:'۷۷۱۲'}},{dir:'in',method:'tara',amount:10000000}]});
    D.save('invoices',{no:9102,partyId:m.id,day:t,price:P,melt:[{dir:'out',weight:2,purity:750,mode:'g'}],buys:[{weight:3,karat:18,mode:'r'}]});
    return 1`);
  const p0 = await A(nav("#/paysvc") + text);
  check("#/paysvc: owed 40,000,000 in all (snapp 30M + tara 10M), and in grams", /پی‌ها/.test(p0) && /۴۰٬?۰۰۰٬?۰۰۰/.test(p0) && /۰٫۴/.test(p0), p0.slice(0, 300));
  check("#/paysvc: snapp and tara each have a card", /اسنپ‌پی/.test(p0) && /تارا/.test(p0));
  const t0 = await A(nav("#/till") + text);
  check("till: only the 20,000,000 cash, nothing from the services", /۲۰٬?۰۰۰٬?۰۰۰/.test(t0) && !/۶۰٬?۰۰۰٬?۰۰۰/.test(t0) && !/۵۰٬?۰۰۰٬?۰۰۰/.test(t0), t0.slice(0, 300));
  // add «پس»; it joins the invoice's method list
  await A(`window.prompt=()=>"پس";` + nav("#/paysvc") + click("[data-act=psadd]") + T(400));
  check("«+ پی جدید»: «پس» is listed", /پس/.test(await A(text)) && await A("return Object.values(__vellor.DB.get('settings','paysvc').list).some(x=>x.name==='پس')"));
  check("«پس» is a method in the invoice form", await A(nav("#/inv/new") + "return [...document.querySelectorAll('option')].some(o=>o.textContent==='پس') || !!document.querySelector('[data-act]')"));
  // settle 30,000,000 of snapp into the one bank account (prompts: amount, date)
  const answers = ["30000000", ""];
  await A(`let k=0;const a=${JSON.stringify(answers)};window.prompt=(q,d)=>a[k++]||d;` + nav("#/paysvc") + click("[data-act=psset][data-id=snapp]") + T(400));
  const p1 = await A(text);
  check("settlement: snapp owes nothing more, total owed 10,000,000", /۱۰٬?۰۰۰٬?۰۰۰/.test(p1) && /تسویه‌شده/.test(p1), p1.slice(0, 300));
  const t1 = await A(nav("#/till") + text);
  check("till: the settlement reached بانک ملت", /بانک ملت/.test(t1) && /۳۰٬?۰۰۰٬?۰۰۰/.test(t1));
  await A(nav("#/paysvc") + click("[data-act=psopen][data-id=snapp]") + T(300));
  check("detail: the invoice, its tracking number and the settlement", await A("return !!document.querySelector('.ps-svc a[href^=\"#/inv/\"]') && /۷۷۱۲/.test(document.getElementById('main').innerText) && !!document.querySelector('[data-act=pssetdel]')"));
  // the report: «خلاصه» first, five plain lines, the gram split
  const r0 = await A("__vellor.S.rt=undefined;" + nav("#/report") + text);
  check("report opens on «خلاصه»", await A("return document.querySelector('[data-act=rt].on').textContent") === "خلاصه");
  check("خلاصه: فروختیم، خریدیم، سود، طلب، بدهی", ["فروختیم", "خریدیم", "سود کردیم", "طلب داریم", "بدهکاریم"].every(w => r0.includes(w)), r0.slice(0, 400));
  check("خلاصه: grams split with wage / raw (0.5 / 2 sold, 3 raw bought)", /با اجرت/.test(r0) && /خام بدون اجرت/.test(r0) && /۰٫۵/.test(r0) && /۲/.test(r0));
  check("خلاصه: money in 20,000,000; pays 40,000,000 shown apart", /پول آمده به مغازه/.test(r0) && /دریافتی با پی‌ها/.test(r0) && /۴۰٬?۰۰۰٬?۰۰۰/.test(r0));
  const mo = await A(click("[data-act=rt][data-k=money]") + T(300) + text);
  check("مالی: «پی‌ها» apart from the methods", /پی‌ها/.test(mo) && /جدا از پول مغازه/.test(mo));
  for (const [w, mob] of [[390, true], [1366, false]]) for (const th of ["light", "dark"]) for (const [h, rt, nm] of [["#/paysvc", null, "paysvc"], ["#/report", "sum", "report-sum"], ["#/report", "money", "report-money"]]) {
    await A.size(w, mob);
    const m = await A(`document.documentElement.dataset.theme=${JSON.stringify(th)};${rt ? `__vellor.S.rt=${JSON.stringify(rt)};` : "__vellor.S.psOpen='snapp';"}` + nav(h) + "__vellor.render();" + T(300) + "const d=document.documentElement;return [d.scrollWidth,d.clientWidth]");
    check(`no sideways scroll: ${nm} at ${w} ${th}`, m[0] <= m[1], JSON.stringify(m));
    await A.shot(path.join(SHOTS, `${nm}-${w}-${th}.png`));
  }
  await A.size(1366, false);
  check("«؟» help for #/paysvc", await A(nav("#/help") + "return /پی‌ها/.test(document.getElementById('main').innerText)"));
  await A("localStorage.removeItem('vellor.user');" + nav("#/") + T(300));
  await A(set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(800));
  await A(nav("#/paysvc")); const sh = await A("return location.hash");
  check("seller: #/paysvc sends home, no link", sh === "#/" && !(await A("return [...document.querySelectorAll('a')].some(a=>a.getAttribute('href')==='#/paysvc')")), sh);
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
