// sw.js — Service worker para uso sin conexión.
// - En la instalación se precachea la app y los datos, así una sola visita
//   basta para que funcione sin red (la primera carga de la página no pasa
//   por el worker, por eso no se puede confiar solo en la caché de paso).
// - En uso: "red primero, caché de respaldo" para todas las peticiones GET del
//   mismo origen. Con red siempre se sirve la versión fresca (y se guarda).
const CACHE = "tc-v1";
const PRECACHE = [
  "./", "index.html", "style.css", "manifest.json",
  "js/app.state.js", "js/app.utils.js", "js/app.dom.js", "js/app.scoring.js",
  "js/app.pistas.js", "js/app.markdown.js", "js/app.render.js", "js/app.actions.js", "js/app.apuntes.js",
  "js/app.events.js", "js/app.init.js",
  "data/meta.json", "data/preguntas.json", "data/casos.json",
  "docs/apuntes/index.json",
  // Pistas: un fichero por tema; los que aún no existan fallan sin consecuencias.
  "data/pistas/index.json",
  ...["A", "B", "C", "D", "E", "F", "G", "H"].map((l) => `data/pistas/${l}.json`),
  ...[
    "00-plan-de-estudio", "A-derecho-civil", "B-derecho-mercantil", "C-derecho-laboral",
    "D-derecho-fiscal", "E1-contabilidad-costes-finanzas", "E2-pagos-seguros-comercial",
    "F-acceso-mercados", "G-normas-explotacion-tecnicas", "H-seguridad-vial", "videos",
  ].map((f) => `docs/apuntes/${f}.md`),
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) =>
      // Una a una: si falla un archivo no se pierde el resto.
      Promise.all(PRECACHE.map((p) =>
        fetch(p, { cache: "no-cache" }).then((r) => (r.ok ? c.put(p, r) : null)).catch(() => null)
      ))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    // "no-cache": revalida siempre con el servidor. Sin esto el navegador puede servir de su
    // caché HTTP una mezcla de ficheros viejos y nuevos tras una actualización.
    fetch(req, { cache: "no-cache" })
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || Response.error()))
  );
});
