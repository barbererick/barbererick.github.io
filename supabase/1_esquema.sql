-- =====================================================================
--  BARBER ERICK · Base de datos (Supabase)
--  Pégalo entero en Supabase → SQL Editor → Run
-- =====================================================================
create extension if not exists btree_gist;

-- ---------- Servicios ----------
create table if not exists servicios (
  id          serial primary key,
  nombre      text    not null,
  descripcion text,
  categoria   text    not null check (categoria in ('cortes','barba','color')),
  minutos     int     not null check (minutos > 0),
  precio      numeric(6,2) not null,
  destacado   boolean default false,
  orden       int     default 0,
  activo      boolean default true
);

-- ---------- Horario semanal (0 = domingo ... 6 = sábado) ----------
-- Dos tramos por día: mañana y tarde. Tramo vacío = null.
create table if not exists horario (
  dia_semana  int primary key check (dia_semana between 0 and 6),
  abre1 time, cierra1 time,
  abre2 time, cierra2 time
);

-- ---------- Días que Erick no trabaja (festivos, vacaciones...) ----------
create table if not exists dias_libres (
  id      serial primary key,
  desde   date not null,
  hasta   date not null,
  motivo  text,
  check (hasta >= desde)
);

-- ---------- Citas ----------
create table if not exists citas (
  id          bigserial primary key,
  servicio_id int  not null references servicios(id),
  nombre      text not null check (char_length(nombre) between 2 and 60),
  telefono    text not null check (telefono ~ '^[0-9+ ]{9,15}$'),
  nota        text check (char_length(nota) <= 200),
  fecha       date not null,
  hora_inicio time not null,
  hora_fin    time not null,
  estado      text not null default 'confirmada' check (estado in ('confirmada','cancelada','hecha')),
  token       uuid not null default gen_random_uuid(),   -- clave secreta de la cita para el cliente
  creada      timestamptz default now(),
  -- Imposible que dos citas confirmadas se pisen
  constraint sin_solapes exclude using gist (
    tsrange(fecha + hora_inicio, fecha + hora_fin) with &&
  ) where (estado = 'confirmada')
);

-- ---------- Móviles que reciben notificaciones ----------
-- rol 'erick'  → el móvil de Erick (avisos de todas las citas)
-- rol 'cliente'→ el móvil del cliente (solo avisos de SU cita)
create table if not exists push_subs (
  id        bigserial primary key,
  rol       text not null check (rol in ('erick','cliente')),
  cita_id   bigint references citas(id) on delete cascade,
  endpoint  text not null unique,
  p256dh    text not null,
  auth      text not null,
  creada    timestamptz default now(),
  check ((rol = 'cliente') = (cita_id is not null))
);

-- ---------- Avisos ya enviados (para no repetir) ----------
create table if not exists avisos_enviados (
  cita_id bigint references citas(id) on delete cascade,
  tipo    text not null,       -- erick_nueva, erick_30, cliente_ok, cliente_dia, cliente_2h
  enviado timestamptz default now(),
  primary key (cita_id, tipo)
);
create table if not exists agenda_enviada (fecha date primary key);

-- ---------- Quién es Erick (solo estos correos pueden entrar al panel) ----------
create table if not exists admins (
  email text primary key
);

-- (por si la tabla citas ya existía de una versión anterior)
alter table citas add column if not exists token uuid not null default gen_random_uuid();
alter table citas drop column if exists recordada;

-- ---------- Ajustes privados (dirección y clave de la función de avisos) ----------
create table if not exists ajustes_privados (
  clave text primary key,
  valor text not null
);

-- =====================================================================
--  Datos iniciales
-- =====================================================================
insert into horario values
  (0, null,   null,   null,   null),     -- domingo cerrado
  (1, '10:00','13:00','16:00','20:00'),
  (2, '10:00','13:00','16:00','20:00'),
  (3, '10:00','13:00','16:00','20:00'),
  (4, '10:00','13:00','16:00','20:00'),
  (5, '10:00','13:00','16:00','20:00'),
  (6, '10:00','13:00', null,   null)      -- sábado solo mañana
on conflict (dia_semana) do nothing;

