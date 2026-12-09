-- =====================================================================
--  BARBER ERICK · Avisos automáticos (notificaciones al móvil)
--  Antes de pegar esto:
--   1. (pg_net y pg_cron se activan solos con las 2 primeras líneas)
--   2. Crea la función "avisos" (ver LEEME.md)
--   3. Cambia abajo  TU-PROYECTO  y  PON_AQUI_UNA_CLAVE_LARGA
--  Luego: SQL Editor → pega todo → Run
-- =====================================================================

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

insert into ajustes_privados (clave, valor) values
  ('avisos_url',    'https://TU-PROYECTO.supabase.co/functions/v1/avisos'),
  ('avisos_secreto','PON_AQUI_UNA_CLAVE_LARGA')        -- la misma que AVISOS_SECRETO en la función
on conflict (clave) do update set valor = excluded.valor;

-- Llama a la función que manda las notificaciones
create or replace function lanzar_avisos()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_sec text;
begin
  select valor into v_url from ajustes_privados where clave = 'avisos_url';
  select valor into v_sec from ajustes_privados where clave = 'avisos_secreto';
  if v_url is null or v_url like '%TU-PROYECTO%' then return; end if;
  perform net.http_post(
    url     := v_url,
    body    := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type','application/json','x-avisos-secreto', v_sec)
  );
end;
$$;

-- Al momento de cada reserva nueva (y unos segundos después, para el aviso del cliente)
create or replace function avisos_cita_nueva()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform lanzar_avisos();
  return new;
end;
$$;
drop trigger if exists trg_avisos_cita_nueva on citas;
create trigger trg_avisos_cita_nueva after insert on citas
  for each statement execute function avisos_cita_nueva();

-- Cuando el cliente activa sus avisos, se le manda la confirmación enseguida
drop trigger if exists trg_avisos_sub_nueva on push_subs;
create trigger trg_avisos_sub_nueva after insert on push_subs
  for each statement execute function avisos_cita_nueva();

-- Y cada 5 minutos, para los recordatorios
select cron.unschedule(jobname) from cron.job where jobname = 'avisos_barber';
select cron.schedule('avisos_barber', '*/5 * * * *', 'select lanzar_avisos()');
