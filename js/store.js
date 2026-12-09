// Vellor's data: kept on the device (IndexedDB) so the app works without internet, and shared between the shop's devices
// through one JSON file in a PRIVATE GitHub repo (LEON-Gold/vellor-data). Each device holds a GitHub key of its own; the
// public app repo never sees the data. Every record carries `u` (when it last changed): when two devices change things at
// the same time, the newer copy of each record wins and nothing else is lost. Deleting leaves a tombstone ({del:true}).
// Photos (ID cards, products) are separate files under photos/ in the same repo.

const CFG = { owner: "LEON-Gold", repo: "vellor-data", branch: "main", file: "db.json" };
export const COLS = ["parties", "invoices", "payments", "products", "expenses", "prices", "users", "settings", "orders", "log", "counts"];
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
// tests point this at a stand-in for GitHub
const API = lsGet("vellor.testApi") || `https://api.github.com/repos/${CFG.owner}/${CFG.repo}`;

const empty = () => Object.fromEntries(COLS.map(c => [c, {}]));
let data = empty(), pending = new Set(), pendingPhotos = new Set(), idb = null;
let remote = { sha: null, etag: null };
let status = "local", lastSync = "", busy = null, again = false;
const subs = new Set(), photoUrls = new Map();

// ---------- IndexedDB ----------
function openDb() {
  return new Promise((ok, bad) => {
    const r = indexedDB.open("vellor", 1);
    r.onupgradeneeded = () => { const d = r.result; for (const s of ["kv", "photos"]) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  });
}
const tx = (store, mode, fn) => new Promise((ok, bad) => { const t = idb.transaction(store, mode), s = t.objectStore(store), r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => bad(t.error); });
const kvGet = k => tx("kv", "readonly", s => s.get(k));
const kvPut = (k, v) => tx("kv", "readwrite", s => s.put(v, k));
let saveTimer = 0;
function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { kvPut("data", data); kvPut("pending", [...pending]); kvPut("pendingPhotos", [...pendingPhotos]); }, 50); }
async function persistNow() { clearTimeout(saveTimer); await kvPut("data", data); await kvPut("pending", [...pending]); await kvPut("pendingPhotos", [...pendingPhotos]); }

export async function init() {
  idb = await openDb();
  const d = await kvGet("data"); if (d) { data = empty(); for (const c of COLS) data[c] = d[c] || {}; }
  pending = new Set((await kvGet("pending")) || []); pendingPhotos = new Set((await kvGet("pendingPhotos")) || []);
  lastSync = lsGet("vellor.lastSync") || "";
  if (key()) { status = "sync"; sync(); }
  setInterval(() => { if (key() && document.visibilityState === "visible") sync(); }, 15000);
  document.addEventListener("visibilitychange", () => { if (key() && document.visibilityState === "visible") sync(); });
  addEventListener("online", () => { if (key()) sync(); });
}

// ---------- records ----------
const emit = what => subs.forEach(f => f(what));
export const subscribe = f => (subs.add(f), () => subs.delete(f));
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const get = (col, id) => { const r = data[col][id]; return r && !r.del ? r : null; };
export const all = col => Object.values(data[col]).filter(r => !r.del);
/** a record even when deleted (its tombstone keeps the last content in `was`), for the change log's names */
export const rawGet = (col, id) => data[col][id] || null;
export const count = () => COLS.reduce((n, c) => n + all(c).length, 0);
export function save(col, rec) {
  const r = { ...rec, id: rec.id || newId(), u: Math.max(Date.now(), ((data[col][rec.id] || {}).u || 0) + 1) };
  logChange(col, data[col][r.id], r);
  data[col][r.id] = r; pending.add(col + "/" + r.id); persist(); emit("data"); soonPush(); return r;
}
/** a deleted record keeps its last content in `was` (FI phase A, 2026-12-09), so nothing is lost; screens still skip it */
export function remove(col, id) { const r = data[col][id]; if (!r || r.del) return; save(col, { id, del: true, was: strip(col, r) }); }