insert into servicios (nombre, descripcion, categoria, minutos, precio, destacado, orden)
select * from (values
  ('Corte',             'Corte de pelo completo, con dibujo si quieres.',                        'cortes', 30, 5,  false, 1),
  ('Corte + barba',     'Corte de pelo completo y arreglo de barba completo.',                    'cortes', 45, 6,  false, 2),
  ('Corte VIP',         'Corte completo, barba completa, limpieza de cara y lavado de cabeza.',  'cortes', 60, 8,  true,  3),
  ('Corte + lavado',    'Corte de pelo completo con lavado incluido.',                            'cortes', 45, 6,  false, 4),
  ('Repaso',            'Repaso del degradado para que siga como el primer día.',                 'cortes', 15, 4,  false, 5),
  ('Lavado',            'Lavado de pelo.',                                                         'cortes', 20, 3,  false, 6),
  ('Barba',             'Arreglo de barba completo.',                                              'barba',  30, 3,  false, 7),
  ('Cejas',             'Perfilado de cejas.',                                                     'barba',  15, 2,  false, 8),
  ('Limpieza de cara',  'Limpieza facial completa.',                                               'barba',  45, 10, false, 9),
  ('Tinte',             'Tinte de pelo.',                                                          'color', 120, 10, false, 10),
  ('Corte + mechas',    'Corte de pelo completo y mechas blancas.',                                'color', 240, 30, false, 11),
  ('Mechas blancas',    'Mechas blancas en todo el pelo, sin corte.',                              'color', 180, 25, false, 12),
  ('Decoloración',      'Decoloración de todo el pelo.',                                           'color', 240, 28, false, 13),
  ('Matiz',             'Matiz para las mechas.',                                                  'color',  20, 6,  false, 14),
  ('Crazy color',       'Colores fantasía para mechas o pelo decolorado.',                         'color',  15, 3,  false, 15)
) v where not exists (select 1 from servicios);

-- =====================================================================
--  Funciones públicas (lo único que puede usar la web sin iniciar sesión)
-- =====================================================================

-- Huecos ocupados de un día: solo horas, NUNCA nombres ni teléfonos
create or replace function huecos_ocupados(p_fecha date)
returns table(hora_inicio time, hora_fin time)
language sql security definer set search_path = public as $$
  select hora_inicio, hora_fin from citas
  where fecha = p_fecha and estado = 'confirmada';
$$;

-- ¿Cabe un servicio en ese día y hora?
create or replace function cabe_en_horario(p_fecha date, p_ini time, p_fin time)
returns boolean language sql stable set search_path = public as $$
  select exists (
    select 1 from horario h
    where h.dia_semana = extract(dow from p_fecha)
      and (
        (h.abre1 is not null and p_ini >= h.abre1 and p_fin <= h.cierra1) or
        (h.abre2 is not null and p_ini >= h.abre2 and p_fin <= h.cierra2) or
        -- servicios muy largos (mechas, decoloración) empiezan a primera hora
        -- y siguen durante el descanso, sin pasar del cierre de la tarde
        (h.abre1 is not null and h.abre2 is not null and p_ini = h.abre1
          and p_fin > h.cierra1 and p_fin <= h.cierra2
          and (p_fin - p_ini) > greatest(h.cierra1 - h.abre1, h.cierra2 - h.abre2))
      )
  );
$$;

