-- =====================================================================
--  BARBER ERICK · Reglas más estrictas para reservar
--   · Nombre y apellido formales (sin números, insultos ni nombres de broma)
--   · Máximo 2 citas pendientes con el mismo nombre
--   · Máximo 2 reservas al mes desde el mismo móvil (lo usa la función "reservar")
-- =====================================================================

-- Quita tildes y pasa a minúsculas, para comparar nombres
create or replace function normalizar(t text) returns text
language sql immutable as $$
  select regexp_replace(translate(lower(trim(coalesce(t, ''))), 'áéíóúüñàèìòùâêîôûç', 'aeiouunaeiouaeiouc'), '\s+', ' ', 'g');
$$;

-- ¿Es un nombre válido? Devuelve el motivo si no lo es (o null si está bien)
create or replace function problema_nombre(p text) returns text
language plpgsql immutable as $$
declare n text := normalizar(p); w text; partes text[];
  prohibidas text[] := array[
    'test','prueba','pruebas','asdf','asd','qwerty','xxx','aaa','nombre','apellido','apellidos','anonimo','anonima',
    'nadie','fake','falso','falsa','hola','adios','yo','tu','cliente','usuario','admin','null','undefined',
    'puta','puto','putas','mierda','polla','coño','cono','cabron','cabrona','gilipollas','imbecil','idiota',
    'subnormal','maricon','zorra','follar','culo','pene','caca','pedo','tonto','tonta','capullo','pringado',
    'mamon','hijoputa','joder','cojones','chocho','teta','tetas','nazi','retrasado','payaso','bobo','boba'];
begin
  if n !~ '^[a-z]+([ ''-][a-z]+)+$' then
    return 'Escribe tu nombre y apellido, solo con letras (por ejemplo: Juan García).';
  end if;
  partes := regexp_split_to_array(n, '[ ''-]');
  foreach w in array partes loop
    if w = any(prohibidas) then return 'Ese nombre no es válido. Escribe tu nombre y apellido reales.'; end if;
    if length(w) > 1 and w !~ '[aeiouy]' then return 'Ese nombre no parece real. Escribe tu nombre y apellido.'; end if;
    if w ~ '(.)\1\1' then return 'Ese nombre no parece real. Escribe tu nombre y apellido.'; end if;
  end loop;
  partes := regexp_split_to_array(n, ' ');          -- palabras completas (O'Neil cuenta como una)
  if length(partes[1]) < 2 or length(partes[array_length(partes, 1)]) < 2 then
    return 'Escribe tu nombre y apellido completos.';
  end if;
  if length(n) > 50 then return 'El nombre es demasiado largo.'; end if;
  return null;
end;
$$;

-- Antes de guardar una cita nueva: comprobar el nombre, ponerlo bonito y limitar repeticiones
create or replace function citas_reglas_nombre()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_motivo text;
begin
  v_motivo := problema_nombre(new.nombre);
  if v_motivo is not null then raise exception '%', v_motivo; end if;
  new.nombre := initcap(regexp_replace(trim(new.nombre), '\s+', ' ', 'g'));   -- "juan garcía" → "Juan García"
  if (select count(*) from citas
      where estado = 'confirmada' and normalizar(nombre) = normalizar(new.nombre)
        and fecha + hora_fin > (now() at time zone 'Europe/Madrid')) >= 2 then
    raise exception 'Ya hay 2 citas pendientes a ese nombre. Si necesitas otra, escribe a Erick por Instagram.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_citas_reglas_nombre on citas;
create trigger trg_citas_reglas_nombre before insert on citas
  for each row execute function citas_reglas_nombre();

-- Reservas por móvil: ahora se guarda a qué cita corresponde cada reserva
alter table intentos_reserva add column if not exists cita_id bigint references citas(id) on delete cascade;

-- Cuántas reservas (no canceladas) ha hecho un móvil en los últimos 30 días
create or replace function reservas_de_huella(p_huella text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from intentos_reserva i join citas c on c.id = i.cita_id
  where i.huella = p_huella and i.creada > now() - interval '30 days' and c.estado <> 'cancelada';
$$;
revoke all on function reservas_de_huella(text) from public, anon, authenticated;
grant execute on function reservas_de_huella(text) to service_role;
