// =====================================================================
//  Notificaciones: comprobar si el móvil puede, pedir permiso y suscribirse
// =====================================================================
window.PUSH = (function () {
  const C = window.CONFIG;
  const ua = navigator.userAgent;
  const esIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const soporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  // 'ok' | 'ios-instalar' | 'no-soporta' | 'bloqueadas' | 'sin-claves'
  function estado() {
    if (!C.VAPID_PUBLICA && !window.API?.DEMO) return 'sin-claves';
    if (esIOS && !instalada) return 'ios-instalar';
    if (!soporta) return 'no-soporta';
    if (Notification.permission === 'denied') return 'bloqueadas';
    return 'ok';
  }

  let reg = null;
  async function registrar() {
    if (!('serviceWorker' in navigator)) return null;
    if (!reg) { reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); reg.update().catch(() => {}); }
    return reg;
  }

  const b64 = s => {
    const p = '='.repeat((4 - s.length % 4) % 4), raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
  };

  // Debe llamarse justo al pulsar un botón (los móviles lo exigen)
  async function pedir() {
    const e = estado();
    if (e !== 'ok') throw new Error(e);
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') throw new Error('bloqueadas');
    if (window.API?.DEMO && !C.VAPID_PUBLICA) { try { localStorage.setItem('demo_push', '1'); } catch (e) {} return { demo: true }; }
    const r = await registrar(); await navigator.serviceWorker.ready;
    let sub = await r.pushManager.getSubscription();
    if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(C.VAPID_PUBLICA) });
    const j = sub.toJSON();
    return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth };
  }

  async function activas() {
    if (window.API?.DEMO && !C.VAPID_PUBLICA) { try { return Notification.permission === 'granted' && localStorage.getItem('demo_push') === '1'; } catch (e) { return false; } }
    if (!soporta || Notification.permission !== 'granted') return false;
    const r = await registrar(); return !!(r && await r.pushManager.getSubscription());
  }

  registrar().catch(() => {});
  return { esIOS, instalada, soporta, estado, pedir, activas, registrar };
})();
