// FI phase D «سود و نقدینگی» in a real browser: the owner sees «تحلیل مالی» at 390 and 1366 in light and dark, numbers match
// the party's balance, every open document links to its invoice; a seller is sent home. A stand-in plays GitHub.
// node tests/fi-ui.test.mjs   (Chrome; its own ports 8821 / 8822 / 9371)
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
}).listen(8821);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); const f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8822);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-fid-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9371", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9371/json/version")).json(); } catch {} }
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
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8821/repo')" }, sessionId);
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
const SHOTS = path.join(path.dirname(root), "shots-fi-d");

try {
  const A = await device("http://127.0.0.1:8822");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(nav("#/users") + click("[data-act=uadd][data-r=seller]") + T(200) + set("#uf [name=n]", "دانیال") + set("#uf [name=p]", "1234") + "document.getElementById('uf').requestSubmit();" + T(1200));
  // the same books as tests/fi-d.test.mjs, around today
  const S = await A(`const D=__vellor.DB,J=await import('./js/jalali.js'),t=J.today(),P=100000000,[ms]=J.monthRange(t),[ps]=J.monthRange(ms-1);
    D.save('settings',{id:'accounts',list:[{id:'cash',k:'cash',name:'صندوق نقدی مغازه',open:0},{id:'pos',k:'pos',name:'کارتخوان',open:0},{id:'b1',k:'bank',name:'بانک ملت',open:0}]});
    const X=D.save('products',{code:'G-12',name:'دستبند کارتیه',variants:[{id:'v1',weight:1,open:0}]});
    const s=D.save('parties',{name:'کارگاه طلای نگین',kind:'supplier'}),c=D.save('parties',{name:'مریم احمدی',kind:'retail'}),c2=D.save('parties',{name:'رضا کریمی',kind:'retail'}),z=D.save('parties',{name:'سارا نوری',kind:'retail'});
    D.save('invoices',{no:8001,partyId:s.id,day:t-20,price:P,items:[{dir:'in',mode:'r',qty:1,weight:1,karat:18,wage:5,productId:X.id,variantId:'v1'}]});
    D.save('invoices',{no:8002,partyId:z.id,day:ps+3,pays:[{dir:'in',method:'cash',amount:5000000}]});
    const s1=D.save('invoices',{no:9001,partyId:c.id,day:t-2,price:P,items:[{dir:'out',mode:'r',qty:1,weight:1,karat:18,wage:10,costWage:5,productId:X.id,variantId:'v1'}],pays:[{dir:'in',method:'cash',amount:50000000},{dir:'in',method:'pos',acct:'pos',dep:'b1',amount:30000000}]});
    const s2=D.save('invoices',{no:9002,partyId:c2.id,day:t-1,price:P,discount:1000000,items:[{dir:'out',mode:'r',qty:1,weight:0.5,karat:18,wage:20}]});
    D.save('expenses',{amount:2000000,acct:'cash',day:t-1,cat:'اجاره',note:'اجاره‌ی آذر'});
    D.save('settings',{id:'xfers',list:[{id:'x1',from:'cash',to:'b1',amount:10000000,day:t,note:'واریز به بانک'}]});
    return {s1:s1.id,s2:s2.id}`);
  const p = await A(nav("#/fi/profit") + text);
  check("owner: #/fi/profit opens with this month's profit 17,347,953", /سود و نقدینگی/.test(p) && /۱۷٬?۳۴۷٬?۹۵۳/.test(p), p.slice(0, 300));
  check("net after expenses 15,347,953", /۱۵٬?۳۴۷٬?۹۵۳/.test(p));
  check("«تصمیم مدیر» note on the average price (flag #3)", /تصمیم مدیر/.test(p) && /میانگین ساده/.test(p));
  check("by customer: both customers, sums match", /مریم احمدی/.test(p) && /رضا کریمی/.test(p) && /جمع ردیف‌ها با سود ماه برابر است/.test(p));
  check("drill-down: customer row opens its invoice link", await A(`document.querySelector('.fd-drill summary').click();` + T(100) + `return !!document.querySelector('.fd-drill[open] a[href^="#/inv/"]')`));
  const sp = await A(click("[data-act=fdw][data-k=s]") + T(300) + text);
  check("by supplier: the workshop, the typed line and the discount row; sums match", /کارگاه طلای نگین/.test(sp) && /ردیف دستی/.test(sp) && /تخفیف‌های فاکتور/.test(sp) && /برابر است/.test(sp), sp.slice(0, 500));
  const cs = await A(click("[data-act=fdt][data-k=c]") + T(300) + text);
  check("cash: in 80,000,000, out 2,000,000, transfer apart; balances match the till", /۸۰٬?۰۰۰٬?۰۰۰/.test(cs) && /۲٬?۰۰۰٬?۰۰۰/.test(cs) && /جابه‌جایی داخلی/.test(cs) && /با صفحه‌ی صندوق برابر است/.test(cs), cs.slice(0, 500));
  check("cash: bank closes 40,000,000, cash box 43,000,000", /۴۰٬?۰۰۰٬?۰۰۰/.test(cs) && /۴۳٬?۰۰۰٬?۰۰۰/.test(cs));
  const bp = await A(click("[data-act=fdt][data-k=b]") + T(300) + text);
  check("receivables 92,611,111 vs payables 110,263,158", /۹۲٬?۶۱۱٬?۱۱۱/.test(bp) && /۱۱۰٬?۲۶۳٬?۱۵۸/.test(bp), bp.slice(0, 400));
  await A(click("[data-act=fdt][data-k=p]") + T(200));
  const pm = await A(click("[data-act=fdm][data-k='-1']") + T(300) + text);
  check("previous month: no sales profit", /این ماه فروشی ثبت نشده/.test(pm), pm.slice(0, 200));
  await A(click("[data-act=fdm][data-k='1']") + T(200));
  check("menu: «سود و نقدینگی» link for the owner", await A("return [...document.querySelectorAll('a')].some(a=>a.getAttribute('href')==='#/fi/profit')"));
  for (const [w, mob] of [[390, true], [1366, false]]) for (const th of ["light", "dark"]) for (const [k, nm] of [["p", "profit"], ["c", "cash"], ["b", "position"]]) {
    await A.size(w, mob);
    const m = await A(`document.documentElement.dataset.theme=${JSON.stringify(th)};__vellor.S.fdt=${JSON.stringify(k)};__vellor.S.fdw='c';` + nav("#/fi/profit") + "__vellor.render();" + T(300)
      + "if(__vellor.S.fdt==='p'){const d=document.querySelector('.fd-drill summary');if(d)d.click();}" + T(100)
      + "const d=document.documentElement;return [d.scrollWidth,d.clientWidth]");
    check(`no sideways scroll: ${nm} at ${w} ${th}`, m[0] <= m[1], JSON.stringify(m));
    await A.shot(path.join(SHOTS, `${nm}-${w}-${th}.png`));
  }
  await A.size(1366, false);
  await A("localStorage.removeItem('vellor.user');" + nav("#/") + T(300));
  await A(set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(800));
  await A(nav("#/fi/profit")); const sh = await A("return location.hash"), sv = await A(text);
  check("seller: #/fi/profit sends home, nothing shown", sh === "#/" && !/سود و نقدینگی|تصمیم مدیر/.test(sv), sh);
  check("seller: no «سود و نقدینگی» link", !(await A("return [...document.querySelectorAll('a')].some(a=>a.getAttribute('href')==='#/fi/profit')")));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
