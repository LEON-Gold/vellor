// The whole shop on two phones: the owner's (connects with a GitHub key, sets the price, adds a seller, a buyer with
// national id and ID card photo, a stock piece, a sale paid by card with its receipt, a purchase from a customer, a
// payment, an expense, the daily report, the printed invoice) and Danial's (joins with the owner's link, signs in, sees
// no profit pages, sells; the owner sees it). A stand-in plays GitHub. node tests/app.test.mjs   (Chrome)
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const root = path.dirname(path.dirname(import.meta.filename));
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
const site = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(root, p === "/" ? "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || p.includes("/tests/")) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f)); }).listen(8773);

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-app-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--user-data-dir=${prof}`, "--remote-debugging-port=9343", "about:blank"], { stdio: "ignore" });
let ver; for (let i = 0; i < 50 && !ver; i++) { await sleep(200); try { ver = await (await fetch("http://127.0.0.1:9343/json/version")).json(); } catch {} }
const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map(), errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value || a.description).join(" "));
  if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true, promptText: "5678" }, m.sessionId); };
const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
async function device(origin, hash = "") {
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  for (const d of ["Page", "Runtime"]) await send(d + ".enable", {}, sessionId);
  const W = +process.env.WIDTH || 390; // WIDTH=1366 runs it as a Windows laptop browser
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: W < 900 ? 844 : 768, deviceScaleFactor: W < 900 ? 2 : 1, mobile: W < 900 }, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "localStorage.setItem('vellor.testApi','http://127.0.0.1:8791/repo')" }, sessionId);
  await send("Page.navigate", { url: origin + "/" + hash }, sessionId); await sleep(1800);
  const ev = async js => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result.value; };
  ev.shot = async name => { if (!SHOTS) return; const { result } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: W < 900 }, sessionId); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(result.data, "base64")); };
  return ev;
}
const T = ms => `await new Promise(r=>setTimeout(r,${ms}));`;
const set = (sel, v) => `{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click();`;
const nav = h => `location.hash=${JSON.stringify(h)};` + T(750); // numbers count up for 0.6 s
const text = "return document.getElementById('main').innerText";
const recs = c => `return JSON.parse(JSON.stringify(__vellor.DB.all('${c}')))`;

try {
  const A = await device("http://127.0.0.1:8773");
  check("a new phone asks for the GitHub key", await A("return !!document.querySelector('#cn [name=k]')"));
  await A.shot("01-connect.png");
  await A(set("#cn [name=k]", "bad-key") + "document.getElementById('cn').requestSubmit();" + T(800));
  check("a wrong key is refused", /اجازه/.test(await A("return document.querySelector('.err').textContent")));
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  check("connected, the owner sets up", await A("return !!document.getElementById('ow')"));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  check("home opens", /قیمت هر گرم طلای ۱۸ عیار امروز/.test(await A(text)));

  // price, defaults, a seller
  await A(nav("#/prices") + set("#prc [name=gram]", "100000000") + "document.getElementById('prc').requestSubmit();" + T(300));
  await A(set("#dfl [name=wage]", "10") + set("#dfl [name=profit]", "7") + set("#dfl [name=tax]", "0") + "document.getElementById('dfl').requestSubmit();" + T(300));
  check("today's price is set", /۱۰۰٬۰۰۰٬۰۰۰/.test(await A(nav("#/") + text)));
  await A.shot("02-home.png");
  const addUser = (role, n, p) => A(click(`[data-act=uadd][data-r=${role}]`) + T(200) + set("#uf [name=n]", n) + set("#uf [name=p]", p) + "document.getElementById('uf').requestSubmit();" + T(1200));
  await A(nav("#/users")); await addUser("seller", "دانیال", "1234"); await addUser("seller", "عماد", "4321"); await addUser("owner", "مدیر دوم", "2468"); await addUser("seller", "موقت", "1111");
  const U = await A(recs("users"));
  check("sellers and a second manager added from the admin panel", U.filter(u => u.role === "seller").length === 3 && U.filter(u => u.role === "owner").length === 2);
  await A(`window.__c=[];const oc=window.confirm;window.confirm=m=>{__c.push(m);return true};document.querySelector('[data-act=udel][data-id="${U.find(u => u.name === "موقت").id}"]').click();window.confirm=oc;` + T(400));
  check("a user is removed from the admin panel", !(await A(recs("users"))).some(u => u.name === "موقت"));
  check("you can't remove yourself", !(await A(`return !!document.querySelector('[data-act=udel][data-id="${U.find(u => u.name === "مدیر").id}"]')`)));
  await A(click("[data-act=adddev]") + T(800));
  check("«افزودن دستگاه» shows a QR code with the join link", await A("return !!document.querySelector('#dev .qr svg')"));
  await A.shot("02b-admin.png");

  // a buyer with national id and ID card photo
  await A(nav("#/party/new/edit") + set("#pfm [name=name]", "مریم احمدی") + set("#pfm [name=phone]", "09121234567") + set("#pfm [name=nid]", "0012345678"));
  await A("document.getElementById('pfm').requestSubmit();" + T(300));
  check("a wrong national id is refused", !(await A(recs("parties"))).length);
  await A(set("#pfm [name=nid]", "0499370899"));
  check("the ID card can be taken with the camera", await A("return document.getElementById('idf').getAttribute('capture')==='environment'"));
  await A("const c=document.createElement('canvas');c.width=400;c.height=250;const x=c.getContext('2d');x.fillStyle='#9bb';x.fillRect(0,0,400,250);x.fillStyle='#234';x.fillRect(20,20,120,160);const b=await new Promise(r=>c.toBlob(r,'image/png'));const dt=new DataTransfer();dt.items.add(new File([b],'id.png',{type:'image/png'}));const i=document.getElementById('idf');i.files=dt.files;i.dispatchEvent(new Event('change'));" + T(1200));
  check("the photo shows", await A("return !!document.querySelector('#idb img[src^=blob]')"));
  await A.shot("03-party-form.png");
  await A("document.getElementById('pfm').requestSubmit();" + T(500));
  const P = (await A(recs("parties")))[0];
  check("saved with national id and photo", P && P.nid === "0499370899" && /^ph/.test(P.idPhoto) && P.phone === "09121234567", JSON.stringify(P));

  // a stock piece
  await A(nav("#/product/new") + set("#prf [name=code]", "101") + set("#prf [name=name]", "انگشتر") + set("#prf [name=weight]", "2.5") + set("#prf [name=wage]", "12") + set("#prf [name=costWage]", "5") + "document.getElementById('prf').requestSubmit();" + T(400));
  check("stock: one piece, 2.5 g", /۱ عدد/.test(await A(nav("#/products") + text)) && /۲٫۵ گرم/.test(await A(text)));

  // a sale from stock, paid partly by card with its receipt
  await A(nav("#/inv/new?type=sale&party=" + P.id) + T(300));
  check("the buyer is already chosen", /مریم احمدی/.test(await A("return document.getElementById('pp').innerText")));
  await A("const s=document.querySelector('[name=lprod]');s.value=__vellor.DB.all('products')[0].id;s.dispatchEvent(new Event('change',{bubbles:true}));" + T(300));
  await A(set("#inv [name=seller]", "دانیال") + T(100) + click("[data-act=addpay]") + T(200));
  await A(set("#inv [name=pmethod]", "card") + T(300) + set("#inv [name=pamt]", "200000000") + set("#inv [name=rno]", "۴۵۶۷۸۹") + set("#inv [name=rcard]", "6037991234567891") + set("#inv [name=rname]", "مریم احمدی") + set("#inv [name=rnid]", "0499370899"));
  // gold 250,000,000 · wage 12% 30,000,000 · profit 7% of 280,000,000 = 19,600,000 → 299,600,000
  check("the totals add up", /۲۹۹٬۶۰۰٬۰۰۰/.test(await A("return document.getElementById('tot').innerText")), await A("return document.getElementById('tot').innerText"));
  await A("document.getElementById('inv').requestSubmit();" + T(300));
  check("a bad card number is refused", !(await A(recs("invoices"))).length);
  await A(set("#inv [name=rcard]", "6037991234567893") + T(100));
  await A.shot("04-sale-form.png");
  await A("document.getElementById('inv').requestSubmit();" + T(500));
  const I = (await A(recs("invoices")))[0];
  check("sale saved: number, seller, receipt", I && I.no === "1001" && I.seller === "دانیال" && I.total === 299600000 && I.pays[0].rcpt.no === "456789" && I.pays[0].rcpt.card === "6037991234567893", JSON.stringify(I && { no: I.no, seller: I.seller, total: I.total, pays: I.pays }));
  check("the piece left the stock", (await A(recs("products")))[0].status === "sold");
  check("the buyer owes 99,600,000", /۹۹٬۶۰۰٬۰۰۰ ریال بدهکار/.test(await A(nav("#/party/" + P.id) + text)));
  await A.shot("05-party.png");

  // print
  await A(nav("#/print/inv/" + I.id));
  const pr = await A("return document.querySelector('.sheet').innerText");
  check("printed: letterhead, receipt, stamp and signature places", /VELLOR/.test(pr) && /گالری ولور/.test(pr) && /رسید ۴۵۶۷۸۹/.test(pr) && /مهر و امضای گالری ولور/.test(pr) && /امضای خریدار/.test(pr) && /کد ملی: ۰۴۹۹۳۷۰۸۹۹/.test(pr), pr.slice(0, 300));
  await A.shot("06-print.png");

  // a purchase from a customer: 10 g of 18 at 95,000,000
  await A(nav("#/inv/new?type=buy&party=" + P.id) + set("#inv [name=ldesc]", "النگو کهنه") + set("#inv [name=lw]", "10") + set("#inv [name=lp]", "95000000") + T(100) + click("[data-act=addpay]") + T(200) + "document.getElementById('inv').requestSubmit();" + T(500));
  const B = (await A(recs("invoices"))).find(i => i.type === "buy");
  check("purchase saved, paid in full", B && B.total === 950000000 && B.pays[0].amount === 950000000, JSON.stringify(B && { total: B.total, pays: B.pays }));

  // a payment received and an expense
  await A(nav("#/pay/new?party=" + P.id) + set("#pyf [name=amount]", "50000000") + T(100) + set("#pyf [name=rno]", "111222") + "document.getElementById('pyf').requestSubmit();" + T(400));
  check("payment saved with its receipt", (await A(recs("payments")))[0]?.rcpt?.no === "111222");
  await A(nav("#/expense/new") + set("#xf [name=cat]", "rent") + set("#xf [name=amount]", "10000000") + "document.getElementById('xf').requestSubmit();" + T(400));

  // today's report: profit = wage 30,000,000 − cost 12,500,000 + profit 19,600,000 = 37,100,000; minus 10,000,000 expense
  const rep = await A(nav("#/report") + text);
  check("daily profit in rials and grams", /۲۷٬۱۰۰٬۰۰۰/.test(rep) && /۰٫۲۷۱ گرم/.test(rep) && /۳۷٬۱۰۰٬۰۰۰/.test(rep), rep.slice(0, 500));
  check("per seller", /دانیال \(۱ فاکتور\)/.test(rep));
  check("purchases: 10 g", /۱۰ گرم \(۷۵۰\)/.test(rep));
  await A.shot("07-report.png");
  await A(click("[data-act=rk][data-k=m]") + T(200));
  check("monthly view", /آذر/.test(await A(text)));
  await A("await __vellor.DB.sync();");
  check("everything is on GitHub, the photo too", files.has("db.json") && files.has("photos/" + P.idPhoto + ".jpg"));
  const raw = Buffer.from(files.get("db.json").b64, "base64").toString();
  check("the key and PINs are not in the shared file", !raw.includes("good-key") && !raw.includes('"1234"') && !raw.includes('"1379"'));

  // Danial's phone joins with the link and signs in
  const link = await A("return __vellor.DB.joinLink()");
  const D = await device("http://localhost:8773", link.slice(link.indexOf("#")));
  await D(T(1500));
  check("Danial's phone joined and asks who is signing in", await D("return !!document.getElementById('lg')"), await D(text));
  check("the key left the address bar", !(await D("return location.hash")));
  await D(set("#lg [name=u]", (await A(recs("users"))).find(u => u.name === "دانیال").id) + set("#lg [name=p]", "0000") + "document.getElementById('lg').requestSubmit();" + T(600));
  check("a wrong PIN is refused", /رمز درست نیست/.test(await D(text)));
  await D(set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(800));
  check("Danial sees no profit pages", !(await D("return !!document.querySelector('.side a[href=\"#/report\"]')")) && !/سود/.test(await D("return document.querySelector('.kpis')?document.querySelector('.kpis').innerText:''")));
  await D(nav("#/report"));
  check("…not even by address", !/سود خالص/.test(await D(text)));
  check("Danial has the buyer and her ID photo", /مریم احمدی/.test(await D(nav("#/party/" + P.id) + T(1500) + text)) && await D("return !!document.querySelector('.idcard img[src^=blob]')"));
  await D.shot("08-seller-party.png");
  await D(nav("#/inv/new?type=sale&party=" + P.id) + set("#inv [name=ldesc]", "گوشواره") + set("#inv [name=lw]", "1") + T(100) + click("[data-act=addpay]") + T(200) + "document.getElementById('inv').requestSubmit();" + T(600));
  const DI = (await D(recs("invoices"))).find(i => i.lines[0].desc === "گوشواره");
  check("Danial's sale carries his name", DI && DI.seller === "دانیال" && DI.no === "1003", JSON.stringify(DI && { seller: DI.seller, no: DI.no }));
  await D("await __vellor.DB.sync();"); await A("await __vellor.DB.sync();" + T(400));
  check("the owner sees Danial's sale", (await A(recs("invoices"))).some(i => i.lines[0].desc === "گوشواره"));
  check("no page errors", errors.length === 0, errors.join(" | "));
} finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
process.exit(fails ? 1 : 0);