// ---------- change log (FI phase A, owner «تایید» 2026-12-09) ----------
/* Append-only: every save or delete of a business record adds one entry to the `log` collection, which syncs, merges and
   goes into the backup file like every other collection. Entries are never edited; old ones are only archived (moved to a
   file, a tiny tombstone stays) so the log never slows the app.
     { id, at (ms, = the record's new u), col, rid, act: n new | e edit | d delete, by (signed-in user id),
       prev: the whole record before the change (null when new), k: "restore" when a backup file brought it }
   A whole earlier copy (not a difference) keeps every step correct even when two devices changed the same record at once.
   Going back from today's records through the entries gives any record, or the whole data, as it was at any moment.
   Secrets (PIN and answer hashes) are never copied into the log, and the sealed device keys are not logged at all. */
const LOGGED = new Set(["parties", "invoices", "payments", "products", "expenses", "prices", "users", "settings", "counts"]);
const SECRET = { users: ["salt", "pin", "rsalt", "ra"] };
const UNLOGGED = { settings: new Set(["keys", "logmeta"]) };
let who = () => "";
/** the app tells the store who is signed in, for the log */
export const setWho = f => { who = typeof f === "function" ? f : () => ""; };
// a copy for the log: the record exactly as it was (with its id and `u`, when that version was saved), minus any secret
function strip(col, r) { if (!r || r.del) return null; const o = { ...r }; for (const k of SECRET[col] || []) delete o[k]; return o; }
const noU = r => { const o = { ...r }; delete o.u; delete o.id; return o; };
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(j => [j, x[j]])) : x);
function logChange(col, prev, next, kind) {
  if (!LOGGED.has(col) || (UNLOGGED[col] && UNLOGGED[col].has(next.id))) return;
  const B = strip(col, prev), A = strip(col, next);
  if (!B && !A) return;
  if (B && A && stable(noU(B)) === stable(noU(A))) return; // saved again without a change: nothing to log
  const e = { id: "L" + newId(), at: next.u, col, rid: next.id, act: !B ? "n" : !A ? "d" : "e", by: who() || "", prev: B };
  if (kind) e.k = kind;
  data.log[e.id] = { ...e, u: next.u }; pending.add("log/" + e.id);
}
const liveLog = () => Object.values(data.log).filter(e => !e.del);
const newest = (a, b) => b.at - a.at || (b.id < a.id ? -1 : 1);
/** every logged step of one record, newest first, each with the record before and after it */
export function history(col, id) {
  const L = liveLog().filter(e => e.col === col && e.rid === id).sort(newest);
  let cur = strip(col, data[col][id]) || null; const out = [];
  for (const e of L) { out.push({ e, before: e.prev, after: cur }); cur = e.prev; }
  return out;
}
/** the whole data as it was at moment T (ms): today's records with every later step taken back. Steps from before the log
 *  began are not known, so a moment before logStart() is only as good as what was never changed since. */
export function asOf(T) {
  const first = {}; // the earliest step after T of each record holds the record as it was at T
  for (const e of liveLog()) if (e.at > T) { const k = e.col + "/" + e.rid, f = first[k]; if (!f || e.at < f.at || (e.at === f.at && e.id < f.id)) first[k] = e; }
  const out = {};
  for (const c of COLS) { if (c === "log") continue; const L = [];
    for (const [id, r] of Object.entries(data[c])) { const e = first[c + "/" + id];
      if (!e) { if (!r.del) L.push(r); } else if (e.prev) L.push({ u: e.at - 1, ...e.prev, id }); }
    out[c] = L; }
  return out;
}
/** the log's size and reach: entries, first moment, archived-before mark, bytes */
export function logInfo() {
  const L = liveLog(), meta = (data.settings.logmeta && !data.settings.logmeta.del && data.settings.logmeta) || {};
  return { n: L.length, start: L.reduce((m, e) => Math.min(m, e.at), Infinity), archived: meta.before || 0, bytes: JSON.stringify(data.log).length };
}
export const logEntries = () => liveLog().sort(newest);
/** moves entries older than T into a backup-shaped file (it can be brought back with the normal restore) and leaves tombstones */
export function archiveLog(T) {
  const old = liveLog().filter(e => e.at < T); if (!old.length) return null;
  const file = new Blob([JSON.stringify({ app: "vellor", v: 1, at: new Date().toISOString(), kind: "log-archive", before: T, data: { log: Object.fromEntries(old.map(e => [e.id, e])) }, photos: {} })], { type: "application/json" });
  const now = Date.now();
  for (const e of old) { data.log[e.id] = { id: e.id, del: true, u: Math.max(now, (e.u || 0) + 1) }; pending.add("log/" + e.id); }
  const m = data.settings.logmeta, u = Math.max(now, ((m && m.u) || 0) + 1);
  data.settings.logmeta = { id: "logmeta", before: Math.max(T, (m && !m.del && m.before) || 0), u }; pending.add("settings/logmeta");
  persist(); emit("data"); soonPush(); return { file, n: old.length };
}

