/**
 * ============================================================
 *  Voglia Mantenimiento — sw.js (service worker)
 *  Guarda la app en el celular para que abra sin señal.
 *
 *  - Al instalarse guarda todos los archivos de la app.
 *  - Los archivos de la app salen de lo guardado (abre al instante
 *    y sin señal). Los datos NO pasan por acá: van al backend
 *    (Apps Script) y la cola sin señal está en js/cola.js.
 *  - VERSION y ARCHIVOS los escribe herramientas/actualizar_sw.js
 *    (correrlo antes de publicar): si cambia un archivo cambia la
 *    versión, y los celulares bajan la app nueva solos.
 * ============================================================
 */
// <<GENERADO: no editar a mano — node herramientas/actualizar_sw.js>>
const VERSION = 'aab3de64a998';
const ARCHIVOS = [
  './',
  'css/estilos.css',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icono-192.png',
  'icons/icono-512.png',
  'icons/icono-maskable-512.png',
  'icons/logo-voglia.png',
  'img/plano-planta.svg',
  'index.html',
  'js/ajustes-cola.js',
  'js/almacen.js',
  'js/api.js',
  'js/app.js',
  'js/cola.js',
  'js/config.js',
  'js/datos/dibujos-maquinas.js',
  'js/datos/planos.js',
  'js/estado.js',
  'js/fotos.js',
  'js/graficos.js',
  'js/instalar.js',
  'js/notificaciones.js',
  'js/pantallas/admin.js',
  'js/pantallas/cobros.js',
  'js/pantallas/cuenta.js',
  'js/pantallas/electricista.js',
  'js/pantallas/falla.js',
  'js/pantallas/fallas.js',
  'js/pantallas/historial.js',
  'js/pantallas/indicadores.js',
  'js/pantallas/ingreso.js',
  'js/pantallas/inicio.js',
  'js/pantallas/maquinas.js',
  'js/pantallas/pendientes.js',
  'js/pantallas/planta.js',
  'js/pantallas/preventivo.js',
  'js/pantallas/registro.js',
  'js/pantallas/reparacion.js',
  'js/pantallas/reportar.js',
  'js/pantallas/repuestos.js',
  'js/pantallas/stock.js',
  'js/pantallas/tareas.js',
  'js/pantallas/total.js',
  'js/pantallas/trabajos.js',
  'js/repuestos-ui.js',
  'js/ui.js',
  'manifest.json'
];
// <</GENERADO>>

const CACHE = 'voglia-app-' + VERSION;

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  // Borra las versiones viejas de la app
  ev.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('voglia-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ---------- Notificaciones (Firebase Cloud Messaging, 05/12/2026) ----------
// El backend manda solo "data" (titulo, cuerpo, url) y la notificación la arma este
// service worker: así llega aunque la app esté cerrada y sin cargar la librería de Firebase acá.
self.addEventListener('push', (ev) => {
  let p = {};
  try { p = ev.data ? ev.data.json() : {}; } catch (e) { p = { data: { cuerpo: ev.data ? ev.data.text() : '' } }; }
  const d = p.data || (p.notification ? { titulo: p.notification.title, cuerpo: p.notification.body } : p);
  ev.waitUntil(self.registration.showNotification(d.titulo || 'Voglia Mantenimiento', {
    body: d.cuerpo || '', icon: 'icons/icono-192.png', badge: 'icons/favicon-32.png',
    data: { url: d.url || '#/inicio' }, vibrate: [120, 60, 120]
  }));
});

// Tocar la notificación abre la app (o la trae al frente) en la pantalla del aviso
self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  const destino = new URL((ev.notification.data && ev.notification.data.url) || '#/inicio', self.registration.scope).href;
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
    const abierta = ventanas.find((v) => v.url.startsWith(self.registration.scope));
    if (abierta) return abierta.focus().then((v) => (v && v.navigate ? v.navigate(destino) : v));
    return self.clients.openWindow(destino);
  }));
});

self.addEventListener('fetch', (ev) => {
  const pedido = ev.request;
  if (pedido.method !== 'GET') return; // el backend se llama con POST: no se toca
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return; // fotos de Drive, backend, etc.

  // Abrir la app (cualquier dirección dentro de la app) → index.html guardado
  if (pedido.mode === 'navigate') {
    ev.respondWith(caches.match('index.html').then((r) => r || fetch(pedido)));
    return;
  }
  // Archivos de la app: primero lo guardado; si no está, de internet (y se guarda)
  ev.respondWith(
    caches.match(pedido, { ignoreSearch: true }).then((guardado) => guardado || fetch(pedido).then((resp) => {
      if (resp.ok) {
        const copia = resp.clone();
        caches.open(CACHE).then((c) => c.put(pedido, copia));
      }
      return resp;
    }))
  );
});
