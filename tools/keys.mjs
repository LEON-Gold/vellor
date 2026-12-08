// Builds the site's p/ folder from the shop's data: node tools/keys.mjs <vellor-data checkout> <out dir>
// («حساب من» and the vitrin were removed 2026-12-08; nothing about customers is published any more.)
//   p/k.json     signing in on a new device: each allowed user's GitHub key, locked with that user's own long password (see app.js sealKey)
//   p/stamp.txt  a fingerprint of k.json, so an unchanged shop is not published again (market.mjs appends its prices)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error("usage: node tools/keys.mjs <data dir> <out dir>"); process.exit(2); }
const db = JSON.parse(fs.readFileSync(path.join(src, "db.json"), "utf8"));
const get = (c, id) => { const r = (db[c] || {})[id]; return r && !r.del ? r : null; };
fs.mkdirSync(out, { recursive: true });
const keys = JSON.stringify(((get("settings", "keys") || {}).list || []).filter(e => { const u = get("users", e.u); return u && !u.off; }).map(({ u, n, s, iv, ct, it }) => ({ u, n, s, iv, ct, it })));
fs.writeFileSync(path.join(out, "k.json"), keys);
const stamp = crypto.createHash("sha256").update(keys).update(process.env.APP_SHA || "").digest("hex");
fs.writeFileSync(path.join(out, "stamp.txt"), stamp);
console.log(`keys ${JSON.parse(keys).length}, stamp ${stamp.slice(0, 12)}`);
