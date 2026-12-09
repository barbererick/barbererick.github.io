-- =====================================================================
--  BARBER ERICK · Cambiar y cancelar citas desde el panel (avisando al cliente)
-- =====================================================================

alter table citas add column if not exists cambios    int not null default 0;
alter table citas add column if not exists modificada timestamptz;

-- Antes de guardar un cambio: recalcula la hora de fin y cuenta el cambio
create or replace function citas_antes_de_cambiar()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_min int;
begin
  if new.fecha is distinct from old.fecha or new.hora_inicio is distinct from old.hora_inicio
     or new.servicio_id is distinct from old.servicio_id then
    select minutos into v_min from servicios where id = new.servicio_id;
    if v_min is null then raise exception 'Servicio no válido'; end if;
    new.hora_fin := new.hora_inicio + make_interval(mins => v_min);
    if new.estado = 'confirmada' then new.cambios := old.cambios + 1; end if;
  end if;
  if new is distinct from old then new.modificada := now(); end if;
  return new;
end;
$$;
drop trigger if exists trg_citas_antes on citas;
create trigger trg_citas_antes before update on citas
  for each row execute function citas_antes_de_cambiar();

-- Después: si cambió el día/hora, los recordatorios se vuelven a mandar con la hora nueva
create or replace function citas_despues_de_cambiar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cambios <> old.cambios then
    delete from avisos_enviados where cita_id = new.id and tipo in ('erick_30','cliente_dia','cliente_2h');
  end if;
  return new;
end;
$$;
drop trigger if exists trg_citas_despues on citas;
create trigger trg_citas_despues after update on citas
  for each row execute function citas_despues_de_cambiar();

-- Y lanza los avisos enseguida (si están configurados)
create or replace function citas_avisar_cambio()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin perform lanzar_avisos(); exception when undefined_function then null; end;
  return null;
end;
$$;
drop trigger if exists trg_citas_avisar_cambio on citas;
create trigger trg_citas_avisar_cambio after update on citas
  for each statement execute function citas_avisar_cambio();