// ---------- photos ----------
export async function shrink(file, max = 1600) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
}
export async function addPhoto(file) {
  const blob = await shrink(file), id = "ph" + newId();
  await tx("photos", "readwrite", s => s.put(blob, id)); pendingPhotos.add(id); persist(); soonPush(); return id;
}
export async function photoUrl(id) {
  if (!id) return "";
  if (photoUrls.has(id)) return photoUrls.get(id);
  let b = await tx("photos", "readonly", s => s.get(id));
  if (!b && key()) {
    try { const r = await fetch(`${API}/contents/photos/${id}.jpg?ref=${CFG.branch}`, { headers: headers({ Accept: "application/vnd.github.raw" }) });
      if (r.ok) { b = new Blob([await r.blob()], { type: "image/jpeg" }); await tx("photos", "readwrite", s => s.put(b, id)); } } catch {}
  }
  if (!b) return "";
  const u = URL.createObjectURL(b); photoUrls.set(id, u); return u;
}

// ---------- GitHub ----------
export const key = () => lsGet("vellor.key") || "";
function headers(extra = {}) { return { Accept: "application/vnd.github+json", Authorization: "Bearer " + key(), ...extra }; }
const err = (st, msg) => Object.assign(new Error(msg || "github " + st), { status: st });
const toB64 = str => { const u = new TextEncoder().encode(str); let o = ""; for (let i = 0; i < u.length; i += 0x8000) o += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(o); };
const fromB64 = b => { const s = atob(b.replace(/\s/g, "")), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new TextDecoder().decode(u); };
const blobB64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(",")[1] || ""); f.readAsDataURL(b); });

async function fetchRemote(force) {
  const r = await fetch(`${API}/contents/${CFG.file}?ref=${CFG.branch}`, { headers: headers(remote.etag && !force ? { "If-None-Match": remote.etag } : {}), cache: "no-store" });
  if (r.status === 304) return null;
  if (r.status === 404) { remote = { sha: null, etag: null }; return empty(); }
  if (!r.ok) throw err(r.status);
  const j = await r.json(); let c = j.content;
  if (!c || j.encoding === "none") { const b = await fetch(`${API}/git/blobs/${j.sha}`, { headers: headers(), cache: "no-store" }); if (!b.ok) throw err(b.status); c = (await b.json()).content; }
  remote = { sha: j.sha, etag: r.headers.get("ETag") };
  return JSON.parse(fromB64(c));
}
// the newer copy of each record wins; a record changed here and not yet sent stays unless the other copy is newer still
// a backup file being restored (logIt) is logged as a step of its own; another device's copy is not (it logged its own steps)
function merge(doc, logIt) {
  let changed = false;
  for (const c of COLS) for (const [id, rr] of Object.entries(doc[c] || {})) {
    const l = data[c][id];
    if (!l || (rr.u || 0) > (l.u || 0)) { if (logIt && c !== "log") logChange(c, l, { ...rr, id }, "restore"); data[c][id] = rr; pending.delete(c + "/" + id); changed = true; }
  }
  if (changed) { persist(); emit("data"); }
}
async function putFile(path, b64, message, sha) {
  const r = await fetch(`${API}/contents/${path}`, { method: "PUT", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ message, content: b64, branch: CFG.branch, ...(sha ? { sha } : {}) }) });
  if (r.status === 409 || r.status === 422) return null;
  if (!r.ok) throw err(r.status);
  return r.json();
}
let pushTimer = 0;
function soonPush() { if (!key()) return; clearTimeout(pushTimer); pushTimer = setTimeout(sync, 600); }
function setStatus(s) { status = s; emit("status"); }

