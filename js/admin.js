// =====================================================================
//  Panel de Erick: citas del día, días libres y horario
// =====================================================================
(async function () {
  const C = window.CONFIG, A = window.API, U = A.U;
  const $ = id => document.getElementById(id);
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = t => { const el = $('toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => el.style.display = 'none', 2200); };
  const masDias = (iso, n) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + n); return U.iso(d); };

  // fondo suave
  const tr = document.createElement('div'); tr.className = 'track';
  tr.innerHTML = Array.from({ length: 40 }, (_, r) => `<div class="line" style="font-size:${r % 2 ? 46 : 96}px">${
    Array(12).fill(r % 2 ? `<span class="ig">@${C.INSTAGRAM}</span>` : `<span class="o">${C.NEGOCIO}</span>`).join('')}</div>`).join('');
  const rot = document.createElement('div'); rot.className = 'rot'; rot.appendChild(tr); $('rain').appendChild(rot);

  if (A.DEMO) $('demo-banner').innerHTML = '<div class="demo">Modo demo · los cambios solo se guardan en este navegador</div>';

  await A.iniciar();
  let horario = await A.horario();

  async function mostrar() {
    const u = await A.sesion();
    const forzar = !!u?.user_metadata?.cambiar_clave;     // primera vez: contraseña temporal
    $('v-login').style.display = u ? 'none' : 'block';
    $('v-clave').style.display = forzar ? 'block' : 'none';
    $('v-panel').style.display = u && !forzar ? 'block' : 'none';
    if (forzar) { $('c-cancelar').style.display = 'none'; $('clave-txt').textContent = 'Es tu primera vez: cambia la contraseña temporal por una que solo sepas tú.'; }
    if (u && !forzar) { cargarCitas(); cargarLibres(); pintarHorario(); pintarAvisosErick(); }
  }

  // ---------------- CAMBIAR CONTRASEÑA ----------------
  $('btn-clave').onclick = () => {
    $('v-panel').style.display = 'none'; $('v-clave').style.display = 'block';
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
      catch (err) { toast(err.message === 'bloqueadas' ? 'Has bloqueado los avisos' : 'No se pudieron activar'); pintarAvisosErick(); }
    };
    if (pro) pro.onclick = probar;
  }
  async function probar() {
    try { const r = await A.probarAviso(); toast(r.enviados ? 'Aviso enviado: mira tus notificaciones' : 'No hay ningún móvil activado'); }
    catch (err) { toast('Error: ' + err.message); }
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
  });

  // ---------------- CITAS ----------------
  let dia = U.iso(new Date());
  $('d-prev').onclick = () => { dia = masDias(dia, -1); cargarCitas(); };
  $('d-next').onclick = () => { dia = masDias(dia, 1); cargarCitas(); };

  async function cargarCitas() {
    const hoy = U.iso(new Date());
    $('d-titulo').textContent = dia === hoy ? 'Hoy' : dia === masDias(hoy, 1) ? 'Mañana' : dia === masDias(hoy, -1) ? 'Ayer'
      : new Date(dia + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
    $('lista-citas').innerHTML = '<div class="vacio">Cargando…</div>';
    let citas;
    try { citas = await A.citas(dia, dia); } catch (e) { $('lista-citas').innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
    const libres = await A.diasLibres();
    const bloqueado = libres.find(d => dia >= d.desde && dia <= d.hasta);
    const h = horario.find(x => x.dia_semana === new Date(dia + 'T12:00').getDay());
    const activas = citas.filter(c => c.estado !== 'cancelada');

    $('d-n').textContent = activas.length;
    $('d-caja').textContent = U.precio(activas.reduce((t, c) => t + Number(c.servicios?.precio || 0), 0));
    const huecos = bloqueado ? [] : A.horasLibres({ fecha: dia, minutos: 30, horario, diasLibres: libres,
      ocupados: activas.map(c => ({ hora_inicio: c.hora_inicio, hora_fin: c.hora_fin })) });
    $('d-libre').textContent = huecos[0] || '—';
    $('no-trabajo-dia').style.display = bloqueado || !h?.abre1 ? 'none' : '';

    if (bloqueado) { $('lista-citas').innerHTML = `<div class="vacio">Día libre${bloqueado.motivo ? ': ' + esc(bloqueado.motivo) : ''}. No se puede reservar.</div>`; }
    else if (!h || !h.abre1) { $('lista-citas').innerHTML = '<div class="vacio">Cerrado.</div>'; }
    else if (!citas.length) { $('lista-citas').innerHTML = '<div class="vacio">Sin citas todavía.</div>'; }
    else {
      let html = '', puesto = false;
      for (const c of citas) {
        if (!puesto && h.cierra1 && h.abre2 && U.min(c.hora_inicio) >= U.min(h.abre2)) {
          html += `<div class="descanso">Descanso ${h.cierra1.slice(0, 5)} – ${h.abre2.slice(0, 5)}</div>`; puesto = true;
        }
        const tel = c.telefono.replace(/[^0-9+]/g, ''), wa = tel.startsWith('+') ? tel.slice(1) : '34' + tel;
        const msg = encodeURIComponent(`Hola ${c.nombre}, te recuerdo tu cita en Barber Erick a las ${c.hora_inicio.slice(0, 5)}. ¡Te espero!`);
        html += `<div class="cita ${c.estado}">
          <div class="h">${c.hora_inicio.slice(0, 5)}<small>${c.hora_fin.slice(0, 5)}</small></div>
          <div><b>${esc(c.nombre)}</b><p>${esc(c.servicios?.nombre)} · ${U.precio(c.servicios?.precio || 0)} · ${esc(c.telefono)}</p>
            ${c.nota ? `<p class="nota">“${esc(c.nota)}”</p>` : ''}</div>
          <div class="acc">
            <a class="ico" href="tel:${tel}" title="Llamar">Llamar</a>
            <a class="ico" href="https://wa.me/${wa}?text=${msg}" target="_blank" rel="noopener" title="WhatsApp">WhatsApp</a>
            ${c.estado === 'confirmada' ? `<button class="ico" data-est="hecha" data-id="${c.id}" title="Hecha">✓</button>
            <button class="ico" data-est="cancelada" data-id="${c.id}" title="Cancelar">✕</button>`
            : `<button class="ico" data-est="confirmada" data-id="${c.id}">Deshacer</button>`}
          </div></div>`;
      }
      $('lista-citas').innerHTML = html;
    }
  }
  $('lista-citas').addEventListener('click', async e => {
    const b = e.target.closest('[data-est]'); if (!b) return;
    if (b.dataset.est === 'cancelada' && !confirm('¿Cancelar esta cita? El hueco quedará libre para otro.')) return;
    try { await A.estadoCita(+b.dataset.id, b.dataset.est); toast(b.dataset.est === 'cancelada' ? 'Cita cancelada' : 'Hecho'); cargarCitas(); }
    catch (err) { toast(err.message); }
  });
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
    await A.borrarDiaLibre(+b.dataset.borrar); toast('Día abierto otra vez'); cargarLibres(); cargarCitas();
  });
  $('lb-desde').addEventListener('change', () => { if (!$('lb-hasta').value || $('lb-hasta').value < $('lb-desde').value) $('lb-hasta').value = $('lb-desde').value; });
  $('f-libre').addEventListener('submit', async e => {
    e.preventDefault(); $('lb-error').textContent = '';
    const d = { desde: $('lb-desde').value, hasta: $('lb-hasta').value, motivo: $('lb-motivo').value.trim() || null };
    if (d.hasta < d.desde) { $('lb-error').textContent = 'La fecha final es anterior a la inicial'; return; }
    const ya = await A.citas(d.desde, d.hasta), n = ya.filter(c => c.estado === 'confirmada').length;
    if (n && !confirm(`Ya hay ${n} cita${n > 1 ? 's' : ''} esos días. Se bloquean los días pero esas citas siguen: avísales tú. ¿Seguir?`)) return;
    try { await A.nuevoDiaLibre(d); e.target.reset(); toast('Días bloqueados'); cargarLibres(); cargarCitas(); }
    catch (err) { $('lb-error').textContent = err.message; }
  });
  document.querySelectorAll('[data-rapido]').forEach(b => b.onclick = async () => {
    const f = masDias(U.iso(new Date()), +b.dataset.rapido);
    await A.nuevoDiaLibre({ desde: f, hasta: f, motivo: 'Día libre' }); toast('Día bloqueado'); cargarLibres(); cargarCitas();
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
    try { for (const f of filas) await A.guardarHorario(f); horario = await A.horario(); toast('Horario guardado'); cargarCitas(); }
    catch (err) { toast(err.message); }
  };

  mostrar();
})();
