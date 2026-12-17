// v63 Lane B in a real browser (sample data only): #10 a party's page lists every invoice of every kind with a link;
// #11a the owner adds, renames and removes expense categories (product categories stay apart); #11b «فاکتور بزن» on a
// product page opens a new invoice with that product's row filled. 390 px screenshots go to SHOT_DIR.
// node tests/v63-b.test.mjs   (Chrome; its own ports 8861 / 8862 / 9411)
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
}).listen(8861);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8862);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-v63b-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9411", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9411/json/version")).json(); } catch {} }
const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0, answer = ""; const wait = new Map(), errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value || a.description).join(" "));
  if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true, ...(m.params.type === "prompt" ? { promptText: answer } : {}) }, m.sessionId); };
const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
async function device(origin, hash = "", fresh) { // fresh: a browser of its own, like a new computer
  const ctx = fresh ? (await send("Target.createBrowserContext", {})).result.browserContextId : undefined;
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank", ...(ctx ? { browserContextId: ctx } : {}) });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  for (const d of ["Page", "Runtime"]) await send(d + ".enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8861/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  const f = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
  f.size2 = (w, h, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(h, 2600), deviceScaleFactor: w < 500 ? 2 : 1, mobile }, sessionId);
  f.size = (w, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile }, sessionId);
  f.shot = async (file, vp) => { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: !vp }, sessionId); fs.writeFileSync(file, Buffer.from(r.result.data, "base64")); }; return f;
}
const T = ms => `await new Promise(r=>setTimeout(r,${ms}));`;
const set = (sel, v) => `{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const nav = h => `location.hash=${JSON.stringify(h)};` + T(750);
const text = "return document.getElementById('main').innerText";
const SHOTS = process.env.SHOT_DIR || path.join(path.dirname(root), "shots-v63-b"); fs.mkdirSync(SHOTS, { recursive: true });
const shot = async (A, nm) => { const H = await A("const b=document.querySelector('.body')||document.body;return Math.ceil(b.getBoundingClientRect().bottom+scrollY+110)"); await A.size2(390, H, true); await A.shot(path.join(SHOTS, nm + "-390.png"), 1); await A.size(390, true); };

try {
  const A = await device("http://127.0.0.1:8862");
  for (let i = 0; i < 20 && !(await A("return !!document.querySelector('#cn [name=k]')")); i++) await sleep(500);
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  if (process.env.DBG) console.log(await A("return location.href+" | "+document.body.innerText.slice(0,300)"));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A.size(390, true);
  // ---- sample data: two parties, a product with two models, invoices of several kinds ----
  const ids = await A(`const D=__vellor.DB,J=await import('./js/jalali.js'),t=J.today();
    D.save('prices',{day:t,gram:97000000});
    const p2=D.save('products',{code:'R-202',name:'دستبند نمونه',cat:'bracelet',karat:18,wage:12,variants:[{id:'a',size:'۱۷',weight:5,open:0},{id:'b',size:'۱۹',weight:5.6,open:2}]});
    const pr=D.save('products',{code:'R-101',name:'انگشتر نمونه',cat:'ring',karat:18,wage:14,variants:[{id:'v1',size:'۵۲',weight:2.4,open:3},{id:'v2',size:'۵۶',weight:2.9,open:2}]});
    const p=D.save('parties',{name:'مشتری نمونه',kind:'retail'}), o=D.save('parties',{name:'دیگری',kind:'retail'});
    const a=D.save('invoices',{no:5001,partyId:p.id,day:t-5,price:97000000,items:[{dir:'out',mode:'r',qty:1,weight:2.4,karat:18,wage:14,productId:pr.id,variantId:'v1'}],pays:[]});
    const b=D.save('invoices',{no:5002,partyId:p.id,day:t-2,price:97000000,items:[],pays:[{dir:'in',method:'cash',amount:5000000},{dir:'out',method:'cash',amount:5000000}]});
    const c=D.save('invoices',{no:5003,partyId:p.id,day:t,price:97000000,items:[],fx:[{dir:'in',cur:'usd',n:100},{dir:'out',cur:'usd',n:100}],pays:[]});
    D.save('invoices',{no:5004,partyId:o.id,day:t,price:97000000,items:[],pays:[{dir:'in',method:'cash',amount:1000}]});
    D.save('expenses',{amount:3000000,acct:'cash',day:t,cat:'ads',note:'نمونه'});
    return {p:p.id,pr:pr.id,p2:p2.id,a:a.id,b:b.id,c:c.id}`);

  // #10 every invoice of the party, newest first, each a link to it
  const pv = await A(nav("#/party/" + ids.p) + "const s=document.querySelector('.pinvs');return s&&{n:s.querySelectorAll('a.row').length,h:[...s.querySelectorAll('a.row')].map(a=>a.getAttribute('href')),t:s.innerText}");
  check("#10 party page: a «فاکتورها» card with all 3 of its invoices", pv && pv.n === 3 && /فاکتورها/.test(pv.t), JSON.stringify(pv));
  check("#10 newest first, each links to its invoice", pv && pv.h.join() === ["#/inv/" + ids.c, "#/inv/" + ids.b, "#/inv/" + ids.a].join(), JSON.stringify(pv && pv.h));
  check("#10 the other party's invoice is not there", pv && !/۵۰۰۴/.test(pv.t));
  check("#10 settled and currency-only invoices are listed even though the ledger has no row for them", pv && /۵۰۰۲/.test(pv.t) && /۵۰۰۳/.test(pv.t));
  await shot(A, "party");
  const link = await A(`document.querySelector('.pinvs a.row').click();` + T(800) + "return location.hash");
  check("#10 tapping a row opens that invoice", link === "#/inv/" + ids.c, link);

  // #11b «فاکتور بزن» on the product page
  const bt = await A(nav("#/product/" + ids.pr) + "const a=document.querySelector('.prq a.btn.pri');return a&&a.innerText.trim()==='فاکتور بزن'&&a.getAttribute('href')");
  check("#11b product page has «فاکتور بزن» → new invoice with this product's first model in stock", bt === "#/inv/new?product=" + ids.pr + "&variant=v1", bt);
  const rows = await A("return [...document.querySelectorAll('.models .row a.btn')].map(a=>a.innerText.trim()+' '+a.getAttribute('href'))");
  check("#11b each model row has its own «فاکتور بزن» with that model", rows.join() === ["فاکتور بزن #/inv/new?product=" + ids.pr + "&variant=v1", "فاکتور بزن #/inv/new?product=" + ids.pr + "&variant=v2"].join(), JSON.stringify(rows));
  const b2 = await A(nav("#/product/" + ids.p2) + "return document.querySelector('.prq a.btn.pri').getAttribute('href')");
  check("#11b when the first model is out of stock the main button takes the next one in stock", b2 === "#/inv/new?product=" + ids.p2 + "&variant=b", b2);
  const r2 = await A("document.querySelectorAll('.models .row a.btn')[1].click();" + T(1000) + "const r=document.querySelector('[data-s=sale][name=prod]');return {v:r&&r.value,w:(document.querySelector('[data-s=sale][name=weight]')||{}).value}");
  check("#11b a model row's button opens the invoice with that model", r2.v === ids.p2 + "|b" && /۵[٫.]?۶|5\.6/.test(r2.w || ""), JSON.stringify(r2));
  await A(nav("#/product/" + ids.pr));
  await shot(A, "product");
  const f1 = await A(`document.querySelector('.prq a.btn.pri').click();` + T(1000)
    + "const r=[...document.querySelectorAll('[data-s=sale][name=prod]')];return {n:r.length,v:r[0]&&r[0].value,d:(document.querySelector('[data-s=sale][name=desc]')||{}).value,w:(document.querySelector('[data-s=sale][name=weight]')||{}).value}");
  check("#11b the new invoice opens with one sale row of that product (first model)", f1.n === 1 && f1.v === ids.pr + "|v1" && /انگشتر نمونه/.test(f1.d || "") && /۲[٫.]?۴|2\.4/.test(f1.w || ""), JSON.stringify(f1));
  await shot(A, "invoice-from-product");
  const f2 = await A(nav("#/inv/new?product=" + ids.pr + "&variant=v2") + "const r=document.querySelector('[data-s=sale][name=prod]');return {v:r&&r.value,w:(document.querySelector('[data-s=sale][name=weight]')||{}).value}");
  check("#11b a model in the link fills that model", f2.v === ids.pr + "|v2" && /۲[٫.]?۹|2\.9/.test(f2.w || ""), JSON.stringify(f2));
  const f3 = await A(nav("#/inv/new?party=" + ids.p) + "const r=document.querySelector('[data-s=sale][name=prod]');return r?r.value:'none'");
  check("#11b a plain new invoice still starts with an empty row", f3 === "" || f3 === "none", f3);
  const f4 = await A(nav("#/inv/new?product=nope") + "const r=document.querySelector('[data-s=sale][name=prod]');return r?r.value:'none'");
  check("#11b an unknown product id gives a normal empty invoice", f4 === "" || f4 === "none", f4);

  // #11a expense categories: add, rename, remove
  const ex = await A(nav("#/expenses") + "const a=[...document.querySelectorAll('a.btn')].find(x=>x.innerText.trim()==='دسته‌ها');return a&&a.getAttribute('href')");
  check("#11a expenses page links to its categories", ex === "#/xcats", ex);
  const x0 = await A(nav("#/xcats") + text);
  check("#11a starts with the old expense categories", /اجاره/.test(x0) && /تبلیغات/.test(x0) && /دسته‌های هزینه/.test(await A("return document.title+' '+document.body.innerText")), x0.slice(0, 200));
  await A(set("#catf [name=n]", "پذیرایی") + "document.getElementById('catf').requestSubmit();" + T(700));
  answer = "اجاره‌ی مغازه";
  await A("[...document.querySelectorAll('[data-act=catren]')].find(b=>b.closest('.row').innerText.includes('اجاره')).click();" + T(700));
  await A("[...document.querySelectorAll('[data-act=catdel]')].find(b=>b.closest('.row').innerText.includes('تبلیغات')).click();" + T(700));
  const x1 = await A(text);
  check("#11a added «پذیرایی», renamed «اجاره», removed «تبلیغات»", /پذیرایی/.test(x1) && /اجاره‌ی مغازه/.test(x1) && !/تبلیغات/.test(x1), x1.slice(0, 300));
  await shot(A, "expense-categories");
  const opts = await A(nav("#/expense/new") + "return [...document.querySelectorAll('#xf [name=cat] option')].map(o=>o.textContent)");
  check("#11a the expense form offers the new list", opts.includes("پذیرایی") && opts.includes("اجاره‌ی مغازه") && !opts.includes("تبلیغات") && !opts.includes("اجاره"), JSON.stringify(opts));
  const xl = await A(nav("#/expenses") + text);
  check("#11a an old expense of a removed category keeps its name", /تبلیغات/.test(xl), xl.slice(0, 300));
  await shot(A, "expenses");
  const eid = await A("return __vellor.DB.all('expenses')[0].id");
  const eo = await A(nav("#/expense/" + eid) + "const s=document.querySelector('#xf [name=cat]');return {v:s.value,t:s.selectedOptions[0].textContent}");
  check("#11a editing that old expense keeps its removed category selected", eo.v === "ads" && eo.t === "تبلیغات", JSON.stringify(eo));
  const pc = await A(nav("#/cats") + text);
  check("#11a product categories are a list of their own", /النگو/.test(pc) && !/پذیرایی/.test(pc), pc.slice(0, 200));
  await A(set("#catf [name=n]", "تبلیغات") + "document.getElementById('catf').requestSubmit();" + T(500) + nav("#/xcats"));
  await A(set("#catf [name=n]", "تبلیغات") + "document.getElementById('catf').requestSubmit();" + T(700));
  const back = await A("return (__vellor.DB.get('settings','xcats').list.filter(c=>c.name==='تبلیغات'))");
  check("#11a making a removed category again brings the same one back", back.length === 1 && back[0].k === "ads" && !back[0].off, JSON.stringify(back));
  // at the top only the page's own buttons must be clear (a list may pass under the + while scrolling); at the end, everything
  const FAB = sel => `const SEL=${JSON.stringify(sel)};const f=document.querySelector('.fab');const fr=f&&getComputedStyle(f).display!=='none'?f.getBoundingClientRect():null;
    const hit=fr?[...document.querySelectorAll(SEL)].filter(e=>!e.classList.contains('fab')&&!e.closest('.side')).filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.bottom>fr.top&&r.top<fr.bottom&&r.right>fr.left&&r.left<fr.right}).map(e=>e.innerText.trim().slice(0,20)):[];
    const d=document.documentElement;return {hit,side:d.scrollWidth>d.clientWidth}`;
  for (const [w, h, mob] of [[390, 844, true], [1440, 900, false]]) {
    await A.size2(w, h, mob);
    for (const [hh, nm] of [["#/product/" + ids.pr, "product"], ["#/party/" + ids.p, "party"]]) {
      await A(nav(hh) + "__vellor.render();" + T(700));
      for (const pos of ["top", "end"]) {
        const r = await A((pos === "end" ? "scrollTo(0,document.documentElement.scrollHeight);" : "scrollTo(0,0);") + T(300) + FAB(pos === "end" ? "#main a.btn,#main button,#main a.row" : ".quick a.btn,.quick button"));
        check(`${nm} at ${w}×${h} (${pos}): the floating + covers no button, no sideways scroll`, !r.hit.length && !r.side, JSON.stringify(r));
      }
      if (w === 1440) await A.shot(path.join(SHOTS, `${nm}-1440.png`), 1);
    }
  }
  await A.size(390, true);
  check("«؟» help: #/xcats has its own help", await A("const H=await import('./js/help.js?v=4');return H.helpKey('#/xcats')==='xcats'&&!!H.HELP.xcats"));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message + " | page errors: " + errors.join(" | ")); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
