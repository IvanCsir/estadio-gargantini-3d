-- ¿De qué año es? (aplicar sobre grilla.sql): tabla, envío, rankings del día y de la semana,
-- y el juego suma al ranking general. Mismo esquema que ¿Quién es? y la grilla: un resultado por día,
-- por cuenta (user_id) o, sin cuenta, por navegador (device + apodo).
--
-- Un solo intento por día: si acertás el año suma 10 puntos, si no 0. El servidor no conoce los planteles:
-- recibe si acertó y el año que eligió (2010 en adelante).
-- Para el ranking general: 10 puntos por día si acertó (igual que ¿Quién es? al primer intento).

create table public.anio_dia (
  id bigint generated always as identity primary key,
  dia date not null,
  user_id uuid references auth.users on delete cascade,
  device uuid,
  apodo text check (apodo is null or char_length(apodo) between 2 and 20),
  ok boolean not null,
  anio smallint not null check (anio between 2008 and 2100),
  created_at timestamptz not null default now(),
  constraint anio_dia_quien check ((user_id is not null) <> (device is not null)),
  constraint anio_dia_apodo_anon check (user_id is not null or apodo is not null)
);
create unique index anio_dia_user on public.anio_dia (dia, user_id) where user_id is not null;
create unique index anio_dia_device on public.anio_dia (dia, device) where device is not null;
create index anio_dia_rank on public.anio_dia (dia, ok desc, created_at);
alter table public.anio_dia enable row level security;
revoke all on public.anio_dia from anon, authenticated;

create function public.anio_puesto(p_id bigint) returns json language sql stable security definer set search_path = '' as $$
  with r as (
    select id, rank() over (order by ok desc, created_at) as puesto
    from public.anio_dia where dia = (select dia from public.anio_dia where id = p_id)
  )
  select json_build_object('puesto', (select puesto from r where id = p_id), 'total', (select count(*) from r))
$$;

create function public.anio_enviar(p_dia date, p_ok boolean, p_anio int,
                                   p_device uuid default null, p_apodo text default null)
returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text; v_id bigint;
begin
  if auth.uid() is not null then
    if not exists (select 1 from public.perfiles where user_id = auth.uid()) then raise exception 'sin apodo'; end if;
  else
    if p_device is null then raise exception 'device invalido'; end if;
    a := public.limpiar_apodo(p_apodo);
    if a is null then raise exception 'apodo invalido'; end if;
  end if;
  if p_dia is null or p_dia > public.hoy_ar() or p_dia < public.hoy_ar() - 1 then raise exception 'dia invalido'; end if;
  if p_ok is null or p_anio is null or p_anio < 2008 or p_anio > 2100 then raise exception 'resultado invalido'; end if;
  if auth.uid() is not null then
    insert into public.anio_dia (dia, user_id, ok, anio) values (p_dia, auth.uid(), p_ok, p_anio)
    on conflict (dia, user_id) where user_id is not null do nothing;
    select id into v_id from public.anio_dia where dia = p_dia and user_id = auth.uid();
  else
    insert into public.anio_dia (dia, device, apodo, ok, anio) values (p_dia, p_device, a, p_ok, p_anio)
    on conflict (dia, device) where device is not null do nothing;
    select id into v_id from public.anio_dia where dia = p_dia and device = p_device;
  end if;
  return public.anio_puesto(v_id);
end $$;

