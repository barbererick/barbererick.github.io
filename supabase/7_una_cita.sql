-- Una sola cita pendiente por cliente (mismo teléfono o mismo nombre).
-- Cuando esa cita pasa, se cancela o Erick la marca como hecha, ya puede pedir otra.
create or replace function citas_reglas_nombre()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_motivo text;
  v_ahora timestamp := now() at time zone 'Europe/Madrid';
  v_otra record;
begin
  v_motivo := problema_nombre(new.nombre);
  if v_motivo is not null then raise exception '%', v_motivo; end if;
  new.nombre := initcap(regexp_replace(trim(new.nombre), '\s+', ' ', 'g'));   -- "juan garcía" → "Juan García"

  select fecha, hora_inicio into v_otra from citas
  where estado = 'confirmada' and fecha + hora_fin > v_ahora
    and ( right(regexp_replace(telefono, '[^0-9]', '', 'g'), 9) = right(regexp_replace(new.telefono, '[^0-9]', '', 'g'), 9)
          or normalizar(nombre) = normalizar(new.nombre) )
  order by fecha, hora_inicio limit 1;

  if found then
    raise exception 'Ya tienes una cita pendiente el % a las %. Cuando pase podrás pedir otra. Si necesitas cambiarla, escribe a Erick.',
      to_char(v_otra.fecha, 'DD/MM'), to_char(v_otra.hora_inicio, 'HH24:MI');
  end if;
  return new;
end;
$$;
