-- Ranking de la Copa del Día. Nadie lee ni escribe la tabla directo: todo pasa por funciones.
create table public.copa_dia (
  id bigint generated always as identity primary key,
  dia date not null,
  device uuid not null,
  apodo text not null check (char_length(apodo) between 2 and 20),
  reach smallint not null check (reach between 0 and 6),
  media smallint not null check (media between 40 and 99),
  emojis text not null check (char_length(emojis) <= 8),
  formacion text not null check (char_length(formacion) <= 8),
  equipo jsonb not null,
  created_at timestamptz not null default now(),
  unique (dia, device)
);
create index copa_dia_rank on public.copa_dia (dia, reach desc, media desc, created_at);
alter table public.copa_dia enable row level security;
revoke all on public.copa_dia from anon, authenticated;

-- fecha de hoy en Argentina
create function public.hoy_ar() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;

-- apodo limpio o null si no sirve
create function public.limpiar_apodo(p text) returns text language plpgsql immutable set search_path = '' as $$
declare a text; n text;
begin
  a := regexp_replace(btrim(coalesce(p,'')), '\s+', ' ', 'g');
  if char_length(a) < 2 or char_length(a) > 20 then return null; end if;
  if a !~ '^[[:alnum:] ._\-áéíóúüñÁÉÍÓÚÜÑ]+$' then return null; end if;
  -- se normaliza (acentos y números que imitan letras) para el filtro de palabras
  n := lower(translate(a, 'áéíóúüÁÉÍÓÚÜ013457@', 'aeiouuaeiouuoieasta'));
  n := regexp_replace(n, '[^a-zñ]', '', 'g');
  if n ~ '(puto|puta|trolo|pelotud|boludo|forro|conchud|concha|pija|verga|mierda|hdp|hijodeputa|nazi|hitler|sorete|mogolic|retrasad|chupala|cagon)' then return null; end if;
  return a;
end $$;

create function public.puesto_dia(p_dia date, p_device uuid) returns json language sql stable security definer set search_path = '' as $$
  with r as (
    select device, rank() over (order by reach desc, media desc, created_at) as puesto
    from public.copa_dia where dia = p_dia
  )
  select json_build_object('puesto', (select puesto from r where device = p_device), 'total', (select count(*) from r))
$$;

-- guarda el resultado (uno por día y navegador; no se pisa) y devuelve el puesto
create function public.enviar_resultado(p_dia date, p_device uuid, p_apodo text, p_reach int, p_media int, p_emojis text, p_formacion text, p_equipo jsonb)
returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text;
begin
  if p_dia is null or p_dia > public.hoy_ar() or p_dia < public.hoy_ar() - 1 then raise exception 'dia invalido'; end if;
  if p_device is null then raise exception 'device invalido'; end if;
  a := public.limpiar_apodo(p_apodo);
  if a is null then raise exception 'apodo invalido'; end if;
  if p_reach is null or p_reach < 0 or p_reach > 6 or p_media is null or p_media < 40 or p_media > 99 then raise exception 'resultado invalido'; end if;
  -- una casilla por partido jugado: ganados (verde o amarillo) y el último perdido, o seis ganados y la copa
  if p_reach = 6 then
    if p_emojis !~ ('^[🟩🟨]{6}🏆$') then raise exception 'emojis invalidos'; end if;
  else
    if p_emojis !~ ('^[🟩🟨]{' || p_reach || '}🟥$') then raise exception 'emojis invalidos'; end if;
  end if;
  if p_formacion !~ '^[345]-[2345](-[1-3]){0,2}$' then raise exception 'formacion invalida'; end if;
  if jsonb_typeof(p_equipo) <> 'array' or jsonb_array_length(p_equipo) <> 11 then raise exception 'equipo invalido'; end if;
  if exists (select 1 from jsonb_array_elements(p_equipo) e
             where jsonb_typeof(e->'id') <> 'number' or coalesce(e->>'y','') !~ '^20[0-9]{2}$' or char_length(coalesce(e->>'p','')) > 4) then
    raise exception 'equipo invalido';
  end if;
  insert into public.copa_dia (dia, device, apodo, reach, media, emojis, formacion, equipo)
  values (p_dia, p_device, a, p_reach, p_media, p_emojis, p_formacion, p_equipo)
  on conflict (dia, device) do nothing;
  return public.puesto_dia(p_dia, p_device);
end $$;

-- ranking del día: los primeros 20 y tu fila
create function public.ranking_dia(p_dia date, p_device uuid default null)
returns table (puesto bigint, apodo text, reach smallint, media smallint, emojis text, yo boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select rank() over (order by c.reach desc, c.media desc, c.created_at) as puesto, c.apodo, c.reach, c.media, c.emojis, c.device = p_device as yo
    from public.copa_dia c where c.dia = p_dia
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

-- ranking de la semana (lunes a domingo, hora argentina): 1 punto por ronda superada, 10 por salir campeón
create function public.ranking_semana(p_device uuid default null)
returns table (puesto bigint, apodo text, puntos bigint, dias bigint, yo boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select c.device,
           (array_agg(c.apodo order by c.created_at desc))[1] as apodo,
           sum(case when c.reach = 6 then 10 else c.reach end) as puntos,
           count(*) as dias,
           max(c.reach) as mejor
    from public.copa_dia c
    where c.dia >= date_trunc('week', public.hoy_ar())::date and c.dia <= public.hoy_ar()
    group by c.device
  ), r as (
    select rank() over (order by puntos desc, mejor desc, dias desc) as puesto, apodo, puntos, dias, device = p_device as yo from s
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

-- datos de la comunidad del día: cuántos jugaron, cuántos salieron campeones y el jugador más elegido
create function public.resumen_dia(p_dia date) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'total', (select count(*) from public.copa_dia where dia = p_dia),
    'campeones', (select count(*) from public.copa_dia where dia = p_dia and reach = 6),
    'top', (select json_build_object('id', (e->>'id')::int, 'y', e->>'y', 'veces', count(*))
            from public.copa_dia c, jsonb_array_elements(c.equipo) e
            where c.dia = p_dia group by e->>'id', e->>'y' order by count(*) desc limit 1)
  )
$$;

revoke all on function public.hoy_ar(), public.limpiar_apodo(text), public.puesto_dia(date, uuid) from public, anon, authenticated;
revoke all on function public.enviar_resultado(date, uuid, text, int, int, text, text, jsonb), public.ranking_dia(date, uuid), public.ranking_semana(uuid), public.resumen_dia(date) from public, authenticated;
grant execute on function public.enviar_resultado(date, uuid, text, int, int, text, text, jsonb), public.ranking_dia(date, uuid), public.ranking_semana(uuid), public.resumen_dia(date) to anon;
