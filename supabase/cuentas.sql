-- Cuentas (Google) para los rankings: un apodo por cuenta, resultados de la Copa y de ¿Quién es? atados a la cuenta.
-- Aplicado sobre ranking.sql. Las funciones viejas por dispositivo (enviar_resultado, ranking_dia, ranking_semana,
-- resumen_dia) quedan hasta que la página nueva esté publicada.

create table public.perfiles (
  user_id uuid primary key references auth.users on delete cascade,
  apodo text not null check (char_length(apodo) between 2 and 20),
  created_at timestamptz not null default now()
);
alter table public.perfiles enable row level security;
revoke all on public.perfiles from anon, authenticated;

alter table public.copa_dia alter column device drop not null;
alter table public.copa_dia add column user_id uuid references auth.users on delete cascade;
create unique index copa_dia_user on public.copa_dia (dia, user_id) where user_id is not null;

create table public.quien_dia (
  id bigint generated always as identity primary key,
  dia date not null,
  user_id uuid not null references auth.users on delete cascade,
  intentos smallint not null check (intentos between 1 and 6),
  ok boolean not null,
  filas text[] not null,
  ids int[] not null,
  created_at timestamptz not null default now(),
  unique (dia, user_id)
);
create index quien_dia_rank on public.quien_dia (dia, ok desc, intentos, created_at);
alter table public.quien_dia enable row level security;
revoke all on public.quien_dia from anon, authenticated;

-- ---------- perfil ----------
create function public.mi_perfil() returns json language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null
    else json_build_object('apodo', (select apodo from public.perfiles where user_id = auth.uid())) end
$$;

create function public.guardar_apodo(p_apodo text) returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text;
begin
  if auth.uid() is null then raise exception 'sin sesion'; end if;
  a := public.limpiar_apodo(p_apodo);
  if a is null then raise exception 'apodo invalido'; end if;
  insert into public.perfiles (user_id, apodo) values (auth.uid(), a)
  on conflict (user_id) do update set apodo = excluded.apodo;
  -- el apodo se muestra en los rankings que ya tenga
  update public.copa_dia set apodo = a where user_id = auth.uid();
  return json_build_object('apodo', a);
end $$;

-- ---------- Copa del Día ----------
create function public.copa_puesto(p_dia date, p_user uuid) returns json language sql stable security definer set search_path = '' as $$
  with r as (
    select user_id, rank() over (order by reach desc, media desc, created_at) as puesto
    from public.copa_dia where dia = p_dia and user_id is not null
  )
  select json_build_object('puesto', (select puesto from r where user_id = p_user), 'total', (select count(*) from r))
$$;

create function public.copa_enviar(p_dia date, p_reach int, p_media int, p_emojis text, p_formacion text, p_equipo jsonb)
returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text;
begin
  if auth.uid() is null then raise exception 'sin sesion'; end if;
  select apodo into a from public.perfiles where user_id = auth.uid();
  if a is null then raise exception 'sin apodo'; end if;
  if p_dia is null or p_dia > public.hoy_ar() or p_dia < public.hoy_ar() - 1 then raise exception 'dia invalido'; end if;
  if p_reach is null or p_reach < 0 or p_reach > 6 or p_media is null or p_media < 40 or p_media > 99 then raise exception 'resultado invalido'; end if;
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
  insert into public.copa_dia (dia, user_id, apodo, reach, media, emojis, formacion, equipo)
  values (p_dia, auth.uid(), a, p_reach, p_media, p_emojis, p_formacion, p_equipo)
  on conflict (dia, user_id) where user_id is not null do nothing;
  return public.copa_puesto(p_dia, auth.uid());
end $$;

