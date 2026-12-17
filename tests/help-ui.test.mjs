// Menu groups + راهنما (v58) in a real browser: the owner sees «تحلیل مالی» at 390 and 1366 in light and dark, numbers match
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

const prof = fs.mkdtempSync(path.join(os.tmpdir(), "vellor-help-"));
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
  f.shot = async (file, vp) => { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: !vp }, sessionId); fs.writeFileSync(file, Buffer.from(r.result.data, "base64")); }; return f;
}
const T = ms => `await new Promise(r=>setTimeout(r,${ms}));`;
const set = (sel, v) => `{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const click = sel => `document.querySelector(${JSON.stringify(sel)}).click();`;
const nav = h => `location.hash=${JSON.stringify(h)};` + T(750);
const text = "return document.getElementById('main').innerText";
const SHOTS = path.join(path.dirname(root), "shots-help");
const groups = "return [...document.querySelectorAll('nav.side .sgrp')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.innerText.trim())";
const sideLinks = "return [...document.querySelectorAll('nav.side a')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.getAttribute('href'))";
const noSide = "const d=document.documentElement;return [d.scrollWidth,d.clientWidth]";
const ORDER = ["کار روزانه", "کالا و طلا", "پول", "مدیر", "تنظیمات و راهنما"];

try {
  const A = await device("http://127.0.0.1:8832");
  await A(set("#cn [name=k]", "good-key") + "document.getElementById('cn').requestSubmit();" + T(1200));
  await A(set("#ow [name=n]", "مدیر") + set("#ow [name=p]", "۱۳۷۹") + "document.getElementById('ow').requestSubmit();" + T(1200));
  await A(nav("#/users") + click("[data-act=uadd][data-r=seller]") + T(200) + set("#uf [name=n]", "دانیال") + set("#uf [name=p]", "1234") + "document.getElementById('uf').requestSubmit();" + T(1200));
  // ---- owner at 1366: grouped side menu ----
  await A(nav("#/"));
  check("1366 side menu: five groups in order", JSON.stringify(await A(groups)) === JSON.stringify(ORDER), JSON.stringify(await A(groups)));
  const L = await A(sideLinks);
  const want = ["#/", "#/invoices", "#/parties", "#/products", "#/cats", "#/prices", "#/market", "#/melt", "#/metal", "#/till", "#/paysvc", "#/expenses", "#/report", "#/fi/home", "#/fi/audit", "#/fi", "#/fi/profit", "#/log", "#/users", "#/settings", "#/sync", "#/apps", "#/help"];
  check("1366 side menu: every item, in group order", JSON.stringify(L) === JSON.stringify(want), JSON.stringify(L));
  check("1366 side menu fits or scrolls inside itself", await A("const s=document.querySelector('.side .snav');return s.scrollHeight<=s.clientHeight+1||getComputedStyle(s).overflowY==='auto'"));
  // ---- help button and sheet ----
  check("home has «؟»", await A("return !!document.querySelector('.top [data-act=help][data-k=home]')"));
  check("«؟» on the till page too (tab ۳ wrote every section)", await A(nav("#/till") + "return !!document.querySelector('.top [data-act=help][data-k=till]')"));
  check("no «؟» on pages that are not sections (#/more, #/help)", await A(nav("#/more") + "const a=!document.querySelector('.top [data-act=help]');" + nav("#/help") + "return a && !document.querySelector('.top [data-act=help]')"));
  check("an edited invoice uses «inv-new» (helpKey from help.js)", await A(`const m=await import('./js/help.js?v=4');return m.helpKey('#/inv/x/edit')==='inv-new' && m.helpKey('#/fi/who')==='fi-home'`));
  const sh = await A(nav("#/invoices") + click(".top [data-act=help]") + T(300) + "const d=document.querySelector('dialog.help-dlg[open]');return d?[d.innerText,d.getBoundingClientRect().left,d.getBoundingClientRect().width,innerWidth]:null");
  check("1366: help opens as a side panel on the left with the page's text", sh && /فاکتورها/.test(sh[0]) && /قدم‌به‌قدم/.test(sh[0]) && sh[1] < 2 && sh[2] <= 421, JSON.stringify(sh && sh.slice(1)));
  await A(T(300)); await A.shot(path.join(SHOTS, "sheet-1366-light.png"), 1);
  check("the panel closes", await A(click("dialog.help-dlg [data-x]") + T(200) + "return !document.querySelector('dialog.help-dlg')"));
  const hp = await A(nav("#/help") + text);
  check("#/help (owner): every one of the 27 sections, in groups", await A("return document.querySelectorAll('.hcard').length") === 27 && /کار روزانه/.test(hp) && /مدیر/.test(hp), hp.slice(0, 300));
  check("#/help/fi-profit opens that section", await A(nav("#/help/fi-profit") + "return document.getElementById('h-fi-profit').open"));
  check("«همه‌ی راهنما» in the sheet goes to #/help/<key>", await A(nav("#/fi/profit") + click(".top [data-act=help]") + T(200) + click("dialog.help-dlg .hfoot a") + T(800) + "return location.hash==='#/help/fi-profit' && !document.querySelector('dialog.help-dlg')"));
  // ---- screens at 390 and 1366, light and dark ----
  for (const [w, mob] of [[390, true], [1366, false]]) for (const th of ["light", "dark"]) {
    await A.size(w, mob);
    for (const [h, nm, open] of [["#/", "home"], ["#/more", "more"], ["#/help", "help"], ["#/invoices", "sheet", 1]]) {
      if (w === 1366 && nm === "more") continue;
      const m = await A(`document.documentElement.dataset.theme=${JSON.stringify(th)};` + nav(h) + "__vellor.render();" + T(300) + (open ? click(".top [data-act=help]") + T(350) : "") + noSide);
      check(`no sideways scroll: ${nm} at ${w} ${th}`, m[0] <= m[1], JSON.stringify(m));
      await A.shot(path.join(SHOTS, `${nm}-${w}-${th}.png`), open || w === 1366);
      if (open) { const b = await A("const d=document.querySelector('dialog.help-dlg[open]').getBoundingClientRect();const r=[Math.round(d.bottom),innerHeight,Math.round(d.width)];document.querySelector('dialog.help-dlg').close();return r");
        if (w === 390) check(`390 ${th}: help is a bottom sheet`, Math.abs(b[0] - b[1]) <= 1 && b[2] === 390, JSON.stringify(b)); }
    }
  }
  await A.size(390, true);
  const mg = await A(nav("#/more") + "return [...document.querySelectorAll('.mgrp .sgrp')].map(e=>e.innerText.trim())");
  check("390 «بیشتر»: «راهنما» row at the top", await A("const r=document.querySelector('#main .body .list .row');return r && r.getAttribute('href')==='#/help'"));
  check("390 «بیشتر»: groups in the same order (daily items live in the bottom bar)", JSON.stringify(mg) === JSON.stringify(ORDER.slice(1)), JSON.stringify(mg));
  const bar = await A(sideLinks);
  check("390 bottom bar unchanged: home, invoices, parties, report, more", JSON.stringify(bar) === JSON.stringify(["#/", "#/invoices", "#/parties", "#/report", "#/more"]), JSON.stringify(bar));
  // ---- seller ----
  await A.size(1366, false);
  await A("localStorage.removeItem('vellor.user');" + nav("#/") + T(300));
  await A(set("#lg [name=u]", "دانیال") + set("#lg [name=p]", "1234") + "document.getElementById('lg').requestSubmit();" + T(800));
  const sl = await A(nav("#/") + sideLinks), sg = await A(groups);
  check("seller: only their items; no owner group", JSON.stringify(sl) === JSON.stringify(["#/", "#/invoices", "#/parties", "#/products", "#/market", "#/melt", "#/sync", "#/apps", "#/help"]) && !sg.includes("مدیر") && !sg.includes("پول"), JSON.stringify([sl, sg]));
  const sp = await A(nav("#/help") + text);
  check("seller: #/help shows only the 11 sections for everyone", await A("return document.querySelectorAll('.hcard').length") === 11 && !/سود و نقدینگی/.test(sp), sp.slice(0, 200));
  check("seller: no «؟» for an owner-only help (#/fi/profit → home)", await A(nav("#/fi/profit") + "return location.hash==='#/' && !document.querySelector('[data-k=fi-profit]')"));
  await A.size(390, true); await A(nav("#/more") + "__vellor.render();" + T(300)); await A.shot(path.join(SHOTS, "more-390-seller.png"));
  check("no page errors", errors.length === 0, errors.join(" | "));
} catch (e) { check("the run finished", false, e.message); }
finally { ws.close(); chrome.kill(); site.close(); gh.close(); }
console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
