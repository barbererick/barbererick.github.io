// =====================================================================
//  Web pública: servicios, horario, mapa y reservas
// =====================================================================
(async function () {
  const C = window.CONFIG, A = window.API, U = A.U;
  const $ = id => document.getElementById(id);
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Fondo de letras cayendo ----------
  (function fondo() {
    const track = document.createElement('div'); track.className = 'track';
    const tam = [110, 46, 72, 46, 130, 46, 64]; let html = '';
    for (let k = 0; k < 2; k++) for (let r = 0; r < 28; r++) {
      const sz = tam[r % tam.length], ig = sz === 46; let fila = '';
      for (let i = 0; i < 14; i++) fila += ig ? `<span class="ig">@${C.INSTAGRAM}</span>` : `<span class="${(i + r) % 2 ? 'o' : 'f'}">${C.NEGOCIO}</span>`;
      html += `<div class="line" style="font-size:${sz}px;transform:translateX(${-(r * 137) % 600}px)">${fila}</div>`;
    }
    track.innerHTML = html; const rot = document.createElement('div'); rot.className = 'rot'; rot.appendChild(track); $('rain').appendChild(rot);
  })();

  // ---------- Enlaces fijos ----------
  const ig = `https://instagram.com/${C.INSTAGRAM}`;
  $('ig-btn').href = $('ig-btn2').href = ig;
  $('ciudad').textContent = C.CIUDAD;
  $('anio').textContent = new Date().getFullYear();
  $('pie-contacto').innerHTML = `<a href="mailto:${C.EMAIL}">${C.EMAIL}</a> · ${C.CIUDAD}`;

  // Mapa real. Con ?sinmapa se deja el dibujo (para pruebas sin internet).
  const destino = C.DIRECCION ? `${C.DIRECCION}, ${C.CIUDAD.replace(' · ', ', ')}` : `${C.LAT},${C.LNG}`;
  const RUTA = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destino);
  $('como-llegar').href = RUTA;
  if (!location.search.includes('sinmapa')) {
    const f = document.createElement('iframe');
    f.loading = 'lazy'; f.title = 'Mapa de Barber Erick'; f.referrerPolicy = 'no-referrer-when-downgrade';
    f.src = `https://maps.google.com/maps?q=${encodeURIComponent(destino)}&z=17&hl=es&output=embed`;
    $('mapa').querySelector('.fallback')?.remove();          // quita el dibujo, que tapaba el mapa
    $('mapa').querySelector('.pin')?.remove();
    $('mapa').prepend(f);
  }

  // ---------- Cargar datos ----------
  let servicios = [], horario = [], diasLibres = [], especiales = [];
  try {
    await A.iniciar();
    [servicios, horario, diasLibres, especiales] = await Promise.all([A.servicios(), A.horario(), A.diasLibres(), A.especiales().catch(() => [])]);
  } catch (e) {
    $('chips-serv').innerHTML = '<div class="vacio">No se pudieron cargar los servicios. Recarga la página.</div>';
    console.error(e); return;
  }

  $('n-serv').textContent = servicios.length;
  $('desde').textContent = 'desde ' + U.precio(Math.min(...servicios.map(s => s.precio)));

  // ---------- Horario semanal ----------
  const hoy = new Date(), hoyIso = U.iso(hoy), hoyDow = hoy.getDay();
  const tramo = h => !h || !h.abre1 ? 'Cerrado'
    : `<em>${h.abre1.slice(0, 5)} – ${h.cierra1.slice(0, 5)}</em>` + (h.abre2 ? ` · <em>${h.abre2.slice(0, 5)} – ${h.cierra2.slice(0, 5)}</em>` : '');
  const libreHoy = diasLibres.find(d => hoyIso >= d.desde && hoyIso <= d.hasta);
  $('horas-semana').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => {
    const esHoy = d === hoyDow;
    const h = esHoy ? A.horarioDe(hoyIso, horario, especiales) : horario.find(x => x.dia_semana === d), cerrado = !h || !h.abre1;
    return `<li class="${esHoy ? 'today' : ''} ${cerrado ? 'off' : ''}"><span>${DIAS[d]}${esHoy ? ' · Hoy' : ''}</span>
            <span>${esHoy && libreHoy ? 'Hoy no abro' : tramo(h)}</span></li>`;
  }).join('');

  const proximos = diasLibres.filter(d => d.hasta >= hoyIso).slice(0, 3);
  const espProx = especiales.filter(e => e.fecha >= hoyIso).slice(0, 4);
  const fCorta = iso => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  let aviso = '';
  if (proximos.length) aviso += '<b>Días sin abrir:</b> ' + proximos.map(d =>
      (d.desde === d.hasta ? fCorta(d.desde) : `${fCorta(d.desde)} – ${fCorta(d.hasta)}`) + (d.motivo ? ` (${esc(d.motivo)})` : '')).join(' · ');
  if (espProx.length) aviso += (aviso ? '<br>' : '') + '<b>Horario especial:</b> ' + espProx.map(e => `${fCorta(e.fecha)}: ${tramo(e)}`).join(' · ');
  $('libres-aviso').innerHTML = aviso;

  // ---------- ¿Abierto ahora? ----------
  (function estado() {
    const h = A.horarioDe(hoyIso, horario, especiales), m = hoy.getHours() * 60 + hoy.getMinutes();
    const tramos = h && h.abre1 ? [[h.abre1, h.cierra1], [h.abre2, h.cierra2]].filter(t => t[0]).map(t => t.map(U.min)) : [];
    const abierto = !libreHoy && tramos.find(([a, c]) => m >= a && m < c);
    const siguiente = !libreHoy && tramos.find(([a]) => m < a);
    let txt;
    if (abierto) txt = `Abierto ahora · hasta las ${U.hhmm(abierto[1])}`;
    else if (siguiente) txt = `Cerrado ahora · abre a las ${U.hhmm(siguiente[0])}`;
    else txt = 'Cerrado ahora · reserva para otro día';
    $('estado-txt').textContent = `${txt} · Jódar`;
    $('estado-dot').classList.toggle('off', !abierto);
  })();

  // =====================================================================
  //  RESERVAS
  // =====================================================================
  const sel = { serv: null, fecha: null, hora: null };

  let categoria = 'cortes';
  function pintarServicios() {
    $('chips-serv').innerHTML = servicios.filter(s => s.categoria === categoria).map(s => `
      <button class="fila-serv ${sel.serv?.id === s.id ? 'on' : ''}" data-id="${s.id}">
        <span><b>${esc(s.nombre)}${s.destacado ? '<span class="badge">El más pedido</span>' : ''}</b><small>${esc(s.descripcion || '')}</small></span>
        <span class="dur">${U.dur(s.minutos)}</span><span class="pr">${U.precio(s.precio)}</span>
      </button>`).join('');
  }
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    categoria = b.dataset.cat;
    [...$('tabs').children].forEach(x => x.classList.toggle('on', x === b));
    pintarServicios();
  });
  pintarServicios();

  function elegirServicio(id) {
    sel.serv = servicios.find(s => s.id === +id); sel.hora = null;
    pintarServicios(); pintarBarra();
    if (sel.fecha && !['libre', 'pocas'].includes(estadoDia(sel.fecha))) sel.fecha = null;
    pintarDias();
    if (sel.fecha) pintarHoras(); else $('horas').innerHTML = '<div class="vacio">Elige un día.</div>';
    actualizar();
  }
  $('chips-serv').addEventListener('click', e => {
    const c = e.target.closest('.fila-serv'); if (!c) return;
    elegirServicio(c.dataset.id);
    setTimeout(() => $('p2').scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);   // pasa al calendario
  });

  // ---------- Barra fija para reservar (móvil) ----------
  function pintarBarra() {
    $('barra-txt').textContent = sel.serv ? `${sel.serv.nombre} · ${U.precio(sel.serv.precio)}` : 'Reserva tu cita';
  }
  const enReserva = new IntersectionObserver(es => es.forEach(x => $('barra-reservar').classList.toggle('oculta', x.isIntersecting)), { threshold: 0.05 });
  enReserva.observe($('reservar'));
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-reservar]'); if (!b) return;
    elegirServicio(b.dataset.reservar);
    $('reservar').scrollIntoView({ behavior: 'smooth' });
  });

  function diaCerrado(iso) {
    const h = A.horarioDe(iso, horario, especiales);
    return !h || !h.abre1 || diasLibres.some(d => iso >= d.desde && iso <= d.hasta);
  }

  // ---------- Mini calendario: este mes y el que viene ----------
  const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const hoyD = new Date(), hoyIsoR = U.iso(hoyD);
  const limite = U.iso(new Date(hoyD.getFullYear(), hoyD.getMonth() + 2, 0));          // último día del mes que viene
  const limite60 = (() => { const d = new Date(); d.setDate(d.getDate() + 60); return U.iso(d); })();
  let ocupRango = [], mesActivo = 0;
  async function cargarOcupacion() {
    try { ocupRango = await A.ocupadosRango(hoyIsoR, limite); } catch (e) { ocupRango = []; }
  }
  function estadoDia(iso) {
    if (iso < hoyIsoR || iso > limite || iso > limite60) return 'pasado';
    if (diaCerrado(iso)) return 'cerrado';
    const n = A.horasLibres({ fecha: iso, minutos: sel.serv?.minutos || 30, horario, diasLibres, especiales,
      ocupados: ocupRango.filter(o => o.fecha === iso) }).length;
    return n === 0 ? 'completo' : n <= 4 ? 'pocas' : 'libre';
  }
  function pintarDias() {
    let html = '', tabs = '';
    for (let k = 0; k < 2; k++) {
      const primero = new Date(hoyD.getFullYear(), hoyD.getMonth() + k, 1), m = primero.getMonth();
      const nDias = new Date(primero.getFullYear(), m + 1, 0).getDate(), hueco = (primero.getDay() + 6) % 7;
      let celdas = '<button class="md vacio-c" disabled></button>'.repeat(hueco);
      for (let d = 1; d <= nDias; d++) {
        const iso = U.iso(new Date(primero.getFullYear(), m, d)), st = estadoDia(iso);
        const tit = { libre: 'Hay horas libres', pocas: 'Quedan pocas horas', completo: 'Completo', cerrado: 'Cerrado', pasado: '' }[st];
        celdas += `<button class="md ${st} ${iso === hoyIsoR ? 'hoy' : ''} ${sel.fecha === iso ? 'on' : ''}" data-f="${iso}" title="${tit}"
          ${st === 'libre' || st === 'pocas' ? '' : 'disabled'}>${d}</button>`;
      }
      html += `<div class="mini-mes ${k === mesActivo ? 'activo' : ''}"><h5>${MESES[m]}</h5>
        <div class="mini-sem"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
        <div class="mini-dias">${celdas}</div></div>`;
      tabs += `<button class="${k === mesActivo ? 'on' : ''}" data-mes="${k}">${MESES[m]}</button>`;
    }
    $('dias').innerHTML = html; $('mini-tabs').innerHTML = tabs;
  }
  $('mini-tabs').addEventListener('click', e => { const b = e.target.closest('[data-mes]'); if (!b) return; mesActivo = +b.dataset.mes; pintarDias(); });
  $('dias').addEventListener('click', e => {
    const b = e.target.closest('.md'); if (!b || b.disabled) return;
    sel.fecha = b.dataset.f; sel.hora = null;
    $('dias').querySelectorAll('.md').forEach(x => x.classList.toggle('on', x === b));
    if (sel.serv) pintarHoras(); else $('horas').innerHTML = '<div class="vacio">Elige arriba el servicio para ver las horas.</div>';
    actualizar();
  });

  async function pintarHoras() {
    $('horas').innerHTML = '<div class="vacio">Buscando huecos…</div>';
    const pedida = sel.fecha + sel.serv.id;
    let ocupados = [];
    try { ocupados = await A.ocupados(sel.fecha); } catch (e) { $('horas').innerHTML = '<div class="vacio">Error al cargar las horas.</div>'; return; }
    if (pedida !== sel.fecha + sel.serv.id) return;
    const libres = A.horasLibres({ fecha: sel.fecha, minutos: sel.serv.minutos, horario, ocupados, diasLibres, especiales });
    if (!libres.length) { $('horas').innerHTML = '<div class="vacio">No quedan huecos para este servicio ese día. Prueba otro día.</div>'; return; }
    const man = libres.filter(h => U.min(h) < 14 * 60), tar = libres.filter(h => U.min(h) >= 14 * 60);
    const bloque = (t, arr) => arr.length ? `<div class="horas-titulo">${t}</div>` + arr.map(h =>
      `<button class="hora ${sel.hora === h ? 'on' : ''}" data-h="${h}">${h}</button>`).join('') : '';
    $('horas').innerHTML = bloque('Mañana', man) + bloque('Tarde', tar);
  }
  $('horas').addEventListener('click', e => {
    const b = e.target.closest('.hora'); if (!b) return;
    sel.hora = b.dataset.h;
    $('horas').querySelectorAll('.hora').forEach(x => x.classList.toggle('on', x === b));
    actualizar(); $('f-nombre').focus({ preventScroll: true });
  });

  let tocado = false;
  ['f-nombre', 'f-tel'].forEach(id => $(id).addEventListener('input', actualizar));
  $('f-nombre').addEventListener('blur', () => { tocado = true; actualizar(); });

  // ---------- Anti-robots (Cloudflare Turnstile) ----------
  let captcha = null, widget = null;
  const usaCaptcha = !A.DEMO && !!C.TURNSTILE_SITEKEY;
  if (usaCaptcha) {
    window.onTurnstile = () => {
      widget = turnstile.render('#captcha', { sitekey: C.TURNSTILE_SITEKEY, theme: 'dark', language: 'es',
        callback: t => { captcha = t; actualizar(); },
        'expired-callback': () => { captcha = null; actualizar(); },
        'error-callback': () => { captcha = null; actualizar(); } });
    };
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstile&render=explicit';
    sc.async = true; document.head.appendChild(sc);
  }

  // ---------- Avisos al móvil ----------
  const P = window.PUSH;
  function pintarAvisos() {
    const e = P.estado();
    if (e === 'ok') {
      $('avisos').innerHTML = `<label class="aviso-box"><input type="checkbox" id="f-avisos" checked>
        <div><b>🔔 Avisarme en el móvil</b><small>Te llega la confirmación, un recordatorio la tarde antes y otro 2 horas antes. Al confirmar, el móvil te pedirá permiso: pulsa <b>Permitir</b>.</small></div></label>`;
    } else if (e === 'ios-instalar') {
      $('avisos').innerHTML = `<div class="aviso-ios"><b>🔔 ¿Quieres avisos en tu iPhone?</b>
        <ol><li>Pulsa <b>Compartir</b> <span aria-hidden="true">⬆︎</span> abajo en Safari</li><li><b>Añadir a pantalla de inicio</b></li><li>Abre <b>Barber Erick</b> desde el icono y reserva ahí</li></ol>
        Si no, al terminar podrás añadir la cita a tu calendario y te avisará igual.</div>`;
    } else if (e === 'bloqueadas') {
      $('avisos').innerHTML = `<div class="aviso-ios"><b>🔕 Tienes los avisos bloqueados</b> para esta web. Actívalos en el candado ⓘ de la barra de direcciones → Notificaciones → Permitir. Si no, añade la cita a tu calendario al terminar.</div>`;
    } else $('avisos').innerHTML = '';
  }
  pintarAvisos();

  function actualizar() {
    const s = sel.serv;
    $('p1').classList.toggle('hecho', !!s);
    $('p2').classList.toggle('hecho', !!sel.fecha);
    $('p3').classList.toggle('bloq', !sel.fecha || !s); $('p3').classList.toggle('hecho', !!sel.hora);
    $('p4').classList.toggle('bloq', !sel.hora);
    $('r-serv').textContent = s ? s.nombre : '—';
    $('r-dur').textContent = s ? U.dur(s.minutos) : '—';
    $('r-dia').textContent = sel.fecha ? U.fechaLarga(sel.fecha) : '—';
    $('r-hora').textContent = sel.hora ? `${sel.hora} – ${U.hhmm(U.min(sel.hora) + s.minutos)}` : '—';
    $('r-total').textContent = s ? U.precio(s.precio) : '0€';
    const pn = A.problemaNombre($('f-nombre').value);
    $('f-nombre-err').textContent = $('f-nombre').value.trim() && tocado ? (pn || '') : '';
    const datos = !pn && /^[0-9+ ]{9,15}$/.test($('f-tel').value.trim());
    $('btn-reservar').disabled = !(s && sel.fecha && sel.hora && datos && (!usaCaptcha || captcha));
    $('p4').classList.toggle('hecho', datos);
  }

  $('btn-reservar').addEventListener('click', async () => {
    const b = $('btn-reservar'); b.disabled = true; b.textContent = 'Reservando…'; $('r-error').textContent = '';
    // 1) permiso de avisos (tiene que ir justo después del toque)
    let sub = null;
    if ($('f-avisos')?.checked) { try { sub = await P.pedir(); } catch (e) { sub = null; } }
    try {
      const token = await A.reservar({ servicio_id: sel.serv.id, nombre: $('f-nombre').value, telefono: $('f-tel').value,
                         fecha: sel.fecha, hora: sel.hora, nota: $('f-nota').value.trim(), captcha });
      let avisos = false;
      if (sub) { try { if (!sub.demo) await A.avisoCliente(token, sub); avisos = true; } catch (e) { console.error(e); } }
      exito(avisos);
    } catch (e) {
      $('r-error').textContent = e.message.replace(/^.*?: /, '');
      b.textContent = 'Confirmar cita';
      if (usaCaptcha && window.turnstile) { captcha = null; turnstile.reset(widget); }
      if (/coger/.test(e.message)) { sel.hora = null; await cargarOcupacion(); pintarDias(); pintarHoras(); }
      actualizar();
    }
  });

  function exito(avisos) {
    const s = sel.serv, fin = U.hhmm(U.min(sel.hora) + s.minutos);
    $('caja-reserva').innerHTML = `<div class="exito" style="grid-column:1/-1">
      <div class="check">✓</div>
      <h3 class="disp">¡Cita<br>reservada!</h3>
      <p><b>${esc(s.nombre)}</b> · ${U.fechaLarga(sel.fecha)}<br>de ${sel.hora} a ${fin} · ${U.precio(s.precio)}</p>
      <div class="estado-aviso">${avisos ? '🔔 Avisos activados en este móvil' : '🔕 Sin avisos: añádela a tu calendario 👇'}</div>
      <div class="cta">
        <a class="btn" id="btn-gcal" target="_blank" rel="noopener">Añadir a Google Calendar</a>
        <button class="btn ghost" id="btn-ics">Calendario del iPhone / otro</button>
        <a class="btn ghost" href="${RUTA}" target="_blank" rel="noopener">Cómo llegar</a></div>
      <p class="nota-pie" style="margin-top:20px">Con el calendario, tu móvil también te avisa antes de la cita.</p></div>`;
    $('btn-gcal').href = enlaceGoogle(s, sel.fecha, sel.hora, fin);
    $('btn-ics').onclick = () => descargarICS(s, sel.fecha, sel.hora, fin);
  }

  function enlaceGoogle(s, fecha, ini, fin) {
    const f = (d, h) => d.replace(/-/g, '') + 'T' + h.replace(':', '') + '00';
    const q = new URLSearchParams({ action: 'TEMPLATE', text: `${s.nombre} · Barber Erick`,
      dates: `${f(fecha, ini)}/${f(fecha, fin)}`, ctz: 'Europe/Madrid',
      details: `Cita en Barber Erick (${U.precio(s.precio)}). Cómo llegar: ${RUTA}`, location: `Barber Erick, ${C.DIRECCION ? C.DIRECCION + ', ' : ''}${C.CIUDAD}` });
    return 'https://calendar.google.com/calendar/render?' + q;
  }

  function descargarICS(s, fecha, ini, fin) {
    const f = (d, h) => d.replace(/-/g, '') + 'T' + h.replace(':', '') + '00';
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Barber Erick//ES', 'BEGIN:VEVENT',
      `UID:${Date.now()}@barbererick`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;TZID=Europe/Madrid:${f(fecha, ini)}`, `DTEND;TZID=Europe/Madrid:${f(fecha, fin)}`,
      `SUMMARY:${s.nombre} · Barber Erick`, `LOCATION:Barber Erick\\, ${(C.DIRECCION ? C.DIRECCION + ' ' : '') + C.CIUDAD}`, `DESCRIPTION:${RUTA}`,
      'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Cita en Barber Erick', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'cita-barber-erick.ics'; a.click();
  }

  await cargarOcupacion(); pintarDias(); actualizar();
})();
