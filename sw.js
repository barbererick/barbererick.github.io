// Service worker: recibe las notificaciones aunque la web esté cerrada
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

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
