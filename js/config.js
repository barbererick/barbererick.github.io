// =====================================================================
//  CONFIGURACIÓN · lo único que tienes que tocar
// =====================================================================
window.CONFIG = {
  // Supabase → Project Settings → API  (si lo dejas vacío, la web va en MODO DEMO)
  SUPABASE_URL: 'https://nvlkzoylkrztbabkpkks.supabase.co',
  SUPABASE_KEY: 'sb_publishable_NebyrVtg7Ef_-d15MyK3Rw_kqQUzC-b',          // la clave "anon public", NUNCA la service_role

  // Notificaciones: la clave PÚBLICA que genera  npx web-push generate-vapid-keys
  VAPID_PUBLICA: 'BCFAdmCjXFkVhpRROQHaLuBhOjvhbe1uWWLcWOOz-xn-VHXQia6OxtEDrvL18G32Uf0YKygjCKWPkMa0Mi7mSzg',

  // Anti-robots de Cloudflare (Turnstile): la "Site Key" (pública)
  TURNSTILE_SITEKEY: '0x4AAAAAAGoEkU5jRP22MdCL',

  NEGOCIO:   'Barber Erick',
  INSTAGRAM: 'baarbeer_eeriick',
  EMAIL:     'baarbeer.eeriick@gmail.com',
  CIUDAD:    'Jódar, 23500 · Jaén',
  // Dirección exacta de la barbería (calle y número). Si está vacía se usan LAT/LNG.
  DIRECCION: '',
  MAPS_URL:  'https://maps.app.goo.gl/psbAvJV8syCGpVhj6',
  LAT: 37.830458,
  LNG: -3.3360077,

  PASO_MINUTOS: 15,          // cada cuánto salen horas para elegir
  DIAS_A_LA_VISTA: 30        // cuántos días se pueden reservar por adelantado
};
