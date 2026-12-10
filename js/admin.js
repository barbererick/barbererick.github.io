// =====================================================================
//  Panel de Erick: citas del día, días libres y horario
// =====================================================================
(async function () {
  const C = window.CONFIG, A = window.API, U = A.U;
  const $ = id => document.getElementById(id);
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (t, ms = 2200) => { const el = $('toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => el.style.display = 'none', ms); };
  const masDias = (iso, n) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + n); return U.iso(d); };

  // fondo suave
  const tr = document.createElement('div'); tr.className = 'track';
  tr.innerHTML = Array.from({ length: 40 }, (_, r) => `<div class="line" style="font-size:${r % 2 ? 46 : 96}px">${
    Array(12).fill(r % 2 ? `<span class="ig">@${C.INSTAGRAM}</span>` : `<span class="o">${C.NEGOCIO}</span>`).join('')}</div>`).join('');
  const rot = document.createElement('div'); rot.className = 'rot'; rot.appendChild(tr); $('rain').appendChild(rot);

  if (A.DEMO) $('demo-banner').innerHTML = '<div class="demo">Modo demo · los cambios solo se guardan en este navegador</div>';

  await A.iniciar();
  let horario = await A.horario();
  let especiales = await A.especiales().catch(() => []);
  const horarioDia = f => A.horarioDe(f, horario, especiales);

  async function mostrar() {
    const u = await A.sesion();
    const forzar = !!u?.user_metadata?.cambiar_clave;     // primera vez: contraseña temporal
    $('v-login').style.display = u ? 'none' : 'block';
    $('v-clave').style.display = forzar ? 'block' : 'none';
    $('v-panel').style.display = u && !forzar ? 'block' : 'none';
    $('btn-nueva').style.display = u && !forzar && $('pn-citas').classList.contains('on') ? '' : 'none';
    if (forzar) { $('c-cancelar').style.display = 'none'; $('clave-txt').textContent = 'Es tu primera vez: cambia la contraseña temporal por una que solo sepas tú.'; }
    if (u && !forzar) { cargarMes(); cargarLibres(); pintarHorario(); pintarEspeciales(); pintarAvisosErick(); }
  }

  // ---------------- CAMBIAR CONTRASEÑA ----------------
  $('btn-clave').onclick = () => {
    $('v-panel').style.display = 'none'; $('v-clave').style.display = 'block'; $('btn-nueva').style.display = 'none';
    $('c-cancelar').style.display = 'block'; $('clave-txt').textContent = 'Pon una contraseña nueva que solo sepas tú.';
  };
  $('c-cancelar').onclick = () => { $('f-clave').reset(); $('c-error').textContent = ''; mostrar(); };
  $('f-clave').addEventListener('submit', async e => {
    e.preventDefault(); $('c-error').textContent = '';
    const a = $('c-1').value, b = $('c-2').value;
    if (a.length < 10) { $('c-error').textContent = 'Mínimo 10 caracteres'; return; }
    if (a !== b) { $('c-error').textContent = 'No coinciden'; return; }
    try { await A.cambiarClave(a); e.target.reset(); toast('Contraseña guardada'); mostrar(); }
    catch (err) { $('c-error').textContent = err.message; }
  });

  // ---------------- AVISOS EN EL MÓVIL DE ERICK ----------------
  const P = window.PUSH;
  async function pintarAvisosErick() {
    const box = $('avisos-erick'), e = P.estado(), on = await P.activas().catch(() => false);
    box.classList.toggle('off', !on);
    if (on) box.innerHTML = `<div><b>🔔 Avisos activados</b><small>Te llegan las citas nuevas, 30 min antes y la agenda a las 9:00</small></div>
      <div class="acc"><button class="ico" id="probar">Probar</button></div>`;
    else if (e === 'ios-instalar') box.innerHTML = `<div><b>🔕 Avisos desactivados</b><small>En iPhone: Compartir → Añadir a pantalla de inicio y abre «Mis citas» desde el icono</small></div>`;
    else if (e === 'bloqueadas') box.innerHTML = `<div><b>🔕 Avisos bloqueados</b><small>Ajustes del móvil → Apps → Chrome (o «Mis citas») → Notificaciones → Permitir</small></div>`;
    else if (e === 'no-soporta') box.innerHTML = `<div><b>🔕 Este navegador no admite avisos</b><small>Abre el panel con Chrome</small></div>`;
    else box.innerHTML = `<div><b>🔕 Avisos desactivados</b><small>Actívalos para enterarte de cada cita al momento</small></div>
      <div class="acc"><button class="btn sm" id="activar">Activar</button></div>`;
    const act = $('activar'), pro = $('probar');
    if (act) act.onclick = async () => {
      try { const sub = await P.pedir(); if (!sub.demo) await A.avisoErick(sub); toast('Avisos activados'); await pintarAvisosErick(); probar(); }
      catch (err) {
        console.error(err);
        const m = { bloqueadas: 'Has bloqueado los avisos', 'no-soporta': 'Este navegador no admite avisos: usa Chrome', 'sin-claves': 'Falta la clave de avisos en config.js' }[err.message];
        toast(m || ('No se pudieron activar: ' + (err.message || err)), 8000); pintarAvisosErick();
      }
    };
    if (pro) pro.onclick = probar;
  }
  async function probar() {
    try { const r = await A.probarAviso(); toast(r.enviados ? 'Aviso enviado: mira tus notificaciones' : 'No hay ningún móvil activado'); }
    catch (err) { toast('Error al probar: ' + err.message, 8000); }
  }

  // Botón "Instalar como app" (Android / Chrome)
  let instalar = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); instalar = e;
    ['btn-instalar', 'btn-instalar2'].forEach(id => $(id).style.display = 'block');
  });
  ['btn-instalar', 'btn-instalar2'].forEach(id => $(id).onclick = async () => {
    if (!instalar) return; instalar.prompt(); await instalar.userChoice; instalar = null;
    ['btn-instalar', 'btn-instalar2'].forEach(x => $(x).style.display = 'none');
  });

  $('f-login').addEventListener('submit', async e => {
    e.preventDefault(); $('l-error').textContent = '';
    try { await A.entrar($('l-email').value.trim(), $('l-pass').value); mostrar(); }
    catch (err) { $('l-error').textContent = 'Correo o contraseña incorrectos'; }
  });
  $('salir').onclick = async () => { await A.salir(); mostrar(); };

  $('ptabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    [...$('ptabs').children].forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === 'pn-' + b.dataset.p));
    $('btn-nueva').style.display = b.dataset.p === 'citas' ? '' : 'none';
  });

  // ---------------- CALENDARIO DE MES ----------------
  const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  let mesVista = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
  $('m-prev').onclick = () => { mesVista = new Date(mesVista.getFullYear(), mesVista.getMonth() - 1, 1); cargarMes(); };
  $('m-next').onclick = () => { mesVista = new Date(mesVista.getFullYear(), mesVista.getMonth() + 1, 1); cargarMes(); };
  $('m-hoy').onclick = () => { const d = new Date(); mesVista = new Date(d.getFullYear(), d.getMonth(), 1); cargarMes(); };
  $('d-volver').onclick = () => verMes();

  function verMes() { $('vista-dia').style.display = 'none'; $('vista-mes').style.display = 'block'; cargarMes(); }
  function verDia(f) { dia = f; $('vista-mes').style.display = 'none'; $('vista-dia').style.display = 'block'; cargarCitas(); scrollTo(0, 0); }

  async function cargarMes() {
    if ($('vista-dia').style.display === 'block') { cargarCitas(); return; }
    const y = mesVista.getFullYear(), m = mesVista.getMonth();
    $('m-titulo').textContent = `${MESES[m]} ${y !== new Date().getFullYear() ? y : ''}`.trim();
    // la cuadrícula empieza en lunes y tiene 6 semanas
    const primero = new Date(y, m, 1), desfase = (primero.getDay() + 6) % 7;
    const ini = new Date(y, m, 1 - desfase), fin = new Date(ini); fin.setDate(ini.getDate() + 41);
    let citas = [], libres = [];
    try { [citas, libres, especiales] = await Promise.all([A.citas(U.iso(ini), U.iso(fin)), A.diasLibres(), A.especiales()]); }
    catch (e) { $('cal').innerHTML = `<div class="vacio" style="grid-column:1/-1">${esc(e.message)}</div>`; return; }
    const hoy = U.iso(new Date()), porDia = {};
    for (const c of citas) if (c.estado !== 'cancelada') (porDia[c.fecha] = porDia[c.fecha] || []).push(c);
    let html = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(ini); d.setDate(ini.getDate() + i);
      const f = U.iso(d), lista = porDia[f] || [];
      const h = horarioDia(f), esp = especiales.find(e => e.fecha === f);
      const libre = libres.find(l => f >= l.desde && f <= l.hasta);
      const cerrado = !h || !h.abre1 || libre;
      const cls = ['dia-c', d.getMonth() !== m && 'fuera', f === hoy && 'hoy', f < hoy && 'pasado', cerrado && 'cerrado'].filter(Boolean).join(' ');
      let chips = '';
      if (libre) chips = `<span class="chip-c libre">${esc(libre.motivo || 'Libre')}</span>`;
      else if (esp && !esp.abre1) chips = `<span class="chip-c esp">Cerrado</span>`;
      else {
        if (esp) chips += `<span class="chip-c esp">${esp.abre1.slice(0, 2)}–${(esp.cierra2 || esp.cierra1).slice(0, 2)}h</span>`;
        chips += lista.slice(0, 3).map(c => `<span class="chip-c ${c.estado}"><b>${c.hora_inicio.slice(0, 5)}</b><i> ${esc(c.nombre.split(' ')[0])}</i></span>`).join('');
        if (lista.length > 3) chips += `<span class="chip-c mas">+${lista.length - 3}</span>`;
      }
      html += `<button class="${cls}" data-f="${f}"><span class="n">${d.getDate()}</span>${chips}</button>`;
    }
    $('cal').innerHTML = html;
    const delMes = citas.filter(c => c.estado !== 'cancelada' && +c.fecha.slice(5, 7) === m + 1 && +c.fecha.slice(0, 4) === y);
    const dias = new Set(delMes.map(c => c.fecha)).size;
    $('m-resumen').innerHTML = `<div><b>${delMes.length}</b><span>Citas</span></div>
      <div><b>${U.precio(delMes.reduce((t, c) => t + Number(c.servicios?.precio || 0), 0))}</b><span>Caja del mes</span></div>
      <div><b>${dias}</b><span>Días con citas</span></div>`;
  }
  $('cal').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) verDia(b.dataset.f); });

  // ---------------- CITAS DE UN DÍA ----------------
  let dia = U.iso(new Date()), citasDia = [], servicios = [];
  $('d-prev').onclick = () => { dia = masDias(dia, -1); cargarCitas(); };
  $('d-next').onclick = () => { dia = masDias(dia, 1); cargarCitas(); };

  const dentro = (h, c) => { const i = c.hora_inicio.slice(0, 5), f = c.hora_fin.slice(0, 5);
    return !!h?.abre1 && ((i >= h.abre1.slice(0, 5) && f <= h.cierra1.slice(0, 5)) || (!!h.abre2 && i >= h.abre2.slice(0, 5) && f <= h.cierra2.slice(0, 5))
      || (!!h.abre2 && i === h.abre1.slice(0, 5) && f <= h.cierra2.slice(0, 5))); };
  async function cargarCitas() {
    const hoy = U.iso(new Date());
    $('d-titulo').textContent = dia === hoy ? 'Hoy' : dia === masDias(hoy, 1) ? 'Mañana' : dia === masDias(hoy, -1) ? 'Ayer'
      : new Date(dia + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
    $('lista-citas').innerHTML = '<div class="vacio">Cargando…</div>';
    let citas;
    try { citas = await A.citas(dia, dia); } catch (e) { $('lista-citas').innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
    const libres = await A.diasLibres();
    const bloqueado = libres.find(d => dia >= d.desde && dia <= d.hasta);
    const h = horarioDia(dia), esp = especiales.find(e => e.fecha === dia);
    citasDia = citas;
    const activas = citas.filter(c => c.estado !== 'cancelada');

    $('d-n').textContent = activas.length;
    $('d-caja').textContent = U.precio(activas.reduce((t, c) => t + Number(c.servicios?.precio || 0), 0));
    const huecos = bloqueado ? [] : A.horasLibres({ fecha: dia, minutos: 30, horario, diasLibres: libres, especiales,
      ocupados: activas.map(c => ({ hora_inicio: c.hora_inicio, hora_fin: c.hora_fin })) });
    $('d-libre').textContent = huecos[0] || '—';
    $('no-trabajo-dia').style.display = bloqueado || !h?.abre1 ? 'none' : '';
    $('horario-dia').style.display = bloqueado ? 'none' : '';
    const tr = x => x && x.abre1 ? `${x.abre1.slice(0, 5)}–${x.cierra1.slice(0, 5)}` + (x.abre2 ? ` · ${x.abre2.slice(0, 5)}–${x.cierra2.slice(0, 5)}` : '') : 'Cerrado';
    document.querySelector('.esp-aviso')?.remove();
    if (esp) $('lista-citas').insertAdjacentHTML('beforebegin', `<div class="esp-aviso">Horario especial este día: ${tr(esp)}</div>`);

    if (bloqueado) { $('lista-citas').innerHTML = `<div class="vacio">Día libre${bloqueado.motivo ? ': ' + esc(bloqueado.motivo) : ''}. No se puede reservar.</div>`; }
    else if (!h || !h.abre1) { $('lista-citas').innerHTML = '<div class="vacio">Cerrado.</div>'; }
    else if (!citas.length) { $('lista-citas').innerHTML = '<div class="vacio">Sin citas todavía.</div>'; }
    else {
      let html = '', puesto = false;
      for (const c of citas) {
        if (!puesto && h.cierra1 && h.abre2 && U.min(c.hora_inicio) >= U.min(h.abre2)) {
          html += `<div class="descanso">Descanso ${h.cierra1.slice(0, 5)} – ${h.abre2.slice(0, 5)}</div>`; puesto = true;
        }
        const tel = (c.telefono || '').replace(/[^0-9+]/g, ''), wa = tel.startsWith('+') ? tel.slice(1) : '34' + tel;
        const msg = encodeURIComponent(`Hola ${c.nombre}, te recuerdo tu cita en Barber Erick a las ${c.hora_inicio.slice(0, 5)}. ¡Te espero!`);
        html += `<div class="cita ${c.estado}">
          <div class="h">${c.hora_inicio.slice(0, 5)}<small>${c.hora_fin.slice(0, 5)}</small></div>
          <div><b>${esc(c.nombre)}</b>${c.estado === 'confirmada' && !dentro(h, c) ? '<span class="fuera-tag">Fuera de horario</span>' : ''}<p>${esc(c.servicios?.nombre)} · ${U.precio(c.servicios?.precio || 0)}${c.telefono ? ' · ' + esc(c.telefono) : ''}</p>
            ${c.nota ? `<p class="nota">“${esc(c.nota)}”</p>` : ''}</div>
          ${c.estado === 'hecha' ? '<div class="estado-tag hecha-tag">✓ Corte realizado</div>' : c.estado === 'cancelada' ? '<div class="estado-tag cancel-tag">Cancelada</div>' : ''}
          ${tel ? `<div class="acc acc-contacto">
            <a class="ico" href="tel:${tel}">📞 Llamar</a>
            <a class="ico" href="https://wa.me/${wa}?text=${msg}" target="_blank" rel="noopener">💬 WhatsApp</a>
          </div>` : ''}
          <div class="acc acc-cita">
            ${c.estado === 'confirmada' ? `<button class="ico" data-mover="${c.id}">🕒 Cambiar hora</button>
            <button class="ico ok" data-est="hecha" data-id="${c.id}">✓ Corte realizado</button>
            <button class="ico no" data-est="cancelada" data-id="${c.id}">✕ Cancelar corte</button>`
            : `<button class="ico" data-est="confirmada" data-id="${c.id}">↩ Volver a pendiente</button>`}
          </div></div>`;
      }
      $('lista-citas').innerHTML = html;
    }
  }
  $('lista-citas').addEventListener('click', async e => {
    const mv = e.target.closest('[data-mover]'); if (mv) { abrirCambio(+mv.dataset.mover); return; }
    const b = e.target.closest('[data-est]'); if (!b) return;
    const c = citasDia.find(x => x.id === +b.dataset.id);
    if (b.dataset.est === 'cancelada' && !confirm(`¿Cancelar el corte de ${c?.nombre || 'este cliente'}? El hueco quedará libre y al cliente le llegará un aviso si los tiene activados.`)) return;
    if (b.dataset.est === 'hecha' && !confirm(`¿Marcar el corte de ${c?.nombre || 'este cliente'} como realizado?`)) return;
    try {
      await A.estadoCita(+b.dataset.id, b.dataset.est); cargarCitas();
      if (b.dataset.est === 'cancelada' && c) avisarWhatsApp(c, `Hola ${c.nombre}, te escribo de Barber Erick: tu cita del ${fechaTxt(c.fecha)} a las ${c.hora_inicio.slice(0, 5)} queda cancelada. Si quieres, reserva otra en ${location.origin}${location.pathname.replace('admin.html', '')}`, 'Cita cancelada');
      else toast({ hecha: 'Corte realizado ✓', confirmada: 'Vuelve a estar pendiente' }[b.dataset.est] || 'Hecho');
    } catch (err) { toast(err.message, 6000); }
  });

  // ---------------- HORARIO DE UN DÍA CONCRETO ----------------
  const opcHoras = v => { let o = '<option value="">—</option>'; for (let m = 7 * 60; m <= 22 * 60; m += 15) { const t = U.hhmm(m); o += `<option ${t === v ? 'selected' : ''}>${t}</option>`; } return o; };
  $('horario-dia').onclick = () => {
    const esp = especiales.find(e => e.fecha === dia), h = horarioDia(dia) || {};
    const v = t => t ? t.slice(0, 5) : '';
    $('modal-caja').innerHTML = `<h3 class="disp">Horario del día</h3>
      <p class="sub">${fechaTxt(dia)}. Solo cambia este día; el resto de semanas siguen igual.${esp ? '' : ' Ahora tiene el horario normal.'}</p>
      <label>Mañana</label><div class="tr2"><select id="e-a1">${opcHoras(v(h.abre1))}</select><span>a</span><select id="e-c1">${opcHoras(v(h.cierra1))}</select></div>
      <label>Tarde (déjala en — si no trabajas por la tarde)</label><div class="tr2"><select id="e-a2">${opcHoras(v(h.abre2))}</select><span>a</span><select id="e-c2">${opcHoras(v(h.cierra2))}</select></div>
      <div class="error" id="e-error"></div>
      <div class="acc2">${esp ? '<button class="btn ghost" id="e-normal">Volver al normal</button>' : '<button class="btn ghost" id="e-cancelar">Cancelar</button>'}<button class="btn" id="e-guardar">Guardar</button></div>`;
    $('modal').style.display = 'flex';
    if ($('e-cancelar')) $('e-cancelar').onclick = cerrarModal;
    if ($('e-normal')) $('e-normal').onclick = async () => { await A.borrarEspecial(dia); cerrarModal(); toast('Vuelve al horario normal'); especiales = await A.especiales(); cargarCitas(); pintarEspeciales(); };
    $('e-guardar').onclick = async () => {
      const q = id => $(id).value || null;
      const f = { fecha: dia, abre1: q('e-a1'), cierra1: q('e-c1'), abre2: q('e-a2'), cierra2: q('e-c2') };
      if (!f.abre2 || !f.cierra2) { f.abre2 = null; f.cierra2 = null; }
      if (!f.abre1 || !f.cierra1) { if (f.abre2) { f.abre1 = f.abre2; f.cierra1 = f.cierra2; f.abre2 = f.cierra2 = null; } else { f.abre1 = f.cierra1 = null; } }
      if (f.abre1 && (f.cierra1 <= f.abre1 || (f.abre2 && (f.abre2 < f.cierra1 || f.cierra2 <= f.abre2)))) { $('e-error').textContent = 'Revisa las horas'; return; }
      const fuera = citasDia.filter(c => c.estado === 'confirmada' && !(f.abre1 && ((c.hora_inicio.slice(0, 5) >= f.abre1 && c.hora_fin.slice(0, 5) <= f.cierra1) || (f.abre2 && c.hora_inicio.slice(0, 5) >= f.abre2 && c.hora_fin.slice(0, 5) <= f.cierra2))));
      if (fuera.length && !confirm(`${fuera.length} cita${fuera.length > 1 ? 's quedan' : ' queda'} fuera del horario nuevo. No se borran: muévelas con «Cambiar» o avisa al cliente. ¿Guardar igualmente?`)) return;
      try { await A.guardarEspecial(f); cerrarModal(); toast(f.abre1 ? 'Horario del día guardado' : 'Ese día queda cerrado'); especiales = await A.especiales(); cargarCitas(); pintarEspeciales(); }
      catch (err) { $('e-error').textContent = err.message; }
    };
  };
  async function pintarEspeciales() {
    const hoy = U.iso(new Date()), l = especiales.filter(e => e.fecha >= hoy);
    const tr = x => x.abre1 ? `${x.abre1.slice(0, 5)}–${x.cierra1.slice(0, 5)}` + (x.abre2 ? ` · ${x.abre2.slice(0, 5)}–${x.cierra2.slice(0, 5)}` : '') : 'Cerrado';
    $('lista-especiales').innerHTML = l.length ? l.map(e => `<div class="item"><div><b>${fechaTxt(e.fecha)}</b><br><small>${tr(e)}</small></div>
      <button class="ico" data-borra-esp="${e.fecha}">Quitar</button></div>`).join('') : '<div class="vacio">Ningún día con horario especial.</div>';
  }
  $('lista-especiales').addEventListener('click', async e => {
    const b = e.target.closest('[data-borra-esp]'); if (!b) return;
    await A.borrarEspecial(b.dataset.borraEsp); especiales = await A.especiales(); toast('Vuelve al horario normal'); pintarEspeciales(); cargarMes();
  });

  // ---------------- CAMBIAR UNA CITA ----------------
  const fechaTxt = f => new Date(f + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const waLink = (tel, msg) => { const t = tel.replace(/[^0-9+]/g, ''); return `https://wa.me/${t.startsWith('+') ? t.slice(1) : '34' + t}?text=${encodeURIComponent(msg)}`; };
  const cerrarModal = () => { $('modal').style.display = 'none'; };
  $('modal').addEventListener('click', e => { if (e.target.id === 'modal') cerrarModal(); });

  function avisarWhatsApp(c, msg, titulo, texto) {
    if (!c.telefono) { cerrarModal(); toast(titulo); return; }
    $('modal-caja').innerHTML = `<h3 class="disp">${titulo}</h3>
      <p class="sub">${texto || `Si ${esc(c.nombre)} tiene los avisos activados ya le ha llegado una notificación. Para asegurarte, mándale también un WhatsApp:`}</p>
      <div class="acc2"><a class="btn" href="${waLink(c.telefono, msg)}" target="_blank" rel="noopener" id="m-wa">Avisar por WhatsApp</a>
      <button class="btn ghost" id="m-ok">Listo</button></div>`;
    $('modal').style.display = 'flex';
    $('m-ok').onclick = cerrarModal; $('m-wa').addEventListener('click', () => setTimeout(cerrarModal, 300));
  }

  async function abrirCambio(id) {
    const c = citasDia.find(x => x.id === id); if (!c) return;
    if (!servicios.length) servicios = await A.servicios();
    const sel = { fecha: c.fecha, hora: c.hora_inicio.slice(0, 5), serv: c.servicio_id };
    $('modal-caja').innerHTML = `<h3 class="disp">Cambiar cita</h3>
      <p class="sub">${esc(c.nombre)} · ahora: ${fechaTxt(c.fecha)} a las ${c.hora_inicio.slice(0, 5)}</p>
      <label>Servicio</label><select id="m-serv">${servicios.map(s => `<option value="${s.id}" ${s.id === c.servicio_id ? 'selected' : ''}>${esc(s.nombre)} · ${U.dur(s.minutos)} · ${U.precio(s.precio)}</option>`).join('')}</select>
      <label>Día</label><input type="date" id="m-fecha" value="${c.fecha}">
      <label>Horas libres</label><div class="horas" id="m-horas"></div>
      <label>…u otra hora (aunque esté fuera de horario)</label><select id="m-otra"><option value="">—</option></select>
      <div class="error" id="m-error"></div>
      <div class="acc2"><button class="btn ghost" id="m-cancelar">Cancelar</button><button class="btn" id="m-guardar">Guardar y avisar</button></div>`;
    for (let m = 7 * 60; m <= 21 * 60 + 45; m += 15) $('m-otra').insertAdjacentHTML('beforeend', `<option>${U.hhmm(m)}</option>`);
    $('modal').style.display = 'flex';

    async function pintarHoras() {
      const sv = servicios.find(s => s.id === sel.serv);
      $('m-horas').innerHTML = '<div class="vacio">Buscando…</div>';
      const [delDia, libres] = await Promise.all([A.citas(sel.fecha, sel.fecha), A.diasLibres()]);
      const ocupados = delDia.filter(o => o.id !== c.id && o.estado === 'confirmada').map(o => ({ hora_inicio: o.hora_inicio, hora_fin: o.hora_fin }));
      const horas = A.horasLibres({ fecha: sel.fecha, minutos: sv.minutos, horario, ocupados, diasLibres: libres, especiales });
      $('m-horas').innerHTML = horas.length ? horas.map(h => `<button class="hora ${h === sel.hora ? 'on' : ''}" data-h="${h}">${h}</button>`).join('')
        : '<div class="vacio">Ese día no hay huecos libres para este servicio. Puedes elegir otra hora abajo.</div>';
    }
    $('m-serv').onchange = e => { sel.serv = +e.target.value; pintarHoras(); };
    $('m-fecha').onchange = e => { if (e.target.value) { sel.fecha = e.target.value; pintarHoras(); } };
    $('m-horas').onclick = e => { const b = e.target.closest('.hora'); if (!b) return; sel.hora = b.dataset.h; $('m-otra').value = '';
      $('m-horas').querySelectorAll('.hora').forEach(x => x.classList.toggle('on', x === b)); };
    $('m-otra').onchange = e => { if (e.target.value) { sel.hora = e.target.value; $('m-horas').querySelectorAll('.hora').forEach(x => x.classList.remove('on')); } };
    $('m-cancelar').onclick = cerrarModal;
    $('m-guardar').onclick = async () => {
      if (sel.fecha === c.fecha && sel.hora === c.hora_inicio.slice(0, 5) && sel.serv === c.servicio_id) { cerrarModal(); return; }
      $('m-guardar').disabled = true; $('m-error').textContent = '';
      try {
        await A.moverCita(c.id, { fecha: sel.fecha, hora_inicio: sel.hora, servicio_id: sel.serv });
        const sv = servicios.find(s => s.id === sel.serv);
        dia = sel.fecha; cargarCitas();
        avisarWhatsApp({ ...c }, `Hola ${c.nombre}, te escribo de Barber Erick: he cambiado tu cita. Ahora es el ${fechaTxt(sel.fecha)} a las ${sel.hora} (${sv.nombre}). ¡Te espero!`, 'Cita cambiada');
      } catch (err) { $('m-error').textContent = err.message; $('m-guardar').disabled = false; }
    };
    pintarHoras();
  }

  // ---------------- NUEVA CITA (la apunta Erick) ----------------
  $('btn-nueva').onclick = () => abrirNueva();
  async function abrirNueva() {
    if (!servicios.length) servicios = await A.servicios();
    const enDia = $('vista-dia').style.display !== 'none';
    const sel = { fecha: enDia ? dia : U.iso(new Date()), hora: '', serv: servicios[0].id };
    $('modal-caja').innerHTML = `<h3 class="disp">Nueva cita</h3>
      <p class="sub">Para clientes que te piden cita por WhatsApp, en persona o por teléfono.</p>
      <label>Nombre del cliente</label><input id="n-nombre" maxlength="60" autocomplete="off" placeholder="Ej: Juan">
      <label>Teléfono <span class="opc">(opcional)</span></label><input id="n-tel" type="tel" inputmode="tel" maxlength="15" placeholder="600 000 000">
      <label>Servicio</label><select id="n-serv">${servicios.map(s => `<option value="${s.id}">${esc(s.nombre)} · ${U.dur(s.minutos)} · ${U.precio(s.precio)}</option>`).join('')}</select>
      <label>Día</label><input type="date" id="n-fecha" value="${sel.fecha}">
      <label>Horas libres</label><div class="horas" id="n-horas"></div>
      <label>…u otra hora (aunque esté fuera de horario)</label><select id="n-otra"><option value="">—</option></select>
      <label>Nota <span class="opc">(opcional)</span></label><textarea id="n-nota" maxlength="200"></textarea>
      <div class="error" id="n-error"></div>
      <div class="acc2"><button class="btn ghost" id="n-cancelar">Cancelar</button><button class="btn" id="n-guardar">Guardar cita</button></div>`;
    for (let m = 7 * 60; m <= 21 * 60 + 45; m += 15) $('n-otra').insertAdjacentHTML('beforeend', `<option>${U.hhmm(m)}</option>`);
    $('modal').style.display = 'flex';

    async function pintarHoras() {
      const sv = servicios.find(s => s.id === sel.serv);
      $('n-horas').innerHTML = '<div class="vacio">Buscando…</div>';
      const [delDia, libres] = await Promise.all([A.citas(sel.fecha, sel.fecha), A.diasLibres()]);
      const ocupados = delDia.filter(o => o.estado === 'confirmada').map(o => ({ hora_inicio: o.hora_inicio, hora_fin: o.hora_fin }));
      const horas = A.horasLibres({ fecha: sel.fecha, minutos: sv.minutos, horario, ocupados, diasLibres: libres, especiales });
      if (!horas.includes(sel.hora) && !$('n-otra').value) sel.hora = '';
      $('n-horas').innerHTML = horas.length ? horas.map(h => `<button class="hora ${h === sel.hora ? 'on' : ''}" data-h="${h}">${h}</button>`).join('')
        : '<div class="vacio">Ese día no hay huecos libres para este servicio. Puedes elegir otra hora abajo.</div>';
    }
    $('n-serv').onchange = e => { sel.serv = +e.target.value; pintarHoras(); };
    $('n-fecha').onchange = e => { if (e.target.value) { sel.fecha = e.target.value; pintarHoras(); } };
    $('n-horas').onclick = e => { const b = e.target.closest('.hora'); if (!b) return; sel.hora = b.dataset.h; $('n-otra').value = '';
      $('n-horas').querySelectorAll('.hora').forEach(x => x.classList.toggle('on', x === b)); };
    $('n-otra').onchange = e => { sel.hora = e.target.value; $('n-horas').querySelectorAll('.hora').forEach(x => x.classList.remove('on')); };
    $('n-cancelar').onclick = cerrarModal;
    $('n-guardar').onclick = async () => {
      const nombre = $('n-nombre').value.trim(), tel = $('n-tel').value.trim();
      const err = t => { $('n-error').textContent = t; };
      if (nombre.length < 2) return err('Escribe el nombre del cliente');
      if (tel && !/^[0-9+ ]{9,15}$/.test(tel)) return err('El teléfono tiene que tener 9 cifras (o déjalo vacío)');
      if (!sel.hora) return err('Elige una hora');
      $('n-guardar').disabled = true; err('');
      const sv = servicios.find(s => s.id === sel.serv);
      try {
        const c = await A.nuevaCita({ servicio_id: sel.serv, nombre, telefono: tel, fecha: sel.fecha, hora_inicio: sel.hora,
                                      nota: $('n-nota').value.trim(), minutos: sv.minutos });
        verDia(sel.fecha);
        const web = location.origin + location.pathname.replace('admin.html', '');
        avisarWhatsApp({ nombre: c.nombre, telefono: tel },
          `Hola ${c.nombre}, te confirmo tu cita en Barber Erick: ${fechaTxt(sel.fecha)} a las ${sel.hora} (${sv.nombre}). ¡Te espero! ${web}`,
          'Cita apuntada ✓', `Ya está en tu calendario. Si quieres, mándale a ${esc(c.nombre)} la confirmación por WhatsApp:`);
      } catch (e) { err(e.message); $('n-guardar').disabled = false; }
    };
    pintarHoras();
  }
  $('no-trabajo-dia').onclick = async () => {
    if (!confirm('¿Marcar este día como libre? Nadie más podrá reservar. Las citas que ya hay NO se borran: avísales tú.')) return;
    await A.nuevoDiaLibre({ desde: dia, hasta: dia, motivo: 'Día libre' }); toast('Día bloqueado'); cargarCitas(); cargarLibres();
  };

  // ---------------- DÍAS LIBRES ----------------
  async function cargarLibres() {
    const l = await A.diasLibres();
    const f = iso => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
    $('lista-libres').innerHTML = l.length ? l.map(d => `<div class="item"><div><b>${d.desde === d.hasta ? f(d.desde) : f(d.desde) + ' → ' + f(d.hasta)}</b><br>
      <small>${esc(d.motivo || 'Sin motivo')}</small></div><button class="ico" data-borrar="${d.id}">Quitar</button></div>`).join('')
      : '<div class="vacio">No tienes días libres marcados.</div>';
  }
  $('lista-libres').addEventListener('click', async e => {
    const b = e.target.closest('[data-borrar]'); if (!b) return;
    await A.borrarDiaLibre(+b.dataset.borrar); toast('Día abierto otra vez'); cargarLibres(); cargarMes();
  });
  $('lb-desde').addEventListener('change', () => { if (!$('lb-hasta').value || $('lb-hasta').value < $('lb-desde').value) $('lb-hasta').value = $('lb-desde').value; });
  $('f-libre').addEventListener('submit', async e => {
    e.preventDefault(); $('lb-error').textContent = '';
    const d = { desde: $('lb-desde').value, hasta: $('lb-hasta').value, motivo: $('lb-motivo').value.trim() || null };
    if (d.hasta < d.desde) { $('lb-error').textContent = 'La fecha final es anterior a la inicial'; return; }
    const ya = await A.citas(d.desde, d.hasta), n = ya.filter(c => c.estado === 'confirmada').length;
    if (n && !confirm(`Ya hay ${n} cita${n > 1 ? 's' : ''} esos días. Se bloquean los días pero esas citas siguen: avísales tú. ¿Seguir?`)) return;
    try { await A.nuevoDiaLibre(d); e.target.reset(); toast('Días bloqueados'); cargarLibres(); cargarMes(); }
    catch (err) { $('lb-error').textContent = err.message; }
  });
  document.querySelectorAll('[data-rapido]').forEach(b => b.onclick = async () => {
    const f = masDias(U.iso(new Date()), +b.dataset.rapido);
    await A.nuevoDiaLibre({ desde: f, hasta: f, motivo: 'Día libre' }); toast('Día bloqueado'); cargarLibres(); cargarMes();
  });

  // ---------------- HORARIO ----------------
  function pintarHorario() {
    const v = t => t ? t.slice(0, 5) : '';
    const OPC = ['<option value="">—</option>'];
    for (let m = 7 * 60; m <= 22 * 60; m += 15) OPC.push(`<option>${U.hhmm(m)}</option>`);
    const sel = (cls, val) => `<select class="${cls}">${OPC.join('').replace(`<option>${val}</option>`, `<option selected>${val}</option>`)}</select>`;
    $('tabla-h').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => {
      const h = horario.find(x => x.dia_semana === d) || { dia_semana: d };
      return `<tr data-d="${d}"><td>${DIAS[d]}<br><label><input type="checkbox" class="abierto" ${h.abre1 ? 'checked' : ''}> Abro</label></td>
        <td><div class="tr">${sel('a1', v(h.abre1))}${sel('c1', v(h.cierra1))}</div>
            <div class="tr" style="margin-top:6px">${sel('a2', v(h.abre2))}${sel('c2', v(h.cierra2))}</div></td></tr>`;
    }).join('');
  }
  $('g-horario').onclick = async () => {
    const filas = [...$('tabla-h').querySelectorAll('tr')].map(tr => {
      const q = c => tr.querySelector('.' + c).value || null, ab = tr.querySelector('.abierto').checked;
      return { dia_semana: +tr.dataset.d, abre1: ab ? q('a1') : null, cierra1: ab ? q('c1') : null,
               abre2: ab && q('a2') && q('c2') ? q('a2') : null, cierra2: ab && q('a2') && q('c2') ? q('c2') : null };
    });
    const mal = filas.find(f => f.abre1 && (!f.cierra1 || f.cierra1 <= f.abre1 || (f.abre2 && (f.abre2 < f.cierra1 || f.cierra2 <= f.abre2))));
    if (mal) { toast(`Revisa las horas del ${DIAS[mal.dia_semana]}`); return; }
    try { for (const f of filas) await A.guardarHorario(f); horario = await A.horario(); toast('Horario guardado'); cargarMes(); }
    catch (err) { toast(err.message); }
  };

  mostrar();
})();
