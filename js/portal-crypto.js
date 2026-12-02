// «حساب من»'s locks (2026-12-02). Each customer's page is a file on the public site, but encrypted: only their own link
// (`hesab/#<party id>.<secret>`) holds the key, and the file's name is a hash of both, so nobody can find or read another
// customer's file. The same secret signs what a customer sends back (their missing details), so the shop app can tell a
// genuine message from a made-up one. Works the same in the browser and in Node (the builder on GitHub Actions).
const C = globalThis.crypto, enc = new TextEncoder(), dec = new TextDecoder();
const sha = async s => new Uint8Array(await C.subtle.digest("SHA-256", enc.encode(s)));
const hex = u => [...u].map(b => b.toString(16).padStart(2, "0")).join("");
export const b64u = u => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export const unb64u = s => { const t = atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };

/** a new secret for a customer's link: 128 random bits */
export const newSecret = () => b64u(C.getRandomValues(new Uint8Array(16)));
/** the file a customer's page is published under */
export const fileOf = async (pid, secret) => hex(await sha(`vellor-portal-file|${pid}|${secret}`)).slice(0, 40);
const aesKey = async secret => C.subtle.importKey("raw", await sha(`vellor-portal-key|${secret}`), "AES-GCM", false, ["encrypt", "decrypt"]);

export async function seal(secret, obj) {
  const iv = C.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await C.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), enc.encode(JSON.stringify(obj))));
  return b64u(iv) + "." + b64u(ct);
}
export async function open(secret, text) {
  const [iv, ct] = String(text).trim().split(".");
  return JSON.parse(dec.decode(await C.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) }, await aesKey(secret), unb64u(ct))));
}

const hmacKey = async secret => C.subtle.importKey("raw", await sha(`vellor-portal-sign|${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
export const sign = async (secret, text) => b64u(new Uint8Array(await C.subtle.sign("HMAC", await hmacKey(secret), enc.encode(text)))).slice(0, 22);
/** what a customer sends (`k`: "fill" = their missing details, "order" = an order), signed with their link's secret */
export async function packMsg(pid, secret, k, data) {
  const body = b64u(enc.encode(JSON.stringify({ p: pid, k, f: data, t: Date.now(), n: b64u(C.getRandomValues(new Uint8Array(6))) })));
  return body + "." + await sign(secret, body);
}
export const packFill = (pid, secret, fields) => packMsg(pid, secret, "fill", fields);
/** the shop's side: reads a sent pack; `secretOf(pid)` gives that customer's current secret. null when it is not genuine */
export async function unpackFill(pack, secretOf) {
  try {
    const [body, sig] = String(pack).split("."), j = JSON.parse(dec.decode(unb64u(body))), s = secretOf(j.p);
    if (!s || sig !== await sign(s, body)) return null;
    return { k: "fill", ...j };
  } catch { return null; }
}
