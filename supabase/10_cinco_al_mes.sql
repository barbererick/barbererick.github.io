-- Erick: los clientes pueden coger hasta 5 citas al mes (sin límite de citas pendientes).
-- Se quita el límite de pendientes de la función reservar y se cuenta por mes en el trigger.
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

  -- El límite de citas al mes por cliente lo comprueba el trigger citas_reglas_nombre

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

-- Antes de guardar una cita de la web: nombre formal y máximo 5 citas al mes por cliente
create or replace function citas_reglas_nombre()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_motivo text;
  v_n int;
begin
  -- Cita apuntada por Erick desde su panel: sin límites, solo se pone bonito el nombre
  if new.origen = 'erick' then
    if not es_erick() then raise exception 'Solo Erick puede apuntar citas desde el panel'; end if;
    new.nombre := initcap(regexp_replace(trim(new.nombre), '\s+', ' ', 'g'));
    return new;
  end if;

  v_motivo := problema_nombre(new.nombre);
  if v_motivo is not null then raise exception '%', v_motivo; end if;
  new.nombre := initcap(regexp_replace(trim(new.nombre), '\s+', ' ', 'g'));   -- "juan garcía" → "Juan García"

  -- Máximo 5 citas (no canceladas) en el mismo mes, con el mismo teléfono o el mismo nombre
  select count(*) into v_n from citas
  where estado <> 'cancelada'
    and date_trunc('month', fecha) = date_trunc('month', new.fecha)
    and ( right(regexp_replace(coalesce(telefono, ''), '[^0-9]', '', 'g'), 9) = right(regexp_replace(new.telefono, '[^0-9]', '', 'g'), 9)
          or normalizar(nombre) = normalizar(new.nombre) );

  if v_n >= 5 then
    raise exception 'Ya tienes 5 citas en %. Es el máximo al mes. Si necesitas otra, escribe a Erick.',
      (array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from new.fecha)::int];
  end if;
  return new;
end;
$$;