-- Reservar: comprueba todo en el servidor y guarda la cita.
-- Devuelve un "token" secreto con el que el cliente activa sus avisos.
drop function if exists reservar(int,text,text,date,time,text);
create or replace function reservar(
  p_servicio int, p_nombre text, p_telefono text, p_fecha date, p_hora time, p_nota text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_min int; v_fin time; v_token uuid;
  v_ahora timestamp := now() at time zone 'Europe/Madrid';
begin
  select minutos into v_min from servicios where id = p_servicio and activo;
  if v_min is null then raise exception 'Servicio no válido'; end if;

  if coalesce(char_length(trim(p_nombre)),0) < 2 then raise exception 'Escribe tu nombre'; end if;
  if trim(coalesce(p_telefono,'')) !~ '^[0-9+ ]{9,15}$' then raise exception 'Teléfono no válido'; end if;

  -- Antispam: como máximo 2 citas pendientes por teléfono
  if (select count(*) from citas
      where estado = 'confirmada'
        and right(regexp_replace(telefono, '[^0-9]', '', 'g'), 9) = right(regexp_replace(p_telefono, '[^0-9]', '', 'g'), 9)
        and fecha + hora_fin > v_ahora) >= 2 then
    raise exception 'Ya tienes 2 citas pendientes. Cuando pase una podrás pedir otra. Si necesitas cambiarlas, escribe a Erick.';
  end if;

  v_fin := p_hora + make_interval(mins => v_min);

  if p_fecha + p_hora < v_ahora + interval '30 minutes' then
    raise exception 'Esa hora ya ha pasado';
  end if;
  if p_fecha > (v_ahora::date + 60) then
    raise exception 'Solo se puede reservar con 60 días de antelación';
  end if;
  if exists (select 1 from dias_libres where p_fecha between desde and hasta) then
    raise exception 'Ese día Erick no trabaja';
  end if;
  if not cabe_en_horario(p_fecha, p_hora, v_fin) then
    raise exception 'Esa hora está fuera del horario';
  end if;

  insert into citas (servicio_id, nombre, telefono, nota, fecha, hora_inicio, hora_fin)
  values (p_servicio, trim(p_nombre), trim(p_telefono), nullif(trim(p_nota),''), p_fecha, p_hora, v_fin)
  returning token into v_token;
  return v_token;
exception
  when exclusion_violation then
    raise exception 'Esa hora se acaba de coger. Elige otra.';
end;
$$;

-- El cliente activa los avisos de SU cita (necesita el token secreto)
create or replace function guardar_aviso_cliente(p_token uuid, p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
declare v_cita bigint;
begin
  select id into v_cita from citas where token = p_token and estado = 'confirmada';
  if v_cita is null then raise exception 'Cita no encontrada'; end if;
  insert into push_subs (rol, cita_id, endpoint, p256dh, auth)
  values ('cliente', v_cita, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set rol = 'cliente', cita_id = v_cita, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

-- Erick activa los avisos en su móvil
create or replace function guardar_aviso_erick(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not es_erick() then raise exception 'Solo Erick'; end if;
  insert into push_subs (rol, cita_id, endpoint, p256dh, auth)
  values ('erick', null, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set rol = 'erick', cita_id = null, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

-- =====================================================================
--  Seguridad (RLS)
--  · Cualquiera puede VER servicios, horario y días libres
--  · Las citas solo las ve y toca Erick (su correo está en "admins")
-- =====================================================================
create or replace function es_erick() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where email = auth.jwt() ->> 'email');
$$;

alter table servicios        enable row level security;
alter table horario          enable row level security;
alter table dias_libres      enable row level security;
alter table citas            enable row level security;
alter table ajustes_privados enable row level security;   -- sin políticas = nadie desde la web
alter table admins           enable row level security;   -- igual
alter table push_subs        enable row level security;   -- solo con las funciones de arriba
alter table avisos_enviados  enable row level security;
alter table agenda_enviada   enable row level security;

drop policy if exists "ver servicios" on servicios;
create policy "ver servicios" on servicios   for select using (true);
drop policy if exists "ver horario" on horario;
create policy "ver horario" on horario     for select using (true);
drop policy if exists "ver dias libres" on dias_libres;
create policy "ver dias libres" on dias_libres for select using (true);

drop policy if exists "erick servicios" on servicios;
create policy "erick servicios" on servicios   for all to authenticated using (es_erick()) with check (es_erick());
drop policy if exists "erick horario" on horario;
create policy "erick horario" on horario     for all to authenticated using (es_erick()) with check (es_erick());
drop policy if exists "erick dias libres" on dias_libres;
create policy "erick dias libres" on dias_libres for all to authenticated using (es_erick()) with check (es_erick());
drop policy if exists "erick citas" on citas;
create policy "erick citas" on citas       for all to authenticated using (es_erick()) with check (es_erick());

-- reservar NO se puede llamar directamente desde la web: pasa por la función
-- "reservar" (Edge Function), que antes comprueba el anti-robots de Cloudflare.
revoke all on function reservar(int,text,text,date,time,text) from public, anon, authenticated;
grant execute on function reservar(int,text,text,date,time,text) to service_role;
grant execute on function guardar_aviso_cliente(uuid,text,text,text) to anon, authenticated;
grant execute on function guardar_aviso_erick(text,text,text) to authenticated;
grant execute on function huecos_ocupados(date) to anon, authenticated;

-- =====================================================================
--  ⚠️ CAMBIA ESTE CORREO por el que usará Erick para entrar al panel
-- =====================================================================
insert into admins values ('baarbeer.eeriick@gmail.com') on conflict do nothing;