export function sync() {
  if (!key()) return Promise.resolve();
  if (busy) { again = true; return busy; }
  busy = (async () => {
    setStatus("sync");
    try {
      // photos first, so a record never points at a photo the others can't fetch
      for (const id of [...pendingPhotos]) {
        const b = await tx("photos", "readonly", s => s.get(id));
        if (b) await putFile(`photos/${id}.jpg`, await blobB64(b), "photo", null); // 422 = already there
        pendingPhotos.delete(id);
      }
      const doc = await fetchRemote(false); if (doc) merge(doc);
      for (let i = 0; pending.size && i < 6; i++) {
        if (i) { const d2 = await fetchRemote(true); if (d2) merge(d2); }
        const sent = new Map([...pending].map(k => { const [c, id] = k.split("/"); return [k, data[c][id] && data[c][id].u]; }));
        const r = await putFile(CFG.file, toB64(JSON.stringify({ v: 1, at: new Date().toISOString(), ...data })), `${sent.size} change(s)`, remote.sha);
        if (r) { remote = { sha: r.content.sha, etag: null }; for (const [k, u] of sent) { const [c, id] = k.split("/"); if (data[c][id] && data[c][id].u === u) pending.delete(k); } }
      }
      await persistNow();
      lastSync = new Date().toISOString(); lsSet("vellor.lastSync", lastSync);
      setStatus(pending.size ? "error" : "ok");
    } catch (e) {
      setStatus(e.status === 401 || e.status === 403 ? "auth" : navigator.onLine === false || !e.status ? "offline" : "error");
    }
    busy = null;
    if (again) { again = false; return sync(); }
  })();
  return busy;
}
/** checks the key can read and write the data repo, keeps it, and merges this device's data with the shared copy */
export async function connect(k) {
  k = String(k || "").trim(); if (!k) throw err(0, "empty");
  const r = await fetch(API, { headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + k }, cache: "no-store" });
  if (!r.ok) throw err(r.status === 404 ? 403 : r.status);
  const j = await r.json(); if (!j.permissions || !j.permissions.push) throw err(403);
  lsSet("vellor.key", k); remote = { sha: null, etag: null };
  // what this device already has goes up with everything else
  for (const c of COLS) for (const id of Object.keys(data[c])) pending.add(c + "/" + id);
  for (const id of await tx("photos", "readonly", s => s.getAllKeys())) pendingPhotos.add(id);
  await sync(); return true;
}
export function disconnect() { lsSet("vellor.key", null); setStatus("local"); }
export const joinLink = () => location.origin + location.pathname + "#join=" + encodeURIComponent(key());
export const info = () => ({ status, lastSync, waiting: pending.size + pendingPhotos.size, connected: !!key() });

// ---------- backup ----------
export async function exportAll() {
  const photos = {}; for (const id of await tx("photos", "readonly", s => s.getAllKeys())) photos[id] = await blobB64(await tx("photos", "readonly", s => s.get(id)));
  return new Blob([JSON.stringify({ app: "vellor", v: 1, at: new Date().toISOString(), data, photos })], { type: "application/json" });
}
export async function importAll(file) {
  const j = JSON.parse(await file.text()); if (j.app !== "vellor" || !j.data) throw err(0, "not a Vellor backup");
  merge(Object.fromEntries(COLS.map(c => [c, Object.fromEntries(Object.entries(j.data[c] || {}).map(([id, r]) => [id, { ...r, u: Math.max(r.u || 0, Date.now(), ((data[c] || {})[id] || {}).u + 1 || 0) }]))])), true);
  for (const c of COLS) for (const id of Object.keys(j.data[c] || {})) pending.add(c + "/" + id);
  for (const [id, b64] of Object.entries(j.photos || {})) { const b = await (await fetch("data:image/jpeg;base64," + b64)).blob(); await tx("photos", "readwrite", s => s.put(b, id)); pendingPhotos.add(id); }
  await persistNow(); emit("data"); soonPush();
}
