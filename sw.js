// Guarda los archivos de la app para funcionar sin conexión.
// No toca IndexedDB: tus registros no pasan por aquí.
// VERSION la escribe "node herramientas/version.mjs" a partir del contenido.
const VERSION = '8fd3b6e8';
const PREFIJO = 'penultima-';
const CACHE = PREFIJO + VERSION;
const ARCHIVOS = [
  './', 'index.html', 'estilos.css', 'manifest.webmanifest',
  'js/app.js', 'js/calculos.js', 'js/config.js', 'js/datos.js', 'js/fechas.js', 'js/grupo.js', 'js/iconos.js', 'js/logros.js',
  'fonts/tilt-neon.woff2', 'fonts/barlow-sc-500.woff2', 'fonts/barlow-sc-700.woff2',
  'icons/apple-180.png', 'icons/icono-192.png', 'icons/icono-512.png', 'icons/icono-maskable-512.png',
];

self.addEventListener('install', (e) => {
  // Todo o nada, y saltándose la caché HTTP para no mezclar versiones.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  // Solo las cachés viejas de esta app (el dominio de GitHub Pages se comparte con otros proyectos).
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIJO) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  if (e.data === 'actualizar') self.skipWaiting();
  if (e.data === 'version') e.source.postMessage({ version: VERSION });
});

// Avisos del grupo
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* iOS exige mostrar algo siempre */ }
  e.waitUntil(self.registration.showNotification(String(d.titulo || 'La Penúltima'), {
    body: String(d.texto || 'Hay novedades en tu grupo.'), tag: String(d.etiqueta || 'grupo'), renotify: true, icon: 'icons/icono-192.png', lang: 'es',
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((v) => (v[0] ? v[0].focus() : self.clients.openWindow('./'))));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const buscada = request.mode === 'navigate' ? 'index.html' : request;
    return (await c.match(buscada, { ignoreSearch: true })) || fetch(request);
  })());
});
