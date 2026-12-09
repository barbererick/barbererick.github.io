-- =====================================================================
--  BARBER ERICK · Horario especial para un día concreto
--  (manda sobre el horario semanal; tramo vacío = no trabaja ese tramo)
-- =====================================================================
create table if not exists horario_especial (
  fecha   date primary key,
  abre1 time, cierra1 time,
  abre2 time, cierra2 time
);
alter table horario_especial enable row level security;
drop policy if exists "ver horario especial" on horario_especial;
create policy "ver horario especial" on horario_especial for select using (true);
drop policy if exists "erick horario especial" on horario_especial;
create policy "erick horario especial" on horario_especial for all to authenticated using (es_erick()) with check (es_erick());

-- Ahora "¿cabe en el horario?" mira primero si ese día tiene horario especial
create or replace function cabe_en_horario(p_fecha date, p_ini time, p_fin time)
returns boolean language sql stable set search_path = public as $$
  with h as (
    select abre1, cierra1, abre2, cierra2 from horario_especial where fecha = p_fecha
    union all
    select abre1, cierra1, abre2, cierra2 from horario
    where dia_semana = extract(dow from p_fecha)
      and not exists (select 1 from horario_especial where fecha = p_fecha)
  )
  select exists (
    select 1 from h
    where (h.abre1 is not null and p_ini >= h.abre1 and p_fin <= h.cierra1) or
          (h.abre2 is not null and p_ini >= h.abre2 and p_fin <= h.cierra2) or
          (h.abre1 is not null and h.abre2 is not null and p_ini = h.abre1
            and p_fin > h.cierra1 and p_fin <= h.cierra2
            and (p_fin - p_ini) > greatest(h.cierra1 - h.abre1, h.cierra2 - h.abre2))
  );
$$;
