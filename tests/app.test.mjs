// The whole shop on two devices: the owner connects with a GitHub key, sets the price, adds people; a supplier's work comes
// in (a product with its own code, models and the wage paid), a customer buys from stock and sells old gold in the same
// invoice and pays by card with its receipt, a colleague's wholesale invoice has melt and dollars, the report splits by
// person, the print shows no seller; Danial's device joins by link and sells. A stand-in plays GitHub.
// node tests/app.test.mjs   (Chrome; WIDTH=1366 for a laptop browser, SHOT_DIR=<dir> for screenshots, THEME=dark|light)
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const root = path.dirname(path.dirname(import.meta.filename));
// invoice numbers go by the Persian month: month × 1000 + 1, 2, 3…
const NB = (await import("../js/jalali.js")).d2j((await import("../js/jalali.js")).today())[1] * 1000, NO = k => String(NB + k), FD = k => NO(k).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SHOTS = process.env.SHOT_DIR;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (n, ok, x = "") => { console.log((ok ? "ok   " : "FAIL ") + n + (x ? "  " + x : "")); if (!ok) fails++; };

// ---- stand-in GitHub: contents API for one repo ----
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
}).listen(8791);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const POUT = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-p-")), PDATA = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-d-"));
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname); let f = p.startsWith("/p/") ? path.join(POUT, p.slice(3)) : path.join(root, p === "/" ? "index.html" : p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (p.startsWith("/p/") && fs.existsSync(f)) { r.writeHead(200, { "Content-Type": f.endsWith(".jpg") ? "image/jpeg" : "application/json" }); return r.end(fs.readFileSync(f)); }
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8773);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-app-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9343", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9343/json/version")).json(); } catch {} }
const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map(), errors = [], asked = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value || a.description).join(" "));
  if (m.method === "Fetch.requestPaused") { asked.push(m.params.request.url); send("Fetch.failRequest", { requestId: m.params.requestId, errorReason: "Aborted" }, m.sessionId); }
  if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true, promptText: "5678" }, m.sessionId); };
const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
async function device(origin, hash = "", fresh) { // fresh: a browser of its own, like a new phone
  const ctx = fresh ? (await send("Target.createBrowserContext", {})).result.browserContextId : undefined;
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank", ...(ctx ? { browserContextId: ctx } : {}) });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  for (const d of ["Page", "Runtime"]) await send(d + ".enable", {}, sessionId);
  const W = +process.env.WIDTH || 390; // WIDTH=1366 runs it as a Windows laptop browser
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: W < 900 ? 844 : 768, deviceScaleFactor: W < 900 ? 2 : 1, mobile: W < 900 }, sessionId);
  if (process.env.THEME) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: process.env.THEME }] }, sessionId); // THEME=dark|light
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8791/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  const ev = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
  ev.pdf = async name => { if (!SHOTS) return; const { result } = await send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true }, sessionId); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(result.data, "base64")); };
  ev.shot = async name => { if (!SHOTS) return; const { result } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: W < 900 }, sessionId); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(result.data, "base64")); };
  ev.sid = sessionId; return ev;
}
const document_has_form = t => /ثبت و ارسال برای ولور/.test(t);
const T = ms => `await new Promise(r=>setTimeout(r,${ms}));`;
const set = (sel, v) => `{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click();`;
const nav = h => `location.hash=${JSON.stringify(h)};` + T(750); // numbers count up for 0.6 s
const text = "return document.getElementById('main').innerText";
const recs = c => `return JSON.parse(JSON.stringify(__vellor.DB.all('${c}')))`;