create function public.copa_ranking_dia(p_dia date)
returns table (puesto bigint, apodo text, reach smallint, media smallint, emojis text, yo boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select rank() over (order by c.reach desc, c.media desc, c.created_at) as puesto, c.apodo, c.reach, c.media, c.emojis,
           coalesce(c.user_id = auth.uid(), false) as yo
    from public.copa_dia c where c.dia = p_dia and c.user_id is not null
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

create function public.copa_ranking_semana()
returns table (puesto bigint, apodo text, puntos bigint, dias bigint, yo boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select c.user_id,
           (array_agg(c.apodo order by c.created_at desc))[1] as apodo,
           sum(case when c.reach = 6 then 10 else c.reach end) as puntos,
           count(*) as dias,
           max(c.reach) as mejor
    from public.copa_dia c
    where c.user_id is not null and c.dia >= date_trunc('week', public.hoy_ar())::date and c.dia <= public.hoy_ar()
    group by c.user_id
  ), r as (
    select rank() over (order by puntos desc, mejor desc, dias desc) as puesto, apodo, puntos, dias,
           coalesce(user_id = auth.uid(), false) as yo from s
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

create function public.copa_resumen_dia(p_dia date) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'total', (select count(*) from public.copa_dia where dia = p_dia and user_id is not null),
    'campeones', (select count(*) from public.copa_dia where dia = p_dia and user_id is not null and reach = 6),
    'top', (select json_build_object('id', (e->>'id')::int, 'y', e->>'y', 'veces', count(*))
            from public.copa_dia c, jsonb_array_elements(c.equipo) e
            where c.dia = p_dia and c.user_id is not null group by e->>'id', e->>'y' order by count(*) desc limit 1)
  )
$$;

-- ---------- ¿Quién es? ----------
create function public.quien_puesto(p_dia date, p_user uuid) returns json language sql stable security definer set search_path = '' as $$
  with r as (
    select user_id, rank() over (order by ok desc, intentos, created_at) as puesto
    from public.quien_dia where dia = p_dia
  )
  select json_build_object('puesto', (select puesto from r where user_id = p_user), 'total', (select count(*) from r))
$$;

create function public.quien_enviar(p_dia date, p_intentos int, p_ok boolean, p_filas text[], p_ids int[])
returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text; f text;
begin
  if auth.uid() is null then raise exception 'sin sesion'; end if;
  select apodo into a from public.perfiles where user_id = auth.uid();
  if a is null then raise exception 'sin apodo'; end if;
  if p_dia is null or p_dia > public.hoy_ar() or p_dia < public.hoy_ar() - 1 then raise exception 'dia invalido'; end if;
  if p_intentos is null or p_intentos < 1 or p_intentos > 6 or p_ok is null then raise exception 'resultado invalido'; end if;
  if not p_ok and p_intentos <> 6 then raise exception 'resultado invalido'; end if;
  if coalesce(array_length(p_filas, 1), 0) <> p_intentos or coalesce(array_length(p_ids, 1), 0) <> p_intentos then raise exception 'filas invalidas'; end if;
  foreach f in array p_filas loop
    if f is null or f !~ '^[🟩🟨⬛]{6}$' then raise exception 'filas invalidas'; end if;
  end loop;
  -- si acertó, la última fila es toda verde y las anteriores no; si no, ninguna
  if p_ok and p_filas[p_intentos] <> '🟩🟩🟩🟩🟩🟩' then raise exception 'filas invalidas'; end if;
  if exists (select 1 from unnest(p_filas[1:p_intentos - (case when p_ok then 1 else 0 end)]) x where x = '🟩🟩🟩🟩🟩🟩') then raise exception 'filas invalidas'; end if;
  insert into public.quien_dia (dia, user_id, intentos, ok, filas, ids)
  values (p_dia, auth.uid(), p_intentos, p_ok, p_filas, p_ids)
  on conflict (dia, user_id) do nothing;
  return public.quien_puesto(p_dia, auth.uid());
end $$;

create function public.quien_ranking_dia(p_dia date)
returns table (puesto bigint, apodo text, intentos smallint, ok boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select rank() over (order by q.ok desc, q.intentos, q.created_at) as puesto, p.apodo, q.intentos, q.ok,
           coalesce(q.user_id = auth.uid(), false) as yo
    from public.quien_dia q join public.perfiles p on p.user_id = q.user_id
    where q.dia = p_dia
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

-- semana (lunes a domingo, hora argentina): 6 puntos si lo sacaste al primer intento, 1 al sexto, 0 si no salió
create function public.quien_ranking_semana()
returns table (puesto bigint, apodo text, puntos bigint, dias bigint, yo boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select q.user_id, sum(case when q.ok then 7 - q.intentos else 0 end) as puntos, count(*) as dias,
           sum(case when q.ok then 1 else 0 end) as acertados
    from public.quien_dia q
    where q.dia >= date_trunc('week', public.hoy_ar())::date and q.dia <= public.hoy_ar()
    group by q.user_id
  ), r as (
    select rank() over (order by s.puntos desc, s.acertados desc, s.dias desc) as puesto, p.apodo, s.puntos, s.dias,
           coalesce(s.user_id = auth.uid(), false) as yo
    from s join public.perfiles p on p.user_id = s.user_id
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

create function public.quien_resumen_dia(p_dia date) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'total', count(*),
    'acertaron', count(*) filter (where ok),
    'promedio', round(avg(intentos) filter (where ok), 1)
  ) from public.quien_dia where dia = p_dia
$$;

-- ---------- mis resultados (para tener la misma racha en todos los dispositivos) ----------
create function public.mis_resultados() returns json language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else json_build_object(
    'copa', coalesce((select json_agg(json_build_object('dia', dia, 'reach', reach, 'media', media, 'emojis', emojis) order by dia)
                      from public.copa_dia where user_id = auth.uid()), '[]'::json),
    'quien', coalesce((select json_agg(json_build_object('dia', dia, 'intentos', intentos, 'ok', ok, 'filas', filas, 'ids', ids) order by dia)
                       from public.quien_dia where user_id = auth.uid()), '[]'::json)
  ) end
$$;

revoke all on function public.copa_puesto(date, uuid), public.quien_puesto(date, uuid) from public, anon, authenticated;
revoke all on function public.mi_perfil(), public.guardar_apodo(text), public.copa_enviar(date, int, int, text, text, jsonb),
  public.copa_ranking_dia(date), public.copa_ranking_semana(), public.copa_resumen_dia(date),
  public.quien_enviar(date, int, boolean, text[], int[]), public.quien_ranking_dia(date), public.quien_ranking_semana(),
  public.quien_resumen_dia(date), public.mis_resultados() from public;
-- mirar los rankings: cualquiera; enviar y el perfil: solo con sesión
grant execute on function public.copa_ranking_dia(date), public.copa_ranking_semana(), public.copa_resumen_dia(date),
  public.quien_ranking_dia(date), public.quien_ranking_semana(), public.quien_resumen_dia(date) to anon, authenticated;
grant execute on function public.mi_perfil(), public.guardar_apodo(text), public.copa_enviar(date, int, int, text, text, jsonb),
  public.quien_enviar(date, int, boolean, text[], int[]), public.mis_resultados() to authenticated;
revoke execute on function public.mi_perfil(), public.guardar_apodo(text), public.copa_enviar(date, int, int, text, text, jsonb),
  public.quien_enviar(date, int, boolean, text[], int[]), public.mis_resultados() from anon;
