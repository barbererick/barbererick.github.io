-- =====================================================================
--  BARBER ERICK · Calendario de ocupación y límites contra abusos
-- =====================================================================

-- Horas ocupadas de un rango de días (para el calendario de la web).
-- Solo devuelve día y horas: NUNCA nombres ni teléfonos. Máximo 70 días.
create or replace function huecos_rango(p_desde date, p_hasta date)
returns table(fecha date, hora_inicio time, hora_fin time)
language sql security definer set search_path = public as $$
  select fecha, hora_inicio, hora_fin from citas
  where estado = 'confirmada'
    and fecha between p_desde and least(p_hasta, p_desde + 70);
$$;
grant execute on function huecos_rango(date, date) to anon, authenticated;

-- Reservas por dispositivo (huella anónima de la IP, se borra a los 2 días)
create table if not exists intentos_reserva (
  id      bigserial primary key,
  huella  text not null,
  creada  timestamptz not null default now()
);
create index if not exists intentos_reserva_huella on intentos_reserva (huella, creada);
alter table intentos_reserva enable row level security;   -- sin políticas: solo la función "reservar"
