-- Erick puede apuntar citas él mismo desde su panel (clientes que le piden por WhatsApp, en persona…)
--   · Se marcan con origen = 'erick'
--   · El teléfono pasa a ser opcional (solo para esas citas: la web lo sigue pidiendo)
--   · No se le aplican los límites de la web (nombre formal, una cita pendiente por cliente)
--   · Siguen sin poder pisarse dos citas
alter table citas add column if not exists origen text not null default 'web' check (origen in ('web','erick'));

alter table citas alter column telefono drop not null;
alter table citas drop constraint if exists citas_telefono_check;
alter table citas add constraint citas_telefono_check check (
  (telefono is null and origen = 'erick') or (telefono is not null and telefono ~ '^[0-9+ ]{9,15}$'));

create or replace function citas_reglas_nombre()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_motivo text;
  v_ahora timestamp := now() at time zone 'Europe/Madrid';
  v_otra record;
begin
  -- Cita apuntada por Erick: solo se pone bonito el nombre
  if new.origen = 'erick' then
    if not es_erick() then raise exception 'Solo Erick puede apuntar citas desde el panel'; end if;
    new.nombre := initcap(regexp_replace(trim(new.nombre), '\s+', ' ', 'g'));
    return new;
  end if;

  v_motivo := problema_nombre(new.nombre);
  if v_motivo is not null then raise exception '%', v_motivo; end if;
  new.nombre := initcap(regexp_replace(trim(new.nombre), '\s+', ' ', 'g'));   -- "juan garcía" → "Juan García"

  select fecha, hora_inicio into v_otra from citas
  where estado = 'confirmada' and fecha + hora_fin > v_ahora
    and ( right(regexp_replace(coalesce(telefono, ''), '[^0-9]', '', 'g'), 9) = right(regexp_replace(new.telefono, '[^0-9]', '', 'g'), 9)
          or normalizar(nombre) = normalizar(new.nombre) )
  order by fecha, hora_inicio limit 1;

  if found then
    raise exception 'Ya tienes una cita pendiente el % a las %. Cuando pase podrás pedir otra. Si necesitas cambiarla, escribe a Erick.',
      to_char(v_otra.fecha, 'DD/MM'), to_char(v_otra.hora_inicio, 'HH24:MI');
  end if;
  return new;
end;
$$;
