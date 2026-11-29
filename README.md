# حسابداری گالری ولور

Vellor gallery's own accounting app (2026-11-29), written from scratch: no build step, plain ES modules.

- `index.html`, `css/app.css`, `js/app.js` (screens), `js/calc.js` (money and gold arithmetic), `js/store.js` (data), `js/jalali.js` (Persian calendar), `sw.js` (offline).
- Data: on each device in IndexedDB, shared through `db.json` and `photos/` in the PRIVATE repo `LEON-Gold/vellor-data` via the GitHub API. Each device needs a fine-grained key with Contents read/write on that repo only, or the owner's «لینک اتصال دستگاه دیگر». The public app repo holds no data.
- Users: one owner (everything), sellers (sale and buy invoices, parties; no profit, expenses or settings). PINs are stored hashed (PBKDF2).
- Test: `node tests/app.test.mjs` (Chrome; two phones against a stand-in GitHub); `WIDTH=1366` runs it as a Windows laptop browser. `SHOT_DIR=<dir>` saves screenshots.
- Layout: phone = bottom tabs; ≥900px = fixed side menu (248px) with every page, content up to 1120px, invoice totals beside the form. Motion is opacity/transform only (page enter 0.22s, headline numbers count up 0.6s), off under prefers-reduced-motion; no backdrop blur (weak PCs).
- Publish: push this repo; GitHub Pages serves it at https://leon-gold.github.io/vellor/.
