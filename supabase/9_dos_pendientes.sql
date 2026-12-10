-- Cada cliente puede tener hasta 2 citas pendientes a la vez (mismo teléfono o mismo nombre).
-- Con 1 sola no podían pedir, por ejemplo, el 24 y el 30 de diciembre.
create or replace function citas_reglas_nombre()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_motivo text;
  v_ahora timestamp := now() at time zone 'Europe/Madrid';
  v_n int; v_fechas text;
begin
  if new.origen = 'erick' then
    if not es_erick() then raise exception 'Solo Erick puede apuntar citas desde el panel'; end if;
    new.nombre := initcap(regexp_replace(trim(new.nombre), '\s+', ' ', 'g'));
    return new;
  end if;

  v_motivo := problema_nombre(new.nombre);
  if v_motivo is not null then raise exception '%', v_motivo; end if;
  new.nombre := initcap(regexp_replace(trim(new.nombre), '\s+', ' ', 'g'));

  select count(*), string_agg(to_char(fecha, 'DD/MM') || ' a las ' || to_char(hora_inicio, 'HH24:MI'), ' y ' order by fecha, hora_inicio)
    into v_n, v_fechas
  from citas
  where estado = 'confirmada' and fecha + hora_fin > v_ahora
    and ( right(regexp_replace(coalesce(telefono, ''), '[^0-9]', '', 'g'), 9) = right(regexp_replace(new.telefono, '[^0-9]', '', 'g'), 9)
          or normalizar(nombre) = normalizar(new.nombre) );

  if v_n >= 2 then
    raise exception 'Ya tienes 2 citas pendientes (%). Cuando pase una podrás pedir otra. Si necesitas cambiarlas, escribe a Erick.', v_fechas;
  end if;
  return new;
end;
$$;
