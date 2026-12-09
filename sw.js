// Service worker: recibe las notificaciones aunque la web esté cerrada
// v2: la web siempre se pide nueva al servidor, para que nadie se quede con una versión vieja
let habiaVersionAnterior = false;
self.addEventListener('install', () => { habiaVersionAnterior = !!self.registration.active; self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(self.clients.claim().then(() => {
    // Si había una versión vieja, recarga una vez las pestañas/app abiertas para que cojan la nueva.
    // (no se espera aquí dentro: si no, la recarga y la activación se bloquearían entre sí)
    if (habiaVersionAnterior) self.clients.matchAll({ type: 'window' })
      .then(ws => ws.forEach(w => w.navigate(w.url).catch(() => {})));
  }));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;   // Supabase, Google... no se tocan
  // (se pide por la URL: una petición de navegación no se puede copiar con opciones nuevas)
  e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => fetch(r)));
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'Barber Erick', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Barber Erick', {
    body: d.body || '',
    icon: 'img/icono-192.png',
    badge: 'img/icono-192.png',
    tag: d.tag,
    renotify: !!d.tag,
    vibrate: [200, 100, 200],
    data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(x => x.url.split('?')[0] === url.split('?')[0]);
    return w ? w.focus() : clients.openWindow(url);
  }));
});
