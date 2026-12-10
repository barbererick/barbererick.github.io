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

  // Horario que toca un día: el especial de esa fecha si lo hay, si no el semanal
  const horarioDe = (fecha, horario, especiales = []) =>
    especiales.find(e => e.fecha === fecha) || horario.find(x => x.dia_semana === new Date(fecha + 'T12:00').getDay());

  function horasLibres({ fecha, minutos, horario, ocupados, diasLibres, especiales = [] }) {
    const h = horarioDe(fecha, horario, especiales);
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

  // ---------- Nombre formal (las mismas reglas que la base de datos) ----------
  const PROHIBIDAS = new Set(('test prueba pruebas asdf asd qwerty xxx aaa nombre apellido apellidos anonimo anonima nadie fake falso falsa ' +
    'hola adios yo tu cliente usuario admin null undefined puta puto putas mierda polla coño cono cabron cabrona gilipollas imbecil ' +
    'idiota subnormal maricon zorra follar culo pene caca pedo tonto tonta capullo pringado mamon hijoputa joder cojones chocho teta ' +
    'tetas nazi retrasado payaso bobo boba').split(' '));
  const normalizar = t => (t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  function problemaNombre(t) {
    const n = normalizar(t).replace(/ñ/g, 'n');
    if (!/^[a-z]+([ '-][a-z]+)+$/.test(n)) return 'Escribe tu nombre y apellido, solo con letras (por ejemplo: Juan García).';
    for (const w of n.split(/[ '-]/)) {
      if (PROHIBIDAS.has(w)) return 'Ese nombre no es válido. Escribe tu nombre y apellido reales.';
      if ((w.length > 1 && !/[aeiouy]/.test(w)) || /(.)\1\1/.test(w)) return 'Ese nombre no parece real. Escribe tu nombre y apellido.';
    }
    const pal = n.split(' ');
    if (pal[0].length < 2 || pal[pal.length - 1].length < 2) return 'Escribe tu nombre y apellido completos.';
    if (n.length > 50) return 'El nombre es demasiado largo.';
    return null;
  }
  const bonito = t => t.trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[ '-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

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
    try { db = JSON.parse(localStorage.getItem('barber_demo3')); } catch (e) {}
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
          [dd(1), '16:30', 1, 'Manu Torres', '677 890 123'],
          [dd(2), '10:00', 2, 'Sergio Ortega', '688 901 234'], [dd(2), '17:30', 5, 'Iván Ruiz', '699 012 345'],
          [dd(3), '11:00', 3, 'Álvaro Gil', '610 123 456'], [dd(6), '16:00', 15, 'Marta López', '621 234 567'],
          [dd(7), '10:30', 1, 'Hugo Peña', '632 345 678'], [dd(7), '12:00', 8, 'Pablo Díaz', '643 456 789'],
          [dd(7), '18:00', 2, 'Rubén Cano', '654 567 890'], [dd(8), '10:00', 1, 'Adrián Mora', '665 678 901'],
          [dd(9), '16:30', 3, 'Jorge Vela', '676 789 012'], [dd(13), '17:00', 1, 'Nico Ramos', '687 890 123']
        ].filter(([f]) => new Date(f + 'T12:00').getDay() !== 0).map(([fecha, h, s, nombre, telefono, nota], i) => {
          const m = SEMILLA.servicios.find(x => x.id === s).minutos;
          return { id: i + 1, servicio_id: s, nombre, telefono, nota: nota || null, fecha, hora_inicio: h,
                   hora_fin: U.hhmm(U.min(h) + m), estado: 'confirmada' };
        })
      };
    }
    return db;
  }
  const guardar = db => { try { localStorage.setItem('barber_demo3', JSON.stringify(db)); } catch (e) {} };
  const espera = v => new Promise(r => setTimeout(() => r(v), 150));

  const demo = {
    servicios: async () => espera(demoDB().servicios.filter(s => s.activo)),
    horario: async () => espera(demoDB().horario),
    diasLibres: async () => espera(demoDB().diasLibres.sort((a, b) => a.desde.localeCompare(b.desde))),
    especiales: async () => espera((demoDB().especiales || []).sort((a, b) => a.fecha.localeCompare(b.fecha))),
    guardarEspecial: async e => { const db = demoDB(); db.especiales = (db.especiales || []).filter(x => x.fecha !== e.fecha).concat([e]); guardar(db); return espera(true); },
    borrarEspecial: async f => { const db = demoDB(); db.especiales = (db.especiales || []).filter(x => x.fecha !== f); guardar(db); return espera(true); },
    ocupados: async fecha => espera(demoDB().citas.filter(c => c.fecha === fecha && c.estado === 'confirmada')
      .map(({ hora_inicio, hora_fin }) => ({ hora_inicio, hora_fin }))),
    ocupadosRango: async (desde, hasta) => espera(demoDB().citas.filter(c => c.fecha >= desde && c.fecha <= hasta && c.estado === 'confirmada')
      .map(({ fecha, hora_inicio, hora_fin }) => ({ fecha, hora_inicio, hora_fin }))),
    reservar: async ({ servicio_id, nombre, telefono, fecha, hora, nota }) => {
      const db = demoDB(), s = db.servicios.find(x => x.id === servicio_id);
      const pn = problemaNombre(nombre); if (pn) throw new Error(pn);
      nombre = bonito(nombre);
      if (!/^[0-9+ ]{9,15}$/.test(telefono.trim())) throw new Error('Teléfono no válido');
      const tel9 = t => t.replace(/[^0-9]/g, '').slice(-9), ahora = new Date();
      const mias2 = db.citas.filter(c => c.estado === 'confirmada' && new Date(`${c.fecha}T${c.hora_fin}`) > ahora &&
        (tel9(c.telefono || '') === tel9(telefono) || normalizar(c.nombre) === normalizar(nombre)))
        .sort((a, b) => (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio));
      if (mias2.length >= 2) throw new Error(`Ya tienes 2 citas pendientes (${mias2.map(c => `${c.fecha.slice(8, 10)}/${c.fecha.slice(5, 7)} a las ${c.hora_inicio.slice(0, 5)}`).join(' y ')}). Cuando pase una podrás pedir otra. Si necesitas cambiarlas, escribe a Erick.`);
      const mias = JSON.parse(localStorage.getItem('demo_mis_reservas') || '[]').filter(r => Date.now() - r.t < 30 * 864e5 &&
        db.citas.some(c => c.id === r.id && c.estado !== 'cancelada'));
      if (mias.length >= 5) throw new Error('Desde este móvil ya se han hecho 5 reservas este mes. Si necesitas otra, escribe a Erick por Instagram.');
      const libres = horasLibres({ fecha, minutos: s.minutos, horario: db.horario, diasLibres: db.diasLibres, especiales: db.especiales || [],
        ocupados: db.citas.filter(c => c.fecha === fecha && c.estado === 'confirmada') });
      if (!libres.includes(hora)) throw new Error('Esa hora se acaba de coger. Elige otra.');
      const c = { id: ++db.n, servicio_id, nombre: nombre.trim(), telefono: telefono.trim(), nota: nota || null, fecha,
                  hora_inicio: hora, hora_fin: U.hhmm(U.min(hora) + s.minutos), estado: 'confirmada' };
      c.token = 'demo-' + c.id; db.citas.push(c); guardar(db);
      try { localStorage.setItem('demo_mis_reservas', JSON.stringify(mias.concat([{ id: c.id, t: Date.now() }]))); } catch (e) {}
      return espera(c.token);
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
    nuevaCita: async ({ servicio_id, nombre, telefono, fecha, hora_inicio, nota }) => {
      const db = demoDB(), sv = db.servicios.find(x => x.id === servicio_id);
      const fin = U.hhmm(U.min(hora_inicio) + sv.minutos);
      const choca = db.citas.some(o => o.estado === 'confirmada' && o.fecha === fecha &&
        U.min(hora_inicio) < U.min(o.hora_fin) && U.min(fin) > U.min(o.hora_inicio));
      if (choca) throw new Error('Esa hora se pisa con otra cita');
      const c = { id: ++db.n, servicio_id, nombre: bonito(nombre), telefono: telefono || null, nota: nota || null, fecha,
                  hora_inicio, hora_fin: fin, estado: 'confirmada', origen: 'erick' };
      db.citas.push(c); guardar(db); return espera(c);
    },
    moverCita: async (id, { fecha, hora_inicio, servicio_id }) => {
      const db = demoDB(), c = db.citas.find(x => x.id === id), sv = db.servicios.find(x => x.id === servicio_id);
      const fin = U.hhmm(U.min(hora_inicio) + sv.minutos);
      const choca = db.citas.some(o => o.id !== id && o.estado === 'confirmada' && o.fecha === fecha &&
        U.min(hora_inicio) < U.min(o.hora_fin) && U.min(fin) > U.min(o.hora_inicio));
      if (choca) throw new Error('Esa hora se pisa con otra cita');
      Object.assign(c, { fecha, hora_inicio, hora_fin: fin, servicio_id }); guardar(db); return espera(true);
    },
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
    especiales: async () => ok(await sb.from('horario_especial').select('*').gte('fecha', U.iso(new Date(Date.now() - 40 * 864e5))).order('fecha')),
    guardarEspecial: async e => ok(await sb.from('horario_especial').upsert(e)),
    borrarEspecial: async f => ok(await sb.from('horario_especial').delete().eq('fecha', f)),
    ocupados: async fecha => ok(await sb.rpc('huecos_ocupados', { p_fecha: fecha })),
    ocupadosRango: async (desde, hasta) => ok(await sb.rpc('huecos_rango', { p_desde: desde, p_hasta: hasta })),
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
    nuevaCita: async ({ servicio_id, nombre, telefono, fecha, hora_inicio, nota, minutos }) => {
      const { data, error } = await sb.from('citas').insert({ servicio_id, nombre: nombre.trim(), telefono: telefono || null,
        nota: nota || null, fecha, hora_inicio, hora_fin: U.hhmm(U.min(hora_inicio) + minutos), origen: 'erick' }).select().single();
      if (error) throw new Error(/exclusion|sin_solapes/.test(error.message) ? 'Esa hora se pisa con otra cita'
        : /telefono/.test(error.message) ? 'Teléfono no válido (9 cifras) o déjalo vacío' : error.message);
      return data;
    },
    moverCita: async (id, { fecha, hora_inicio, servicio_id }) => {
      const { error } = await sb.from('citas').update({ fecha, hora_inicio, servicio_id }).eq('id', id);
      if (error) throw new Error(/exclusion|sin_solapes/.test(error.message) ? 'Esa hora se pisa con otra cita' : error.message);
      return true;
    },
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

  window.API = { DEMO, U, horasLibres, horarioDe, problemaNombre, iniciar, ...(DEMO ? demo : real) };
  if (DEMO) {
    window.API.entrar = async () => { sessionStorage.setItem('demo_login', '1'); return demo.entrar(); };
    window.API.salir = async () => { sessionStorage.removeItem('demo_login'); return true; };
  }
})();
