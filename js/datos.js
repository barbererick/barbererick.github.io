// =====================================================================
//  Capa de datos: Supabase de verdad o MODO DEMO (guarda en el navegador)
// =====================================================================
(function () {
  const C = window.CONFIG;
  const DEMO = !C.SUPABASE_URL || !C.SUPABASE_KEY;

  // ---------- utilidades de fecha/hora (hora local de Madrid) ----------
  const pad = n => String(n).padStart(2, '0');
  const U = {
    iso: d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    min: t => { const [h, m] = t.slice(0, 5).split(':').map(Number); return h * 60 + m; },
    hhmm: m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`,
    fechaLarga: iso => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }),
    dur: m => m < 60 ? `${m} min` : (m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`),
    precio: p => `${Number(p) % 1 ? Number(p).toFixed(2).replace('.', ',') : Number(p)}€`
  };

  // ---------- Reglas de horario (las mismas que en la base de datos) ----------
  function cabe(h, ini, fin) {
    if (!h) return false;
    const a1 = h.abre1 && U.min(h.abre1), c1 = h.cierra1 && U.min(h.cierra1);
    const a2 = h.abre2 && U.min(h.abre2), c2 = h.cierra2 && U.min(h.cierra2);
    if (a1 != null && ini >= a1 && fin <= c1) return true;
    if (a2 != null && ini >= a2 && fin <= c2) return true;
    // servicios largos: empiezan a primera hora y siguen durante el descanso
    if (a1 != null && a2 != null && ini === a1 && fin > c1 && fin <= c2 &&
        (fin - ini) > Math.max(c1 - a1, c2 - a2)) return true;
    return false;
  }

  function horasLibres({ fecha, minutos, horario, ocupados, diasLibres }) {
    const dow = new Date(fecha + 'T12:00').getDay();
    const h = horario.find(x => x.dia_semana === dow);
    if (!h || !h.abre1) return [];
    if (diasLibres.some(d => fecha >= d.desde && fecha <= d.hasta)) return [];
    const ahora = new Date(), hoy = U.iso(ahora);
    const minAhora = ahora.getHours() * 60 + ahora.getMinutes() + 30;
    const out = [];
    const tramos = [[h.abre1, h.cierra1], [h.abre2, h.cierra2]].filter(t => t[0]);
    const desde = U.min(tramos[0][0]), hasta = U.min(tramos[tramos.length - 1][1]);
    for (let t = desde; t + minutos <= hasta; t += C.PASO_MINUTOS) {
      const fin = t + minutos;
      if (!cabe(h, t, fin)) continue;
      if (fecha === hoy && t < minAhora) continue;
      if (ocupados.some(o => t < U.min(o.hora_fin) && fin > U.min(o.hora_inicio))) continue;
      out.push(U.hhmm(t));
    }
    return out;
  }

  // =====================================================================
  //  MODO DEMO
  // =====================================================================
  const SEMILLA = {
    servicios: [
      [1, 'Corte', 'Corte de pelo completo, con dibujo si quieres.', 'cortes', 30, 5],
      [2, 'Corte + barba', 'Corte de pelo completo y arreglo de barba completo.', 'cortes', 45, 6],
      [3, 'Corte VIP', 'Corte completo, barba completa, limpieza de cara y lavado de cabeza.', 'cortes', 60, 8, true],
      [4, 'Corte + lavado', 'Corte de pelo completo con lavado incluido.', 'cortes', 45, 6],
      [5, 'Repaso', 'Repaso del degradado para que siga como el primer día.', 'cortes', 15, 4],
      [6, 'Lavado', 'Lavado de pelo.', 'cortes', 20, 3],
      [7, 'Barba', 'Arreglo de barba completo.', 'barba', 30, 3],
      [8, 'Cejas', 'Perfilado de cejas.', 'barba', 15, 2],
      [9, 'Limpieza de cara', 'Limpieza facial completa.', 'barba', 45, 10],
      [10, 'Tinte', 'Tinte de pelo.', 'color', 120, 10],
      [15, 'Corte + mechas', 'Corte de pelo completo y mechas blancas.', 'color', 240, 30],
      [11, 'Mechas blancas', 'Mechas blancas en todo el pelo, sin corte.', 'color', 180, 25],
      [12, 'Decoloración', 'Decoloración de todo el pelo.', 'color', 240, 28],
      [13, 'Matiz', 'Matiz para las mechas.', 'color', 20, 6],
      [14, 'Crazy color', 'Colores fantasía para mechas o pelo decolorado.', 'color', 15, 3]
    ].map(([id, nombre, descripcion, categoria, minutos, precio, destacado], i) =>
      ({ id, nombre, descripcion, categoria, minutos, precio, destacado: !!destacado, orden: i + 1, activo: true })),
    horario: [0, 1, 2, 3, 4, 5, 6].map(d => d === 0
      ? { dia_semana: 0, abre1: null, cierra1: null, abre2: null, cierra2: null }
      : d === 6 ? { dia_semana: 6, abre1: '10:00', cierra1: '13:00', abre2: null, cierra2: null }
      : { dia_semana: d, abre1: '10:00', cierra1: '13:00', abre2: '16:00', cierra2: '20:00' })
  };

  function demoDB() {
    let db = null;
    try { db = JSON.parse(localStorage.getItem('barber_demo2')); } catch (e) {}
    if (!db) {
      const hoy = new Date(), dd = n => { const d = new Date(hoy); d.setDate(d.getDate() + n); return U.iso(d); };
      const y = hoy.getFullYear();
      db = {
        ...SEMILLA, n: 100,
        diasLibres: [{ id: 1, desde: `${y}-12-31`, hasta: `${y}-12-31`, motivo: 'Nochevieja' },
                     { id: 2, desde: `${y + 1}-01-01`, hasta: `${y + 1}-01-06`, motivo: 'Vacaciones de Reyes' }],
        citas: [
          [dd(0), '10:00', 1, 'Antonio Ruiz', '611 234 567'], [dd(0), '10:30', 3, 'Javi Moreno', '622 345 678'],
          [dd(0), '11:30', 2, 'Raúl Garrido', '633 456 789', 'Fade bajo con raya'], [dd(0), '16:00', 1, 'Dani López', '644 567 890'],
          [dd(0), '17:00', 7, 'Pedro Sánchez', '655 678 901'], [dd(1), '10:00', 10, 'Lucía Martín', '666 789 012'],
          [dd(1), '16:30', 1, 'Manu Torres', '677 890 123']
        ].map(([fecha, h, s, nombre, telefono, nota], i) => {
          const m = SEMILLA.servicios.find(x => x.id === s).minutos;
          return { id: i + 1, servicio_id: s, nombre, telefono, nota: nota || null, fecha, hora_inicio: h,
                   hora_fin: U.hhmm(U.min(h) + m), estado: 'confirmada' };
        })
      };
    }
    return db;
  }
  const guardar = db => { try { localStorage.setItem('barber_demo2', JSON.stringify(db)); } catch (e) {} };
  const espera = v => new Promise(r => setTimeout(() => r(v), 150));

  const demo = {
    servicios: async () => espera(demoDB().servicios.filter(s => s.activo)),
    horario: async () => espera(demoDB().horario),
    diasLibres: async () => espera(demoDB().diasLibres.sort((a, b) => a.desde.localeCompare(b.desde))),
    ocupados: async fecha => espera(demoDB().citas.filter(c => c.fecha === fecha && c.estado === 'confirmada')
      .map(({ hora_inicio, hora_fin }) => ({ hora_inicio, hora_fin }))),
    reservar: async ({ servicio_id, nombre, telefono, fecha, hora, nota }) => {
      const db = demoDB(), s = db.servicios.find(x => x.id === servicio_id);
      if (!nombre || nombre.trim().length < 2) throw new Error('Escribe tu nombre');
      if (!/^[0-9+ ]{9,15}$/.test(telefono.trim())) throw new Error('Teléfono no válido');
      const tel9 = t => t.replace(/[^0-9]/g, '').slice(-9), ahora = new Date();
      const pendientes = db.citas.filter(c => c.estado === 'confirmada' && tel9(c.telefono) === tel9(telefono) &&
        new Date(`${c.fecha}T${c.hora_fin}`) > ahora).length;
      if (pendientes >= 2) throw new Error('Ya tienes 2 citas pendientes. Si necesitas otra, escribe a Erick por Instagram.');
      const libres = horasLibres({ fecha, minutos: s.minutos, horario: db.horario, diasLibres: db.diasLibres,
        ocupados: db.citas.filter(c => c.fecha === fecha && c.estado === 'confirmada') });
      if (!libres.includes(hora)) throw new Error('Esa hora se acaba de coger. Elige otra.');
      const c = { id: ++db.n, servicio_id, nombre: nombre.trim(), telefono: telefono.trim(), nota: nota || null, fecha,
                  hora_inicio: hora, hora_fin: U.hhmm(U.min(hora) + s.minutos), estado: 'confirmada' };
      c.token = 'demo-' + c.id; db.citas.push(c); guardar(db); return espera(c.token);
    },
    // ---- panel ----
    entrar: async () => espera({ email: 'demo@barbererick' }),
    salir: async () => espera(true),
    sesion: async () => espera(sessionStorage.getItem('demo_login') ? { email: 'demo@barbererick' } : null),
    citas: async (desde, hasta) => {
      const db = demoDB();
      return espera(db.citas.filter(c => c.fecha >= desde && c.fecha <= hasta)
        .map(c => ({ ...c, servicios: db.servicios.find(s => s.id === c.servicio_id) }))
        .sort((a, b) => (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio)));
    },
    estadoCita: async (id, estado) => { const db = demoDB(); db.citas.find(c => c.id === id).estado = estado; guardar(db); return espera(true); },
    nuevoDiaLibre: async d => { const db = demoDB(); db.diasLibres.push({ id: ++db.n, ...d }); guardar(db); return espera(true); },
    borrarDiaLibre: async id => { const db = demoDB(); db.diasLibres = db.diasLibres.filter(d => d.id !== id); guardar(db); return espera(true); },
    guardarHorario: async fila => { const db = demoDB(); db.horario = db.horario.map(h => h.dia_semana === fila.dia_semana ? fila : h); guardar(db); return espera(true); },
    avisoCliente: async () => espera(true),
    cambiarClave: async () => espera(true),
    avisoErick: async () => espera(true),
    probarAviso: async () => {
      const r = await navigator.serviceWorker?.ready;
      r?.showNotification('✅ Avisos activados', { body: 'Así te llegarán las citas nuevas (modo demo).', icon: 'img/icono-erick-192.png' });
      return { enviados: 1, moviles: 1 };
    }
  };

  // =====================================================================
  //  SUPABASE
  // =====================================================================
  let sb = null;
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const real = {
    servicios: async () => ok(await sb.from('servicios').select('*').eq('activo', true).order('orden')),
    horario: async () => ok(await sb.from('horario').select('*').order('dia_semana')),
    diasLibres: async () => ok(await sb.from('dias_libres').select('*').gte('hasta', U.iso(new Date())).order('desde')),
    ocupados: async fecha => ok(await sb.rpc('huecos_ocupados', { p_fecha: fecha })),
    reservar: async ({ servicio_id, nombre, telefono, fecha, hora, nota, captcha }) => {
      const { data, error } = await sb.functions.invoke('reservar', { body: { servicio_id, nombre, telefono, fecha, hora, nota, captcha } });
      if (error) {
        let msg = error.message;
        try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch (e) {}
        throw new Error(msg);
      }
      return data.token;
    },
    entrar: async (email, password) => ok(await sb.auth.signInWithPassword({ email, password })).user,
    salir: async () => sb.auth.signOut(),
    sesion: async () => (await sb.auth.getSession()).data.session?.user || null,
    cambiarClave: async password => ok(await sb.auth.updateUser({ password, data: { cambiar_clave: false } })),
    citas: async (desde, hasta) => ok(await sb.from('citas').select('*, servicios(nombre, precio, minutos)')
      .gte('fecha', desde).lte('fecha', hasta).order('fecha').order('hora_inicio')),
    estadoCita: async (id, estado) => ok(await sb.from('citas').update({ estado }).eq('id', id)),
    nuevoDiaLibre: async d => ok(await sb.from('dias_libres').insert(d)),
    borrarDiaLibre: async id => ok(await sb.from('dias_libres').delete().eq('id', id)),
    guardarHorario: async fila => ok(await sb.from('horario').upsert(fila)),
    avisoCliente: async (token, s) => ok(await sb.rpc('guardar_aviso_cliente', { p_token: token, p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth })),
    avisoErick: async s => ok(await sb.rpc('guardar_aviso_erick', { p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth })),
    probarAviso: async () => {
      const { data, error } = await sb.functions.invoke('avisos', { body: { prueba: true } });
      if (error) throw new Error(error.message); return data;
    }
  };

  async function iniciar() {
    if (DEMO) return;
    if (!window.supabase) {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        s.onload = res; s.onerror = rej; document.head.appendChild(s);
      });
    }
    sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
  }

  window.API = { DEMO, U, horasLibres, iniciar, ...(DEMO ? demo : real) };
  if (DEMO) {
    window.API.entrar = async () => { sessionStorage.setItem('demo_login', '1'); return demo.entrar(); };
    window.API.salir = async () => { sessionStorage.removeItem('demo_login'); return true; };
  }
})();