-- día: primero los que acertaron, por orden de llegada
create function public.anio_ranking_dia(p_dia date, p_device uuid default null)
returns table (puesto bigint, apodo text, ok boolean, anio smallint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select rank() over (order by g.ok desc, g.created_at) as puesto, coalesce(p.apodo, g.apodo) as apodo,
           g.ok, g.anio, g.user_id is not null as cuenta,
           coalesce(g.user_id = auth.uid(), false) or coalesce(g.device = p_device, false) as yo
    from public.anio_dia g left join public.perfiles p on p.user_id = g.user_id
    where g.dia = p_dia
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

-- semana (lunes a domingo, hora argentina): 10 puntos por cada día acertado
create function public.anio_ranking_semana(p_device uuid default null)
returns table (puesto bigint, apodo text, puntos bigint, aciertos bigint, dias bigint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select coalesce(g.user_id::text, g.device::text) as k, min(g.user_id::text)::uuid as user_id,
           (array_agg(g.apodo order by g.created_at desc))[1] as apodo_anon,
           bool_or(coalesce(g.user_id = auth.uid(), false) or coalesce(g.device = p_device, false)) as yo,
           10 * count(*) filter (where g.ok) as puntos, count(*) filter (where g.ok) as aciertos, count(*) as dias
    from public.anio_dia g
    where g.dia >= date_trunc('week', public.hoy_ar())::date and g.dia <= public.hoy_ar()
    group by 1
  ), r as (
    select rank() over (order by s.puntos desc, s.dias asc) as puesto, coalesce(p.apodo, s.apodo_anon) as apodo,
           s.puntos, s.aciertos, s.dias, s.user_id is not null as cuenta, s.yo
    from s left join public.perfiles p on p.user_id = s.user_id
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

create function public.anio_resumen_dia(p_dia date) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'total', count(*),
    'aciertos', count(*) filter (where ok),
    'porcentaje', coalesce(round(100.0 * count(*) filter (where ok) / nullif(count(*), 0)), 0)
  ) from public.anio_dia where dia = p_dia
$$;

-- ---------- ranking general: ahora suma también ¿De qué año es? ----------
drop function public.general_ranking_semana(uuid);
create function public.general_ranking_semana(p_device uuid default null)
returns table (puesto bigint, apodo text, puntos bigint, quien bigint, copa bigint, grilla bigint, anio bigint, dias bigint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with x as (
    select coalesce(q.user_id::text, q.device::text) as k, q.user_id as uid, q.apodo as ap, q.created_at as t, q.dia as d,
           case when not q.ok then 0 when q.intentos = 1 then 10 when q.intentos = 2 then 8 when q.intentos = 3 then 6
                when q.intentos = 4 then 4 when q.intentos = 5 then 3 else 2 end as pq,
           0 as pc, 0 as pg, 0 as pa,
           coalesce(q.user_id = auth.uid(), false) or coalesce(q.device = p_device, false) as mio
    from public.quien_dia q
    where q.dia >= date_trunc('week', public.hoy_ar())::date and q.dia <= public.hoy_ar()
    union all
    select coalesce(c.user_id::text, c.device::text), c.user_id, c.apodo, c.created_at, c.dia,
           0,
           (array[0,1,2,3,5,7,10])[c.reach + 1],
           0, 0,
           coalesce(c.user_id = auth.uid(), false) or coalesce(c.device = p_device, false)
    from public.copa_dia c
    where c.dia >= date_trunc('week', public.hoy_ar())::date and c.dia <= public.hoy_ar()
    union all
    select coalesce(g.user_id::text, g.device::text), g.user_id, g.apodo, g.created_at, g.dia,
           0, 0,
           g.casilleros + (case when g.casilleros = 9 then 1 else 0 end),
           0,
           coalesce(g.user_id = auth.uid(), false) or coalesce(g.device = p_device, false)
    from public.grilla_dia g
    where g.dia >= date_trunc('week', public.hoy_ar())::date and g.dia <= public.hoy_ar()
    union all
    select coalesce(a.user_id::text, a.device::text), a.user_id, a.apodo, a.created_at, a.dia,
           0, 0, 0,
           case when a.ok then 10 else 0 end,
           coalesce(a.user_id = auth.uid(), false) or coalesce(a.device = p_device, false)
    from public.anio_dia a
    where a.dia >= date_trunc('week', public.hoy_ar())::date and a.dia <= public.hoy_ar()
  ), s as (
    select x.k, min(x.uid::text)::uuid as uid,
           (array_agg(x.ap order by x.t desc) filter (where x.ap is not null))[1] as ap,
           bool_or(x.mio) as mio, sum(x.pq) as pq, sum(x.pc) as pc, sum(x.pg) as pg, sum(x.pa) as pa, count(distinct x.d) as nd
    from x group by x.k
  ), r as (
    select rank() over (order by s.pq + s.pc + s.pg + s.pa desc, s.nd desc) as puesto, coalesce(p.apodo, s.ap) as apodo,
           s.pq + s.pc + s.pg + s.pa as puntos, s.pq as quien, s.pc as copa, s.pg as grilla, s.pa as anio, s.nd as dias,
           s.uid is not null as cuenta, s.mio as yo
    from s left join public.perfiles p on p.user_id = s.uid
  )
  select * from r where r.puesto <= 20 or r.yo order by r.puesto limit 21
$$;

-- ---------- cuenta: vincular el navegador y recuperar resultados ----------
create or replace function public.vincular_dispositivo(p_device uuid) returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text; nc int; nq int; ng int; na int;
begin
  if auth.uid() is null then raise exception 'sin sesion'; end if;
  if p_device is null then return json_build_object('copa', 0, 'quien', 0, 'grilla', 0, 'anio', 0); end if;
  select apodo into a from public.perfiles where user_id = auth.uid();
  delete from public.copa_dia c where c.device = p_device and c.user_id is null
    and exists (select 1 from public.copa_dia x where x.dia = c.dia and x.user_id = auth.uid());
  update public.copa_dia set user_id = auth.uid(), device = null, apodo = coalesce(a, apodo) where device = p_device and user_id is null;
  get diagnostics nc = row_count;
  delete from public.quien_dia q where q.device = p_device and q.user_id is null
    and exists (select 1 from public.quien_dia x where x.dia = q.dia and x.user_id = auth.uid());
  update public.quien_dia set user_id = auth.uid(), device = null, apodo = null where device = p_device and user_id is null;
  get diagnostics nq = row_count;
  delete from public.grilla_dia g where g.device = p_device and g.user_id is null
    and exists (select 1 from public.grilla_dia x where x.dia = g.dia and x.user_id = auth.uid());
  update public.grilla_dia set user_id = auth.uid(), device = null, apodo = null where device = p_device and user_id is null;
  get diagnostics ng = row_count;
  delete from public.anio_dia g where g.device = p_device and g.user_id is null
    and exists (select 1 from public.anio_dia x where x.dia = g.dia and x.user_id = auth.uid());
  update public.anio_dia set user_id = auth.uid(), device = null, apodo = null where device = p_device and user_id is null;
  get diagnostics na = row_count;
  return json_build_object('copa', nc, 'quien', nq, 'grilla', ng, 'anio', na);
end $$;

create or replace function public.mis_resultados() returns json language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else json_build_object(
    'copa', coalesce((select json_agg(json_build_object('dia', dia, 'reach', reach, 'media', media, 'emojis', emojis) order by dia)
                      from public.copa_dia where user_id = auth.uid()), '[]'::json),
    'quien', coalesce((select json_agg(json_build_object('dia', dia, 'intentos', intentos, 'ok', ok, 'filas', filas, 'ids', ids) order by dia)
                       from public.quien_dia where user_id = auth.uid()), '[]'::json),
    'grilla', coalesce((select json_agg(json_build_object('dia', dia, 'puntos', puntos, 'casilleros', casilleros, 'errores', errores, 'celdas', celdas, 'ids', ids) order by dia)
                        from public.grilla_dia where user_id = auth.uid()), '[]'::json),
    'anio', coalesce((select json_agg(json_build_object('dia', dia, 'ok', ok, 'anio', anio) order by dia)
                      from public.anio_dia where user_id = auth.uid()), '[]'::json)
  ) end
$$;

revoke all on function public.anio_puesto(bigint) from public, anon, authenticated;
revoke all on function public.anio_enviar(date, boolean, int, uuid, text), public.anio_ranking_dia(date, uuid),
  public.anio_ranking_semana(uuid), public.anio_resumen_dia(date), public.general_ranking_semana(uuid) from public;
grant execute on function public.anio_enviar(date, boolean, int, uuid, text), public.anio_ranking_dia(date, uuid),
  public.anio_ranking_semana(uuid), public.anio_resumen_dia(date), public.general_ranking_semana(uuid) to anon, authenticated;
