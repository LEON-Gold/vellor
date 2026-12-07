// Keeps the app itself available offline. The data never passes through here: it is in IndexedDB and on GitHub's API.
const V = "vellor-47";
const FILES = ["./", "index.html", "css/app.css?v=31", "js/app.js?v=42", "js/store.js", "js/portal-crypto.js", "js/calc.js?v=23", "js/jalali.js", "js/vendor/qrcode.min.js", "fonts/vazirmatn-arabic.woff2", "fonts/vazirmatn-latin.woff2", "fonts/marcellus-latin.woff2", "icon-180.png", "logo.jpg", "manifest.webmanifest"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || /\/(p|hesab)\//.test(u.pathname)) return; // «حساب من» and its files are never kept here
  // the newest app when online, the saved one when not
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match("./"))));
});
