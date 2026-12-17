// Keeps the app itself available offline. The data never passes through here: it is in IndexedDB and on GitHub's API.
const V = "vellor-69";
const FILES = ["./", "index.html", "css/app.css?v=44", "css/glass.css?v=2", "js/app.js?v=64", "js/glass.js?v=2", "js/store.js", "js/calc.js?v=27", "js/fi.js?v=1", "js/fi-c.js?v=1", "js/fi-d.js?v=2", "js/fi-e.js?v=1", "js/help.js?v=4", "js/paysvc.js?v=2", "js/jalali.js", "js/vendor/qrcode.min.js", "fonts/vazirmatn-arabic.woff2", "fonts/vazirmatn-latin.woff2", "fonts/marcellus-latin.woff2", "icon-180.png", "logo.jpg", "manifest.webmanifest"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || /\/p\//.test(u.pathname)) return; // the published p/ files are never kept here
  // the newest app when online, the saved one when not
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match("./"))));
});
