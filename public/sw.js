// Service worker mínimo: permite instalar la app y abrirla sin conexión
// (muestra la última versión guardada). Los datos viven en el teléfono.
// Funciona en la raíz (desarrollo) y en /control-presupuesto/ (GitHub Pages).
const CACHE = "presupuesto-v2";
const INICIO = self.registration.scope; // p. ej. https://earredondo2022.github.io/control-presupuesto/

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(INICIO)) return;
  // Primero la red (siempre la última versión); sin conexión, lo guardado
  e.respondWith(
    fetch(request)
      .then((resp) => {
        const copia = resp.clone();
        caches.open(CACHE).then((c) => c.put(request, copia));
        return resp;
      })
      .catch(() => caches.match(request).then((r) => r || caches.match(INICIO))),
  );
});
