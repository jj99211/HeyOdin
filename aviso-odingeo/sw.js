// Aviso de OdinGeo → HeyOdin (15/12/2026). Al cambiar este fichero, las OdinGeo instaladas se actualizan a esta versión:
// guarda solo el aviso y borra las cachés de OdinGeo («odingeo-…»). Nunca toca las de VenB móvil ni las de HeyOdin.
// HeyOdin © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
const VERSION = "odingeo-aviso-1";
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(["index.html", "heyodin.png"].map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("odingeo-") && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => self.clients.matchAll({ type: "window" })).then(cs => cs.forEach(c => c.navigate(c.url).catch(() => {}))));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url), raiz = new URL("./", self.location.href).pathname;
  if (req.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(raiz)) return;
  const clave = req.mode === "navigate" ? "index.html" : req;
  e.respondWith(caches.open(VERSION).then(k => k.match(clave, { ignoreSearch: true })).then(g => g || fetch(req)));
});