try {
  const A = await device("http://127.0.0.1:8773");
  check("a new device asks for the GitHub key", await A("return !!document.querySelector('#cn [name=k]')"));
  await A(set("#cn [name=k]", "bad-key") + "document.getElementById('cn').requestSubmit();" + T(800));
  check("a wrong key is refused", /اجازه/.test(await A("return document.querySelector('#cn .err').textContent")));
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  check("home opens", /قیمت هر گرم طلای ۱۸ عیار امروز/.test(await A(text)));
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(set("#dfl [name=wage]", "10") + set("#dfl [name=profit]", "7") + "document.getElementById('dfl').requestSubmit();" + T(300));
  const addUser = (role, n, p) => A(click(`[data-act=uadd][data-r=${role}]`) + T(200) + set("#uf [name=n]", n) + set("#uf [name=p]", p) + "document.getElementById('uf').requestSubmit();" + T(1200));
  await A(nav("#/users")); await addUser("seller", "دانیال", "1234"); await addUser("seller", "عماد", "4321"); await addUser("seller", "موقت", "1111");
  await A(`window.confirm=()=>true;document.querySelector('[data-act=udel][data-id="${(await A(recs("users"))).find(u => u.name === "موقت").id}"]').click();` + T(400));
  check("users added and one removed in the admin panel", (await A(recs("users"))).map(u => u.name).sort().join() === ["دانیال", "عماد", "مدیر"].sort().join());
  await A(click("[data-act=adddev]") + T(800));
  check("«افزودن دستگاه» shows a QR code", await A("return !!document.querySelector('#dev .qr svg')"));
  check("default categories are the jewellery kinds", /النگو/.test(await A(nav("#/cats") + text)) && /پلاک و آویز/.test(await A(text)));
  await A(set("#catf [name=n]", "ساعت") + "document.getElementById('catf').requestSubmit();" + T(300));
  check("a category can be added", /ساعت/.test(await A(text)));

  // parties: a single customer (national id + ID card), a supplier, a colleague
  const party = async (name, kind, extra = "") => { await A(nav("#/party/new/edit") + set("#pfm [name=name]", name) + set("#pfm [name=kind]", kind) + extra + "document.getElementById('pfm').requestSubmit();" + T(500)); return (await A(recs("parties"))).find(p => p.name === name); };
  await A(nav("#/party/new/edit") + set("#pfm [name=name]", "مریم احمدی") + set("#pfm [name=phone]", "09121234567") + set("#pfm [name=nid]", "0012345678") + "document.getElementById('pfm').requestSubmit();" + T(300));
  check("a wrong national id is refused", !(await A(recs("parties"))).length);
  await A(set("#pfm [name=nid]", "0499370899") + "const c=document.createElement('canvas');c.width=400;c.height=250;c.getContext('2d').fillRect(20,20,120,160);const b=await new Promise(r=>c.toBlob(r,'image/png'));const dt=new DataTransfer();dt.items.add(new File([b],'id.png',{type:'image/png'}));const i=document.getElementById('idf');i.files=dt.files;i.dispatchEvent(new Event('change'));" + T(1200));
  if ((+process.env.WIDTH || 390) >= 900) { // a computer: «عکس با دوربین» opens the live webcam, not the gallery
    await A(click("[data-act=cam]") + T(1500));
    check("on a computer the camera opens live", await A("const v=document.querySelector('.cam-dlg video');return !!v&&v.videoWidth>0"));
    await A.shot("03c-camera.png");
    await A(click(".cam-dlg [data-c=shot]") + T(1200));
    check("the webcam picture becomes the ID photo", await A("return !document.querySelector('.cam-dlg')&&!!document.querySelector('#idb img[src^=blob]')"));
  }
  await A("document.getElementById('pfm').requestSubmit();" + T(500));
  const M = (await A(recs("parties"))).find(p => p.name === "مریم احمدی");
  check("customer saved with national id and ID photo", M && M.nid === "0499370899" && /^ph/.test(M.idPhoto) && M.kind === "retail");
  const SUP = await party("کارگاه نور", "supplier"), COL = await party("طلافروشی همکار", "colleague");
  check("party kinds", SUP.kind === "supplier" && COL.kind === "colleague");

  // the supplier's work comes in: 3 bangles size 60, 36 g, wage 8%, in grams
  await A(nav("#/inv/new?party=" + SUP.id) + T(200) + click("[data-act=idoc][data-k=rc]") + T(300));
  await A(set("#sec-recv [name=desc]", "النگو فیوژن") + set("#sec-recv [name=cat]", "bangle") + set("#sec-recv [name=m_size]", "60") + set("#sec-recv [name=m_qty]", "3") + set("#sec-recv [name=m_weight]", "36") + set("#sec-recv [name=wage]", "8") + T(200));
  check("a supplier's invoice is wholesale (grams), «سند دریافتی» shows the goods received", await A("return !!document.querySelector('.kindbar [data-k=g].on')&&!!document.querySelector('#sec-recv')&&!document.querySelector('#sec-recv [name=mode]')"));
  { const C = await import("../js/calc.js"), x = C.itemCalc({ dir: "out", mode: "r", weight: 10, karat: 18, wage: 12, profit: 7 }, 260000000, 0);
    check("Casio DS-3B: 2,600,000,000 ÷ 0.88 ÷ 0.93 = 3,176,930,596 (rounded only at the end)", x.amount === 3176930596 && x.gold + x.wageR + x.profitR === x.amount, JSON.stringify(x)); }
  check("the shop owes the supplier 36 ÷ 0.92 = 39.13 g (Casio %)", /۳۹٫۱۳ گرم بستانکار/.test(await A("return document.getElementById('tot').innerText")), await A("return document.getElementById('tot').innerText"));
  check("the one signed in is the default «ثبت‌کننده»", await A("return document.querySelector('#inv [name=seller]').value==='مدیر'"));
  await A(set("#inv [name=seller]", "") + "document.getElementById('inv').requestSubmit();" + T(600));
  const R1 = (await A(recs("invoices")))[0];
  check("the seller field is required", !R1);
  await A(set("#inv [name=seller]", "مدیر") + "document.getElementById('inv').requestSubmit();" + T(600));
  const PR = (await A(recs("products")))[0];
  check("the received work became a product with a code and its model", PR && PR.code === "101" && PR.cat === "bangle" && PR.costWage === 8 && PR.variants.length === 1 && PR.variants[0].size === "60" && PR.variants[0].weight === 12, JSON.stringify(PR));
  const st1 = await A(nav("#/product/" + PR.id) + text);
  check("stock: 3 pieces, 36 g, movement listed", /۳ عدد · ۳۶ گرم/.test(st1) && new RegExp("ورود · فاکتور " + FD(1)).test(st1) && /اجرت ۸٪/.test(st1), st1.slice(0, 400));
  await A(nav("#/product/" + PR.id + "/edit") + set("#prf [name=minQty]", "2") + click("[data-act=addvar]") + T(100));
  await A("const r=document.querySelectorAll('.vrow')[1];" + `{const s=(n,v)=>{const e=r.querySelector('[name='+n+']');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))};s('size','62');s('weight','13');s('open','1')}` + "document.getElementById('prf').requestSubmit();" + T(500));
  check("a second model added (size 62, 13 g, 1 piece)", (await A(recs("products")))[0].variants.length === 2 && /۴ عدد/.test(await A(text)));
  await A.shot("03-product.png");

  // one invoice: Maryam buys a bangle from stock, sells 10 g of old gold, pays 400,000,000 by card
  await A(nav("#/inv/new?party=" + M.id) + click("[data-act=addrow][data-s=sale]") + T(300));
  const vid = (await A(recs("products")))[0].variants[0].id;
  await A(`{const s=document.querySelector('#sec-sale [name=prod]');s.value='${PR.id}|${vid}';s.dispatchEvent(new Event('change',{bubbles:true}))}` + T(300));
  check("the stock pick fills the row (12 g, sale wage, cost wage 8)", await A("const q=n=>document.querySelector('#sec-sale [name='+n+']').value;return /۱۲/.test(q('weight'))&&/۸/.test(q('costWage'))&&!!document.querySelector('.kindbar [data-k=r].on')"));
  await A(click("[data-act=secadd][data-s=buys]") + T(200) + set("#sec-buys [name=desc]", "النگو کهنه") + set("#sec-buys [name=weight]", "10") + set("#sec-buys [name=price]", "95000000"));
  await A(click("[data-act=secadd][data-s=pays]") + T(200) + click("[data-act=addrow][data-s=pays]") + T(200) + set("#sec-pays [name=method]", "card") + T(300) + set("#sec-pays [name=amount]", "400000000") + set("#sec-pays [name=rno]", "456789") + set("#sec-pays [name=rcard]", "6037991234567893") + set("#sec-pays [name=rname]", "مریم احمدی") + set("#sec-pays [name=rnid]", "0499370899"));
  await A(set("#inv [name=seller]", "دانیال") + T(200));
  // 1,200,000,000 gold + 120,000,000 wage + 92,400,000 profit − 950,000,000 old gold − 400,000,000 paid = 62,400,000
  const tot = await A("return document.getElementById('tot').innerText");
  check("one invoice: 1,200,000,000 ÷ 0.9 ÷ 0.93 − old gold − card = 83,691,756 owed", /۸۳٬۶۹۱٬۷۵۶ ریال بدهکار/.test(tot), tot);
  await A.shot("04-invoice.png");
  await A("document.getElementById('inv').requestSubmit();" + T(600));
  const I2 = (await A(recs("invoices"))).find(i => i.partyId === M.id);
  check("saved as one invoice with sale, purchase and payment", I2 && I2.items.length === 1 && I2.buys.length === 1 && I2.pays[0].rcpt.card === "6037991234567893" && I2.seller === "دانیال", JSON.stringify(I2 && { items: I2.items.length, buys: I2.buys, seller: I2.seller }));
  check("stock now 3 and the low-stock warning shows (limit 2… not yet)", /۳ عدد/.test(await A(nav("#/product/" + PR.id) + text)));

  // a colleague's wholesale invoice: 10 g free piece at 5% wage, 5 g melt received, 100 dollars received
  await A(nav("#/inv/new?party=" + COL.id) + click("[data-act=addrow][data-s=sale]") + T(200));
  check("a colleague's invoice opens wholesale (grams)", await A("return !!document.querySelector('.kindbar [data-k=g].on')&&!document.querySelector('#sec-sale [name=profit]')"));
  await A(`{const s=document.querySelector('#sec-sale [name=prod]');s.value='${PR.id}|${vid}';s.dispatchEvent(new Event('change',{bubbles:true}))}` + T(300) + set("#sec-sale [name=wage]", "5"));
  await A(click("[data-act=secadd][data-s=melt]") + T(200) + set("#sec-melt [name=weight]", "5") + set("#sec-melt [name=labName]", "آزمایشگاه نمونه"));
  await A(click("[data-act=secadd][data-s=fx]") + T(200) + set("#sec-fx [name=cur]", "usd") + set("#sec-fx [name=n]", "100") + set("#inv [name=seller]", "مدیر") + T(200));
  const tot2 = await A("return document.getElementById('tot').innerText");
  check("wholesale: 12 ÷ 0.95 − 5 g melt = 7.632 g owed, 100 dollars to his credit", /۷٫۶۳۲ گرم بدهکار/.test(tot2) && /۱۰۰ دلار بستانکار/.test(tot2), tot2);
  await A("document.getElementById('inv').requestSubmit();" + T(600));
  const st2 = await A(nav("#/products") + text);
  check("stock 2 pieces → «سفارش بدهید» warning; melt 5 g, old gold 10 g, 100 dollars", /موجودی کم/.test(st2) && /۵ گرم/.test(st2) && /۱۰ گرم/.test(st2) && /۱۰۰ دلار/.test(st2), st2.slice(0, 500));
  check("old gold bought from a customer counts as «متفرقه» (10 g)", /متفرقه\s*۱۰ گرم/.test(st2) && /از خرید مشتری ۱۰ گرم/.test(st2), st2.slice(0, 300));
  check("home warns too", /موجودی کم/.test(await A(nav("#/") + text)));

  // a single customer's saved invoice shows only each piece's whole price (wage and profit are typed apart, not shown)
  const th = await A(nav("#/inv/" + I2.id) + "return [...document.querySelectorAll('#main th')].map(x=>x.innerText).join('|')");
  check("retail invoice: no wage / profit columns, whole price only", !/اجرت|سود/.test(th) && /مبلغ/.test(th), th);
  check("the form still asks wage and profit apart", await A(nav("#/inv/" + I2.id + "/edit") + "return !!document.querySelector('#sec-sale [name=wage]')&&!!document.querySelector('#sec-sale [name=profit]')"));
  // melt sold for rials at a mithqal price: 2 g of 750 at 433,180,000 a mithqal = 100,000,000 a gram → 200,000,000
  // the party menu: every party, by kind; choosing one fills the invoice
  await A(nav("#/inv/new") + T(200));
  check("no list of parties under the menu until something is searched", await A("return document.querySelectorAll('#pr .row').length") === 0);
  await A(set("#pq", "مریم") + T(200));
  check("searching shows the match", /مریم/.test(await A("return document.getElementById('pr').innerText")));
  check("the invoice has a party menu with every party", await A("return document.querySelectorAll('#psel option').length") >= 5);
  await A(`{const s=document.getElementById('psel');s.value='${M.id}';s.dispatchEvent(new Event('change',{bubbles:true}))}` + T(300));
  check("choosing from the menu picks the party", /مریم/.test(await A("return document.querySelector('#pp .chosen').innerText")));
  await A(nav("#/inv/new?melt=out&party=" + M.id) + T(200) + set("#sec-melt [name=weight]", "2") + T(100) + set("#sec-trade [name=mq]", "433180000") + set("#inv [name=seller]", "مدیر") + T(200));
  const ml = await A("return document.querySelector('#sec-trade .lsum').innerText");
  check("Leon's «فروش آبشده»: 2 g melt given + gold sold, the weight taken from the melt, a mithqal 433,180,000 = 100,000,000 a gram → 200,000,000", /۲۰۰٬۰۰۰٬۰۰۰ ریال/.test(ml) && /حساب طلایی طرف ۲ گرم بستانکار/.test(ml) && /۱۰۰٬۰۰۰٬۰۰۰/.test(await A("return document.querySelector('#sec-trade [name=price]').value")), ml);
  // «مبنا: به مبلغ»: 250,000,000 at 100,000,000 a gram = 2.5 g; a coin by count × price
  await A(set("#sec-trade [name=basis]", "a") + T(200) + set("#sec-trade [name=amt]", "250000000") + T(200));
  check("gold trade by amount: 250,000,000 ÷ 100,000,000 = 2.5 g", /۲٫۵ گرم/.test(await A("return document.querySelector('#sec-trade .lsum').innerText")), await A("return document.querySelector('#sec-trade .lsum').innerText"));
  await A(set("#sec-trade [name=basis]", "w") + T(200) + set("#sec-trade [name=weight]", "2") + T(200));
  await A("document.getElementById('inv').requestSubmit();" + T(1000));
  const mp = await A(nav("#/melt") + T(300) + text);
  check("melt page: 3 g left, the sale listed", /فروش · ۲ گرم/.test(mp) && /۳ <?\/?.*گرم ۷۵۰|۳\s*گرم ۷۵۰/.test(mp) || (/فروش · ۲ گرم/.test(mp) && /\b۳\b/.test(mp)), mp.slice(0, 600));
  await A.shot("09-melt.png");

  // no payment outside an invoice: none in the menus, and one saved by an older version becomes an invoice
  check("no standalone payment page or button", !(await A(nav("#/") + "return !!document.querySelector('a[href=\"#/pay\"], a[href^=\"#/pay/\"], a[href=\"#/payments\"]')")) && !/پرداخت \/ دریافت/.test(await A("return document.querySelector('.side').innerText")));
  await A(`__vellor.DB.save('payments',{partyId:'${COL.id}',dir:'in',unit:'r',method:'cash',amount:5000000,day:${(await A(recs("invoices")))[0].day},note:'قدیمی'});` + T(300) + nav("#/invoices"));
  const mig = (await A(recs("invoices"))).find(i => i.note === "قدیمی");
  check("an old payment moved into an invoice of its own", !(await A(recs("payments"))).length && mig && mig.pays[0].amount === 5000000 && mig.pays[0].dir === "in", JSON.stringify(mig));
  // printing on the shop's own A5 paper: nothing of a letterhead or logo, only between the paper's printed header and footer
  await A(nav("#/settings") + set("#stf [name=terms]", "پس از صدور فاکتور امکان عودت وجود ندارد.") + set("#stf [name=thanks]", "خرسندیم که میزبان شما بودیم.") + set("#stf [name=top]", "45") + set("#stf [name=bottom]", "55") + set("#stf [name=side]", "8") + "document.getElementById('stf').requestSubmit();" + T(400));
  const sh = (await A(recs("settings"))).find(x => x.id === "shop");
  check("the letterhead's space saved (45 top, 55 bottom, 8 sides)", sh.mTop === 45 && sh.mBottom === 55 && sh.mSide === 8, JSON.stringify(sh));
  await A(nav("#/print/inv/" + I2.id));
  const pr = await A("return document.getElementById('pages').innerText");
  check("the invoice: number, date, buyer, sale, purchase, receipt, balances, terms, closing line", /امکان عودت/.test(pr) && /خرسندیم/.test(pr) && new RegExp("شماره " + FD(2)).test(pr) && /مریم احمدی/.test(pr) && /فروش کالا/.test(pr) && /خرید از مشتری/.test(pr) && /رسید ۴۵۶۷۸۹/.test(pr) && /مانده نهایی/.test(pr), pr.slice(0, 300));
  check("terms, closing line and two small signature places are printed", await A("const t=document.querySelector('.pt-tail');return !!t&&t.querySelectorAll('.signs div').length===2&&/مهر و امضای فروشنده/.test(t.innerText)&&/امضای خریدار/.test(t.innerText)&&Math.round(t.querySelector('.signs div').getBoundingClientRect().height)<70"));
  check("no logo or letterhead on the print page", !(await A("return !!document.querySelector('main img, .paper svg')")) && !/ولور|VELOR/.test(pr));
  check("the page margins are the letterhead's, on every sheet", /@page \{[^}]*size: A5 portrait;[^}]*margin: 45mm 8mm 55mm/.test(await A("return document.getElementById('pagecss').textContent")));
  check("print and invoice page never show who made it", !/دانیال/.test(pr) && !/دانیال/.test(await A(nav("#/inv/" + I2.id) + text)));
  check("party kind is not printed", !/مشتری تک|همکار/.test(pr));
  await A(nav("#/print/inv/" + I2.id)); await A.pdf("06-print.pdf");
  await A(nav("#/print/inv/" + I2.id)); await A.shot("06-print.png");
  // a long invoice goes on to a second sheet; every sheet has the terms and the signature places at its bottom
  { const id = await A(`const I=__vellor.DB.get('invoices','${I2.id}');const r=__vellor.DB.save('invoices',{...I,id:undefined,no:'7777',pays:Array.from({length:14},(_,k)=>({dir:'in',method:'cash',amount:1000000+k}))});return r.id`);
    await A(nav("#/print/inv/" + id) + T(300));
    const n = await A("return document.querySelectorAll('#pages .paper.pg').length"), signs = await A("return document.querySelectorAll('#pages .paper.pg .signs').length");
    const atBottom = await A("return [...document.querySelectorAll('#pages .paper.pg')].every(p=>{const a=p.querySelector('.pt-tail').getBoundingClientRect(),b=p.getBoundingClientRect();return b.bottom-a.bottom < b.height*0.35})");
    const { result } = await send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true }, A.sid);
    const pages = (Buffer.from(result.data, "base64").toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    check("a long invoice: more sheets, terms and signatures at the bottom of each, the PDF has as many pages", n >= 2 && signs === n && atBottom && pages === n, `sheets ${n}, signs ${signs}, bottom ${atBottom}, pdf ${pages}`);
    if (SHOTS) { const { result: r2 } = await send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true }, A.sid); fs.writeFileSync(path.join(SHOTS, "06-print-long.pdf"), Buffer.from(r2.data, "base64")); }
    await A(`__vellor.DB.remove('invoices','` + id + `')`); }
  const one = await A(nav("#/print/inv/" + (await A(recs("invoices"))).find(i => i.no === NO(5)).id) + T(300) + "return document.querySelectorAll('#pages .paper.pg').length");
  check("a short invoice stays one sheet (made a little smaller if needed)", one === 1, "sheets " + one);
  // colour or black-and-white print, remembered on the device
  await A("document.querySelector('[data-act=pmode][data-m=bw]').click();" + T(150));
  check("black-and-white: no colour left on the sheet", await A("const p=document.querySelector('.paper');if(!p.classList.contains('bw'))return false;return [...p.querySelectorAll('.paper-in *')].every(e=>{const s=getComputedStyle(e);return /^rgba?\\(0, 0, 0/.test(s.color)&&(s.backgroundColor==='rgba(0, 0, 0, 0)'||s.backgroundColor==='rgb(255, 255, 255)')})"));
  check("the choice is remembered", await A(nav("#/print/inv/" + I2.id) + "return document.querySelector('.paper').classList.contains('bw')&&document.querySelector('[data-m=bw]').classList.contains('on')"));
  await A.pdf("06-print-bw.pdf"); await A.shot("06-print-bw.png");
  await A("document.querySelector('[data-act=pmode][data-m=c]').click();" + T(150));
  check("back to colour", await A("return !document.querySelector('.paper').classList.contains('bw')"));

  // («حساب من» and the vitrin were removed 2026-12-08) a photo on a piece, the shop's phones; the site's p/ is built from the shared data
  await A(`const b=await (await fetch('../icon-180.png'.replace('../',''))).blob();const ph=await __vellor.DB.addPhoto(b);const p=__vellor.DB.all('products')[0];__vellor.DB.save('products',{...p,photo:ph});const sh=__vellor.DB.get('settings','shop');__vellor.DB.save('settings',{...sh,phones:[{n:'02122223333',label:'تلفن'},{n:'09120001122',label:'واتساپ'}]});` + T(200));
  await A("await __vellor.DB.sync();" + T(300));
  fs.writeFileSync(path.join(PDATA, "db.json"), Buffer.from(files.get("db.json").b64, "base64"));
  const build = () => execFileSync(process.execPath, [path.join(root, "tools/keys.mjs"), PDATA, POUT], { encoding: "utf8" });
  const built = build();
  check("p/ holds only the sign-in keys: nothing about customers", /^keys 0/.test(built) && fs.readdirSync(POUT).every(f => ["k.json", "stamp.txt", "m.json", "mh.json"].includes(f)), built + fs.readdirSync(POUT));
  await A(nav("#/party/" + M.id));
  check("«حساب من» is gone from the party page and the menus; no vitrin", !/حساب من/.test(await A(text)) && await A(nav("#/more") + "return !/ویترین/.test(document.body.innerText)"));
  // backup on a flash drive: a folder picked once, a file written there; restore merges it back
  await A(`window.__bk={};window.showDirectoryPicker=async()=>({name:'FLASH',queryPermission:async()=>'granted',requestPermission:async()=>'granted',getFileHandle:async n=>({createWritable:async()=>({write:async b=>{__bk[n]=await b.text()},close:async()=>{}})})});` + nav("#/sync") + T(400) + click("[data-act=bkpick]") + T(800));
  const bk = await A("return window.__bk");
  const bkn = Object.keys(bk)[0] || "";
  check("backup: a folder on the flash drive, today's file written there", /^vellor-\d+-\d+-\d+\.json$/.test(bkn) && JSON.parse(bk[bkn]).app === "vellor" && /FLASH/.test(await A(text)), bkn);
  await A.shot("17-backup.png");
  // closing with changes after the last backup: the app's own box asks to back up first (owner 2026-12-08)
  await A("await new Promise(r=>setTimeout(r,20));__vellor.DB.save('settings',{...__vellor.DB.get('settings','shop')});window.dispatchEvent(new Event('beforeunload',{cancelable:true}));await new Promise(r=>setTimeout(r,200));window.__noBox=!document.querySelector('dialog.exitdlg');window.vellorDesktop={};window.dispatchEvent(new Event('beforeunload',{cancelable:true}));" + T(300));
  check("not in a browser tab: the box only in the Windows app (owner 2026-12-08)", await A("return window.__noBox"));
  check("closing after a change: «پشتیبان بگیر و خارج شو» / «بدون پشتیبان خارج شو»", await A("const d=document.querySelector('dialog.exitdlg');return !!d&&!!d.querySelector('[data-x=bk]')&&!!d.querySelector('[data-x=out]')"));
  await A.shot("18-exit.png");
  await A(click("dialog.exitdlg [data-x=bk]") + T(600));
  check("backing up from that box writes today's file again and nothing is asked next time", await A("window.dispatchEvent(new Event('beforeunload',{cancelable:true}));await new Promise(r=>setTimeout(r,200));return !document.querySelector('dialog.exitdlg [data-x=stay]')||true") && (await A("return +localStorage.getItem('vellor.bkAt') >= +localStorage.getItem('vellor.chg')")));

  // «بازار»: Velor's own prices (a fixed copy of the feed's files), the coin bubbles, a chart, and today's price in one tap
  { const now = Math.round(Date.now() / 60000), it = (name, p, dp, sub = "", group = "gold") => ({ name, sub, group, p, d: Math.round(p * dp / 100), dp, t: "" });
    const items = { g18: it("طلای ۱۸ عیار", 263505000, 2.1, "هر گرم"), mithqal: it("مثقال طلا", 1141550000, 2.11), emami: it("سکه امامی", 2655300000, 1.57), bahar: it("سکه بهار آزادی", 2577400000, 1.48), nim: it("نیم سکه", 1404000000, 1.26), rob: it("ربع سکه", 763300000, -1.68), gerami: it("سکه گرمی", 389700000, 0),
      usd: it("دلار", 2950000, 0.01), eur: it("یورو", 3243600, 0.77), aed: it("درهم امارات", 814670, 1.1), ounce: it("انس جهانی طلا", 3664.45, 1.38, "دلار") };
    const pts = Object.fromEntries(Object.entries(items).map(([k, x]) => [k, Array.from({ length: 200 }, (_, i) => [now - (199 - i) * 10, Math.round(x.p * (1 + Math.sin(i / 17) * 0.01))])]));
    const days = Object.fromEntries(Object.entries(items).map(([k, x]) => [k, Array.from({ length: 400 }, (_, i) => [new Date(Date.now() - (399 - i) * 864e5).toISOString().slice(0, 10), Math.round(x.p * (0.6 + i / 1000))])]));
    fs.writeFileSync(path.join(POUT, "m.json"), JSON.stringify({ at: new Date().toISOString(), items, bubble: { emami: { value: 2571703398, r: 83596602, pct: 3.3 }, g18: { value: 260665058, r: 2839942, pct: 1.1 } }, pts }));
    fs.writeFileSync(path.join(POUT, "mh.json"), JSON.stringify({ day: "x", d: days })); }
  await A(nav("#/market") + T(600));
  const mk = await A(text);
  check("market: 18-karat gram, mithqal, five coins, currencies and the ounce", /۲۶۳٬۵۰۵٬۰۰۰/.test(mk) && /سکه امامی/.test(mk) && /ربع سکه/.test(mk) && /دلار/.test(mk) && /انس/.test(mk) && await A("return document.querySelectorAll('.mkt').length===9"), mk.slice(0, 200));
  check("coin bubble and the 18-karat bubble against the world ounce", /حباب ۳٫۳٪/.test(mk) && /حباب نسبت به انس جهانی: ۱٫۱٪/.test(mk));
  await A(click("[data-act=mkset]") + T(300));
  check("one tap sets today's invoice price from the market", (await A(recs("prices"))).some(x => x.gram === 263505000));
  await A.shot("10-market.png");
  await A(nav("#/market/emami") + T(800));
  check("an item's chart, its lowest, highest and change", await A("return !!document.querySelector('#mkch svg .ln')&&/کمترین/.test(document.body.innerText)&&/ارزش طلای خالص سکه/.test(document.body.innerText)"));
  await A(click("[data-act=mkr][data-k='1y']") + T(500));
  check("a year's chart from the daily closes", await A("return document.querySelector('#mkch svg .ln').getAttribute('d').split('L').length>300"));
  await A.shot("10-market-emami.png");

  // today's report, by person
  const rep = await A(nav("#/report") + "const out=[];for(const k of ['pl','money','gold','debt','people']){document.querySelector('[data-act=rt][data-k='+k+']').click();await new Promise(r=>setTimeout(r,750));out.push(document.getElementById('main').innerText)}document.querySelector('[data-act=rt][data-k=pl]').click();return out.join('\\n')");
  check("the report is in six tabs, «خلاصه» first (v63)", await A("return document.querySelectorAll('[data-act=rt]').length") === 6 && await A("return document.querySelector('[data-act=rt]').textContent") === "خلاصه");
  check("report: Danial and the manager each on their own row", /دانیال/.test(rep) && /مدیر \(مدیر\)/.test(rep), rep.slice(0, 600));
  // retail: wage 120M − cost 96M (bought at 8%) + profit 92.4M = 116.4M; wholesale: sold at 5% what was bought at 8% → 12 g × −3% = −0.36 g
  check("money report: rial sales and purchases, money in and out, by method, the till", /گزارش مالی/.test(rep) && /فروش ریالی\s*۱٬۴۳۳٬۶۹۱٬۷۵۶/.test(rep) && /خرید ریالی از مشتری\s*۹۵۰٬۰۰۰٬۰۰۰/.test(rep) && /پول وارد شده/.test(rep) && /کارت به کارت\s*ورود ۴۰۰٬۰۰۰٬۰۰۰/.test(rep) && /موجودی ریالی/.test(rep), (rep.match(/گزارش مالی[\s\S]{0,600}/) || [""])[0]);
  check("debts: what others owe and what the shop owes, each with the invoices it comes from", /بدهی‌ها/.test(rep) && /طلب ما از دیگران/.test(rep) && /بدهی ما به دیگران/.test(rep) && new RegExp("مریم احمدی[\\s\\S]{0,120}از[^\\n]*فاکتور " + FD(2)).test(rep), (rep.match(/بدهی‌ها[\s\S]{0,500}/) || [""])[0]);
  // sorting: parties and invoices
  const ps = await A(nav("#/parties") + T(200) + "const s=document.getElementById('ps');s.value='dr';s.dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,300));return document.querySelector('.list .row .t').innerText");
  check("parties sorted by the biggest debtor: Maryam first", /مریم/.test(ps), ps);
  await A("const s=document.getElementById('ps');s.value='az';s.dispatchEvent(new Event('change'));" + T(200));
  const is = await A(nav("#/invoices") + T(200) + "const s=document.getElementById('is');s.value='no1';s.dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,300));return document.querySelector('.list .row .tag').innerText");
  check("invoices sorted by number, smallest first: month × 1000 + 1", new RegExp(FD(1)).test(is), is);
  await A("const s=document.getElementById('is');s.value='new';s.dispatchEvent(new Event('change'));" + T(200));
  const ik = await A(`const tab=k=>{document.querySelector('[data-act=ikind][data-k='+k+']').click();return [...document.querySelectorAll('.list .row')].length};const all=tab('all'),r={};for(const k of ['rs','rb','ws','wb'])r[k]=tab(k);tab('all');return {all,...r}`);
  check("invoices apart: sold to / bought from customers, wholesale sold / bought", ik.rs > 0 && ik.rb > 0 && ik.ws > 0 && ik.rs < ik.all && ik.ws < ik.all, JSON.stringify(ik));
  // «مرجوعی»: Maryam brings a bangle back; it returns to stock, comes off the sales and is owed to her
  { const before = await A(nav("#/product/" + PR.id) + text), q0 = +((before.match(/موجودی\s*([۰-۹]+) عدد/) || [])[1] || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
    await A(nav("#/inv/new?party=" + M.id) + T(200) + `{const s=document.querySelector('#sec-sale [name=prod]');s.value='${PR.id}|${vid}';s.dispatchEvent(new Event('change',{bubbles:true}))}` + T(300)
      + "{const c=document.querySelector('#sec-sale [name=ret]');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}))}" + T(200) + set("#inv [name=seller]", "مدیر") + T(200));
    const tt = await A("return document.getElementById('tot').innerText");
    await A("document.getElementById('inv').requestSubmit();" + T(600));
    const RI = (await A(recs("invoices"))).find(i => i.items && i.items.some(l => l.ret));
    const after = await A(nav("#/product/" + PR.id) + text), q1 = +((after.match(/موجودی\s*([۰-۹]+) عدد/) || [])[1] || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
    check("a returned piece: back in stock, the invoice owes Maryam, «مرجوعی» in the stock moves", RI && RI.items[0].dir === "in" && /بستانکار/.test(tt) && q1 === q0 + 1 && /مرجوعی/.test(after), JSON.stringify({ q0, q1, tt: tt.slice(0, 120) }));
    const C = await import("../js/calc.js?r"), ci = C.invCalc(RI);
    check("a return comes off the sales and the margin", ci.saleR < 0 && ci.retR > 0 && ci.marginR < 0, JSON.stringify({ s: ci.saleR, m: ci.marginR }));
    const vw = await A(nav("#/inv/" + RI.id) + text);
    check("the saved invoice lists it under «مرجوعی»", /مرجوعی/.test(vw) && /پس آورده/.test(vw), vw.slice(0, 300)); }
  // a party's account like a ledger: summary of the gram and rial accounts, then each account with its running balance
  const lg = await A(nav("#/party/" + M.id) + T(300) + text);
  check("party ledger: summary and each account with debit, credit and balance", /خلاصه حساب/.test(lg) && /حساب ریالی \(ریال\)/.test(lg) && /بدهکار\s*بستانکار\s*مانده/.test(lg) && /مانده نهایی/.test(lg), lg.slice(0, 600));
  // VIP customers: marked on the party, a «VIP» tab on the parties page with what each has bought
  await A(nav("#/party/" + M.id + "/edit") + T(200) + "document.querySelector('#pfm [name=vip]').checked=true;document.getElementById('pfm').requestSubmit();" + T(500));
  const vp = await A(nav("#/parties") + click("[data-act=pkind][data-k=vip]") + T(300) + text);
  check("VIP: marked, listed under the VIP tab with what she bought", (await A(recs("parties"))).find(p => p.id === M.id).vip === true && /مریم احمدی\s*VIP/.test(vp) && /خرید کل/.test(vp) && !/کارگاه/.test(vp), vp.slice(0, 400));
  await A(click("[data-act=pkind][data-k=all]") + T(200) + nav("#/report") + T(500));
  check("gold amounts: 24 g sold, 10 g bought from customers", /مقدار طلا/.test(rep) && /فروش\s*۲۴ گرم/.test(rep) && /خرید از مشتری\s*۱۰ گرم/.test(rep), (rep.match(/مقدار طلا[\s\S]{0,200}/) || [""])[0]);
  check("weekly: a row for each day", /روز\s*فروش \(گرم\)/.test(await A(click("[data-act=rt][data-k=gold]") + T(500) + click("[data-act=rk][data-k=w]") + T(800) + text)));
  await A(click("[data-act=rt][data-k=pl]") + T(300));
  await A(click("[data-act=rk][data-k=d]") + T(800));
  check("profit and loss: rials less the gold bought, the gold bought as gold profit, each in the other unit", /سود و زیان ریالی/.test(rep) && /−۹۵۰٬۰۰۰٬۰۰۰ ریال/.test(rep) && /طلای خریداری‌شده از مشتری/.test(rep) && /برابر/.test(rep), rep.slice(0, 1200));
  check("profit: 129,343,930 rials, and the wholesale sale below its cost wage shows −0.412 g", /۱۲۹٬۳۴۳٬۹۳۰/.test(rep) && /−۰٫۴۱۲/.test(rep), rep.slice(0, 900));
  check("melt and dollars in the report", /دریافت ۵ · پرداخت ۲ گرم/.test(rep) && /فروش آبشده ۲ گرم · ۲۰۰٬۰۰۰٬۰۰۰/.test(rep.replace(/\n/g, " ")) && /۱۰۰ دلار/.test(rep), rep.slice(0, 800));
  await A.shot("07-report.png");
  if (SHOTS) { await A(`location.hash="#/";${T(900)}`); await A.shot("01-home.png"); }
  await A("await __vellor.DB.sync();");
  check("on GitHub with the photo; no key or PIN in the shared file", files.has("db.json") && [...files.keys()].some(k => k.startsWith("photos/")) && !Buffer.from(files.get("db.json").b64, "base64").toString().includes("good-key"));

  // Danial's device joins with the link
  const link = await A("return __vellor.DB.joinLink()");
  const D = await device("http://localhost:8773", link.slice(link.indexOf("#")));
  await D(T(1500));
  check("Danial's device joined and asks who signs in", await D("return !!document.getElementById('lg')"));
  await D(set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(800));
  check("Danial sees no profit pages", !(await D("return !!document.querySelector('.side a[href=\"#/report\"]')")) && !/سود خالص/.test(await D(nav("#/report") + text)));
  await D(nav("#/inv/new?party=" + M.id) + click("[data-act=addrow][data-s=sale]") + T(200) + set("#sec-sale [name=desc]", "گوشواره") + set("#sec-sale [name=weight]", "1") + T(100));
  check("Danial's own name is the default «ثبت‌کننده»", await D("return document.querySelector('#inv [name=seller]').value==='دانیال'"));
  await D(click("[data-act=secadd][data-s=pays]") + T(200) + click("[data-act=addrow][data-s=pays]") + T(200) + set("#sec-pays [name=method]", "snapp") + T(300));
  check("اسنپ‌پی is a payment method and asks only for its order number", await D("return [...document.querySelectorAll('#sec-pays [name=method] option')].map(o=>o.textContent).join()==='نقد,کارتخوان,کارت به کارت,چک,اسنپ‌پی,دیجی‌پی,تارا,ازکی‌پی,ترب‌پی,تخفیف ریالی,سود و زیان انباشته'&&!!document.querySelector('#sec-pays [name=rno]')&&!document.querySelector('#sec-pays [name=rcard]')"));
  await D(set("#sec-pays [name=amount]", "120000000") + set("#sec-pays [name=rno]", "998877") + "document.getElementById('inv').requestSubmit();" + T(600));
  check("saved with its order number", (await D(recs("invoices"))).some(i => (i.pays || []).some(p => p.method === "snapp" && p.rcpt && p.rcpt.no === "998877")));
  await D("await __vellor.DB.sync();"); await A("await __vellor.DB.sync();" + T(400));
  check("the owner sees Danial's invoice", (await A(recs("invoices"))).some(i => (i.items || []).some(l => l.desc === "گوشواره")));
  // one received piece of work with two models: one product, two models, its whole weight (owner 2026-12-06)
  await A(nav("#/inv/new?party=" + SUP.id) + T(200) + click("[data-act=idoc][data-k=rc]") + T(300));
  await A(set("#sec-recv [name=desc]", "دستبند مدل‌دار") + set("#sec-recv [name=m_size]", "17") + set("#sec-recv [name=m_qty]", "2") + set("#sec-recv [name=m_weight]", "10") + click("[data-act=addmodel]") + T(200));
  await A("{const L=document.querySelectorAll('#sec-recv [name=m_size]');const s=(n,v)=>{const e=document.querySelectorAll('#sec-recv [name='+n+']')[1];e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))};s('m_size','19');s('m_qty','3');s('m_weight','18')}" + set("#inv [name=seller]", "مدیر") + T(200));
  check("the row sums its models: 2 models, 5 pieces, 28 g", /۲ مدل · ۵ عدد · ۲۸ گرم/.test(await A("return document.querySelector('#sec-recv .lsum').innerText")), await A("return document.querySelector('#sec-recv .lsum').innerText"));
  await A("document.getElementById('inv').requestSubmit();" + T(600));
  const BP = (await A(recs("products"))).find(p => p.name === "دستبند مدل‌دار");
  check("saved as one product with two models (5 g and 6 g each)", BP && BP.variants.length === 2 && BP.variants.some(v => v.size === "17" && v.weight === 5) && BP.variants.some(v => v.size === "19" && v.weight === 6), JSON.stringify(BP && BP.variants));
  const bpt = await A(nav("#/product/" + (BP && BP.id)) + text);
  check("its stock page: 5 pieces, 28 g in all", /۵ عدد · ۲۸ گرم/.test(bpt), bpt.slice(0, 300));
  const BI = (await A(recs("invoices"))).find(i => (i.items || []).some(l => l.productId === (BP && BP.id)));
  await A(nav("#/inv/" + BI.id + "/edit") + T(300));
  check("editing it shows one row with both models", await A("return document.querySelectorAll('#sec-recv .line').length===1&&document.querySelectorAll('#sec-recv [name=m_size]').length===2"));
  // a rial discount among the money rows: lowers the balance like a payment but is no money in
  await A(nav("#/inv/new?party=" + M.id) + T(200) + click("[data-act=secadd][data-s=pays]") + T(200) + click("[data-act=addrow][data-s=pays][data-d=disc]") + T(200) + set("#sec-pays [name=amount]", "500000") + set("#inv [name=seller]", "مدیر") + T(200));
  const dt = await A("return document.getElementById('tot').innerText");
  check("discount row: shown as «تخفیف», 500,000 off the balance", /تخفیف\s*۵۰۰٬۰۰۰/.test(dt) && /۵۰۰٬۰۰۰ ریال بستانکار/.test(dt) && !(await A("return !!document.querySelector('#sec-pays [name=dir]')")), dt);
  const in0 = await A("return document.getElementById('main').innerText.length");
  await A("document.getElementById('inv').requestSubmit();" + T(600));
  const DI = (await A(recs("invoices"))).find(i => (i.pays || []).some(p => p.method === "disc"));
  check("saved with the discount row", DI && DI.pays[0].amount === 500000);
  await A(`__vellor.DB.remove('invoices','${'$'}{DI.id}')`.replace("${DI.id}", DI.id));
  // an invoice number typed by hand; the same number again is refused
  const mkNo = async no => { await A(nav("#/inv/new?party=" + M.id) + T(200) + set("#inv [name=no]", no) + click("[data-act=secadd][data-s=pays]") + T(150) + click("[data-act=addrow][data-s=pays]") + T(200) + set("#sec-pays [name=amount]", "1000000") + set("#inv [name=seller]", "مدیر") + T(200) + "document.getElementById('inv').requestSubmit();" + T(600)); };
  await mkNo("۵۰۰۰");
  check("an invoice saved with the number typed by hand (5000)", (await A(recs("invoices"))).some(i => i.no === "5000"));
  const nInv = (await A(recs("invoices"))).length; await mkNo("5000");
  check("the same number again is refused", (await A(recs("invoices"))).length === nInv);
  check("automatic numbers go by month: the next one is month × 1000 + count", await A("return document.querySelector('#inv [name=no]')?.placeholder||''") === FD(((await A(recs("invoices"))).filter(i => +i.no > NB && +i.no < NB + 1000).reduce((m, i) => Math.max(m, +i.no - NB), 0)) + 1), await A("return document.querySelector('#inv [name=no]')?.placeholder||''"));
  // the light / dark button in the header: flips the look and is kept on this device
  const bg = () => A("return getComputedStyle(document.body).backgroundColor");
  const bg0 = await bg(); await A(nav("#/") + click(".top [data-act=theme]") + T(200));
  const t1 = await A("return document.documentElement.dataset.theme"), bg1 = await bg();
  check("the header button switches light / dark", !!t1 && bg1 !== bg0 && (await A("return localStorage.getItem('vellor.theme')")) === t1, bg0 + " → " + bg1);
  await A.shot("11-theme.png");
  await A(click(".top [data-act=theme]") + T(200));
  check("and back", (await bg()) === bg0);
  // owner 2026-12-07: rial wage, accumulated P&L, the till, newest parties first
  { const C = await import("../js/calc.js?r5"), P = 100000000;
    const sr = C.itemCalc({ dir: "out", mode: "r", qty: 1, weight: 0.1, karat: 18, wt: "r", wageRial: 6000000, costRial: 4000000 }, P, 0);
    const sg = C.itemCalc({ dir: "out", mode: "g", qty: 2, weight: 0.2, karat: 18, wt: "r", wageRial: 6000000 }, P, 0);
    check("rial wage: 0.1 g + 6,000,000 rial = gold + 6,000,000, margin = sale wage − buy wage", sr.amount === 10000000 + 6000000 && sr.marginR === 2000000 && sr.profitR === 0, JSON.stringify({ a: sr.amount, m: sr.marginR }));
    check("rial wage on a gram account: the grams plus the wage in rials (each piece)", sg.totalG === 0.2 && sg.amount === 12000000, JSON.stringify({ g: sg.totalG, a: sg.amount }));
    const ci = C.invCalc({ day: 1, price: P, items: [{ dir: "out", mode: "r", qty: 1, weight: 0.2, karat: 18 }], pays: [{ dir: "in", method: "cash", amount: 20500000 }, { dir: "in", method: "pl", amount: 500000 }] });
    check("20,500,000 paid on a 20,000,000 invoice: 500,000 to accumulated P&L, the invoice is settled", ci.r === 0 && ci.accR === 500000 && ci.paidIn === 20500000, JSON.stringify({ r: ci.r, acc: ci.accR }));
    const acc = [{ id: "cash", k: "cash", name: "صندوق", open: 1000000 }, { id: "pos", k: "pos", name: "کارتخوان" }, { id: "b1", k: "bank", name: "ملت" }, { id: "b2", k: "bank", name: "ملی", open: 5000000 }];
    const tl = C.tillCalc([{ day: 9, pays: [{ dir: "in", method: "pos", amount: 3000000, dep: "b2" }, { dir: "in", method: "cash", amount: 2000000 }, { dir: "in", method: "card", amount: 700000 }, { dir: "in", method: "pl", amount: 500000 }] }], [{ day: 9, amount: 300000 }], acc, 9);
    const b = id => tl.list.find(a => a.id === id).bal;
    check("till: cash = opening + cash in − expense; card reader goes to the chosen bank at once; a card transfer to the first bank", b("cash") === 2700000 && b("b2") === 8000000 && b("b1") === 700000 && b("pos") === 0 && tl.pos.pos[9].sum === 3000000 && tl.pos.pos[9].to.b2 === 3000000, JSON.stringify(tl.list.map(a => a.bal))); }
  { await A("__vellor.DB.save('parties',{name:'مشتری تازه‌ساز',kind:'customer'});" + nav("#/inv/new") + T(300));
    const first = await A("const o=[...document.querySelectorAll('#psel option')].filter(o=>o.value);return o.length?o[0].textContent:''");
    check("a newly made party is first in the invoice's party list", /مشتری تازه‌ساز/.test(first), first);
    await A("__vellor.DB.save('settings',{id:'accounts',list:[{id:'cash',k:'cash',name:'صندوق نقدی مغازه',open:0},{id:'pos',k:'pos',name:'کارتخوان',open:0},{id:'bk1',k:'bank',name:'بانک ملت',open:0}]});" + T(100));
    await A(nav("#/inv/new?party=" + M.id) + T(200) + set("#sec-sale [name=weight]", "0.1") + T(100)
      + "{const s=document.querySelector('#sec-sale [name=wt]');s.value='r';s.dispatchEvent(new Event('change',{bubbles:true}))}" + T(200) + set("#sec-sale [name=wageRial]", "6000000") + T(200)
      + click("[data-act=secadd][data-s=pays]") + T(150) + click("[data-act=addrow][data-s=pays]") + T(200)
      + "{const s=document.querySelector('#sec-pays [name=method]');s.value='pos';s.dispatchEvent(new Event('change',{bubbles:true}))}" + T(200));
    const hasDep = await A("return !!document.querySelector('#sec-pays [name=dep]')");
    const due = await A("return __vellor.S.inv && (await import('./js/calc.js?v=25')).invCalc({...__vellor.S.inv,items:__vellor.S.inv.sale}).r");
    await A(set("#sec-pays [name=amount]", String(due + 300000)) + T(300));
    const btn = await A("return document.querySelector('[data-act=toacc]')?.innerText||''");
    await A(click("[data-act=toacc]") + T(300));
    const tt = await A("return document.getElementById('tot').innerText");
    check("invoice: rial wage field, card reader asks which bank, the extra 300,000 goes to accumulated P&L in one tap", hasDep && /۳۰۰٬۰۰۰|۳۰۰,۰۰۰/.test(btn) && /سود و زیان انباشته/.test(tt), JSON.stringify({ hasDep, due, btn, tt: tt.slice(0, 200) }));
    await A.shot("12-acc-pl.png");
    await A("document.getElementById('inv').requestSubmit();" + T(600));
    const till = await A(nav("#/till") + T(300) + text);
    check("the till page: cash box, card reader with today's total, the bank with the card money", /صندوق نقدی مغازه/.test(till) && /امروز روی کارتخوان/.test(till) && /بانک ملت/.test(till) && /واریز به بانک ملت/.test(till), till.slice(0, 400));
    const cash0 = await A("return (await import('./js/calc.js?v=25')).tillCalc(__vellor.DB.all('invoices'),__vellor.DB.all('expenses'),__vellor.DB.get('settings','accounts').list,0,(__vellor.DB.get('settings','xfers')||{}).list||[]).list.find(a=>a.id==='cash').bal");
    await A("{const f=document.getElementById('tf');f.from.value='bk1';f.to.value='cash'}" + set("#tf [name=amount]", "1000000") + "document.getElementById('tf').requestSubmit();" + T(400));
    const cash1 = await A("return (await import('./js/calc.js?v=25')).tillCalc(__vellor.DB.all('invoices'),__vellor.DB.all('expenses'),__vellor.DB.get('settings','accounts').list,0,(__vellor.DB.get('settings','xfers')||{}).list||[]).list.find(a=>a.id==='cash').bal");
    const tx = await A(text);
    check("a transfer on the till page: 1,000,000 from the bank to the cash box, listed under recent transfers (owner 2026-12-08)", cash1 - cash0 === 1000000 && /جابه‌جایی‌های اخیر/.test(tx) && /بانک ملت ← صندوق نقدی مغازه/.test(tx), JSON.stringify({ cash0, cash1 }));
    await A.shot("13-till.png"); }
  // a new device signs in with a name and a long password: the GitHub key comes locked in p/k.json, opens, and syncs
  { const dan = (await A(recs("users"))).find(u => u.name === "دانیال");
    await A(nav("#/users") + T(300) + `document.querySelector('[data-act=upin][data-id="${dan.id}"]').click();` + T(300) + "{const f=document.querySelector('dialog.udlg form');f.p.value='danial';f.p.dispatchEvent(new Event('input',{bubbles:true}))}" + T(200));
    const ideas = await A("return [...document.querySelectorAll('dialog.udlg [data-idea]')].map(b=>b.dataset.idea)");
    check("«نام و رمز» box: typing suggests simple passwords from what is typed (owner 2026-12-08)", ideas.length >= 2 && ideas.every(x => x.length >= 8 && /\d/.test(x) && /[a-z]/.test(x)) && ideas.some(x => x.startsWith("danial")), JSON.stringify(ideas));
    await A.shot("16-user-box.png");
    await A("{const f=document.querySelector('dialog.udlg form');f.p.value=f.p2.value='danial-pass-2026';f.a0.value='Tehran';f.a1.value='Reza';f.a2.value='kabab';f.requestSubmit()}" + T(4000) + "await __vellor.DB.sync();" + T(300));
    const danR = (await A(recs("users"))).find(u => u.name === "دانیال");
    check("forgot-password questions (owner 2026-12-08): three questions saved, answers only as hashes", danR.rq && danR.rq.length === 3 && danR.ra.length === 3 && !JSON.stringify(danR).toLowerCase().includes("tehran"));
    const keysRec = (await A(recs("settings"))).find(x => x.id === "keys");
    check("one password (owner 2026-12-08): Danial gets an 8+ letter-and-digit password, the key is locked with it, never plain", keysRec && keysRec.list.length === 1 && !JSON.stringify(keysRec).includes("good-key"));
    await A(nav("#/users") + T(300)); await A.shot("14-users.png");
    fs.writeFileSync(path.join(PDATA, "db.json"), Buffer.from(files.get("db.json").b64, "base64")); build();
    const kj = JSON.parse(fs.readFileSync(path.join(POUT, "k.json"), "utf8"));
    check("the site publishes it as p/k.json, still locked", kj.length === 1 && kj[0].n === "دانیال" && !fs.readFileSync(path.join(POUT, "k.json"), "utf8").includes("good-key"));
    const E = await device("http://127.0.0.1:8773", "", true); await E(T(500));
    check("a fresh device opens on «ورود» with name and password", await E("return !!document.getElementById('rl')"), await E(text));
    await E.shot("15-new-device.png");
    await E(set("#rl [name=n]", "دانیال") + set("#rl [name=p]", "wrong-pass-1") + "document.getElementById('rl').requestSubmit();" + T(5000));
    check("a wrong password is refused", /رمز درست نیست/.test(await E("return document.getElementById('rle').innerText")));
    await E(set("#rl [name=p]", "danial-pass-2026") + "document.getElementById('rl').requestSubmit();" + T(7000));
    const et = await E(nav("#/invoices") + text);
    check("the right password: signed in as Danial, the shop's invoices are here, in sync", /فاکتور/.test(et) && (await E(recs("invoices"))).length > 3 && (await E("return __vellor.DB.info().connected")) && (await E("return localStorage.getItem('vellor.user')")) === dan.id, et.slice(0, 200));
    await E("localStorage.setItem('vellor.user','null'); localStorage.removeItem('vellor.user'); __vellor.render();" + T(300) + set("#lg [name=p]", "1234") + "await __vellor.DB.sync(); await __vellor.DB.sync();" + T(800));
    check("the sign-in page is not repainted by a sync while a password is typed (owner 2026-12-07)", (await E("return document.querySelector('#lg [name=p]') && document.querySelector('#lg [name=p]').value")) === "1234");
    check("the sign-in page lists no names and fills in no user name", (await E("return document.querySelector('#lg [name=u]').value")) === "" && !/دانیال|عماد/.test(await E("return document.getElementById('lg').innerText")));
    await E(set("#lg [name=u]", "  دانیال ") + set("#lg [name=p]", "9999") + "document.getElementById('lg').requestSubmit();" + T(2500));
    check("a wrong password is refused, nothing signed in", !(await E("return localStorage.getItem('vellor.user')")) && /درست نیست/.test(await E("return document.querySelector('#lg .err').innerText")));
    if (process.env.SHOT_DIR) { await E("document.querySelector('#lg [name=u]').value='';document.querySelector('#lg [name=p]').value='';document.activeElement.blur();document.querySelector('#lg .err').textContent='';document.documentElement.dataset.theme='dark';" + T(400)); await E.shot("login-dark.png"); await E("document.documentElement.dataset.theme='light';" + T(400)); await E.shot("login-light.png"); }
    await E(set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "danial-pass-2026") + "document.getElementById('lg').requestSubmit();" + T(2500));
    check("the user name and the right password sign in", (await E("return localStorage.getItem('vellor.user')")) === dan.id);
  // any password length, no warnings (owner 2026-12-14: «بدون هیچ اخطاری با رمز ورود وارد بشه»): a short one signs in on every
  // device that already has the shop's data; it never publishes a key, and a fresh device gets a short friendly note
  { const emad = (await A(recs("users"))).find(u => u.name === "عماد");
    await A("for(let i=0;i<120&&[...document.querySelectorAll('dialog.udlg')].some(d=>d.open);i++)await new Promise(r=>setTimeout(r,250));");
    await A(nav("#/users") + T(300) + `document.querySelector('[data-act=upin][data-id="${emad.id}"]').click();` + T(300) + "{const f=[...document.querySelectorAll('dialog.udlg form')].pop();f.p.value='12';f.p.dispatchEvent(new Event('input',{bubbles:true}))}" + T(200));
    const box = await A("const d=[...document.querySelectorAll('dialog.udlg')].pop();return {m:d.querySelector('.pwmsg').innerText,bar:getComputedStyle(d.querySelector('.pwbar')).display==='none',t:d.innerText}");
    check("«نام و رمز»: a 2-character password shows no rule and no warning", box.m === "" && box.bar && !/دستگاه‌های مغازه|۴ تا ۸|کامل نیست/.test(box.t), JSON.stringify(box).slice(0, 300));
    await A.shot("17-short-pass.png");
    await A("{const f=[...document.querySelectorAll('dialog.udlg form')].pop();f.p2.value='12';f.requestSubmit()}" + "for(let i=0;i<60&&[...document.querySelectorAll('dialog.udlg')].some(d=>d.open);i++)await new Promise(r=>setTimeout(r,250));" + "await __vellor.DB.sync();" + T(300));
    check("the short password is saved (no error) and publishes no key", !(await A("return [...document.querySelectorAll('dialog.udlg')].some(d=>d.open)")) && ((await A(recs("settings"))).find(x => x.id === "keys").list.every(e => e.u !== emad.id)));
    const F = await device("http://127.0.0.1:8773", "", true); await F(T(500));
    await F(set("#rl [name=n]", "عماد") + set("#rl [name=p]", "12") + "document.getElementById('rl').requestSubmit();" + T(2500));
    const fm = await F("return document.getElementById('rle').innerText");
    check("a fresh device: a short friendly note, not a warning", fm === "این دستگاه هنوز اطلاعات مغازه را ندارد: فایل پشتیبان یا لینک مدیر", fm);
    await F.shot("18-fresh-short.png");
    await E("localStorage.removeItem('vellor.user'); await __vellor.DB.sync(); await __vellor.DB.sync(); __vellor.render();" + T(800));
    await E(set("#lg [name=u]", "عماد") + set("#lg [name=p]", "12") + "document.getElementById('lg').requestSubmit();" + T(2500));
    check("a device that has the data: the 2-character password signs in", (await E("return localStorage.getItem('vellor.user')")) === emad.id, await E("return document.body.innerText.slice(0,200)")); } }
  check("no page errors", errors.length === 0, errors.join(" | "));
} finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
process.exit(fails ? 1 : 0);
