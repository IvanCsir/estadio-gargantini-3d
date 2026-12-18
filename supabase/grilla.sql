-- La grilla leprosa (aplicar sobre ranking-general.sql): tabla, envío, rankings del día y de la semana,
-- y la grilla suma al ranking general. Mismo esquema que ¿Quién es?: un resultado por día, por cuenta (user_id)
-- o, sin cuenta, por navegador (device + apodo).
--
-- Un casillero vale 30, 20, 12 o 6 puntos según cuántos jugadores lo cumplen, y la grilla completa suma +30.
-- El servidor no conoce los jugadores: recibe los puntos de cada casillero (0 = vacío) y recalcula el total.
-- Para el ranking general: 1 punto por casillero lleno, +1 si la grilla está completa (hasta 10 por día).

create table public.grilla_dia (
  id bigint generated always as identity primary key,
  dia date not null,
  user_id uuid references auth.users on delete cascade,
  device uuid,
  apodo text check (apodo is null or char_length(apodo) between 2 and 20),
  puntos smallint not null check (puntos between 0 and 300),
  casilleros smallint not null check (casilleros between 0 and 9),
  errores smallint not null check (errores between 0 and 9),
  celdas smallint[] not null,
  ids int[] not null,
  created_at timestamptz not null default now(),
  constraint grilla_dia_quien check ((user_id is not null) <> (device is not null)),
  constraint grilla_dia_apodo_anon check (user_id is not null or apodo is not null),
  constraint grilla_dia_intentos check (casilleros + errores <= 9)
);
create unique index grilla_dia_user on public.grilla_dia (dia, user_id) where user_id is not null;
create unique index grilla_dia_device on public.grilla_dia (dia, device) where device is not null;
create index grilla_dia_rank on public.grilla_dia (dia, puntos desc, casilleros desc, created_at);
alter table public.grilla_dia enable row level security;
revoke all on public.grilla_dia from anon, authenticated;

create function public.grilla_puesto(p_id bigint) returns json language sql stable security definer set search_path = '' as $$
  with r as (
    select id, rank() over (order by puntos desc, casilleros desc, created_at) as puesto
    from public.grilla_dia where dia = (select dia from public.grilla_dia where id = p_id)
  )
  select json_build_object('puesto', (select puesto from r where id = p_id), 'total', (select count(*) from r))
$$;

-- p_celdas: 9 números, uno por casillero (0 vacío; 6, 12, 20 o 30 si está lleno)
-- p_ids: los jugadores acertados, sin repetir
create function public.grilla_enviar(p_dia date, p_celdas int[], p_errores int, p_ids int[],
                                     p_device uuid default null, p_apodo text default null)
returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text; c int; v_n int := 0; v_pts int := 0; v_id bigint;
begin
  if auth.uid() is not null then
    if not exists (select 1 from public.perfiles where user_id = auth.uid()) then raise exception 'sin apodo'; end if;
  else
    if p_device is null then raise exception 'device invalido'; end if;
    a := public.limpiar_apodo(p_apodo);
    if a is null then raise exception 'apodo invalido'; end if;
  end if;
  if p_dia is null or p_dia > public.hoy_ar() or p_dia < public.hoy_ar() - 1 then raise exception 'dia invalido'; end if;
  if coalesce(array_length(p_celdas, 1), 0) <> 9 or p_errores is null or p_errores < 0 or p_errores > 9 then raise exception 'resultado invalido'; end if;
  foreach c in array p_celdas loop
    if c is null or c not in (0, 6, 12, 20, 30) then raise exception 'resultado invalido'; end if;
    if c > 0 then v_n := v_n + 1; v_pts := v_pts + c; end if;
  end loop;
  if v_n + p_errores > 9 then raise exception 'resultado invalido'; end if;
  if v_n = 9 then v_pts := v_pts + 30; end if;
  if coalesce(array_length(p_ids, 1), 0) <> v_n or (select count(distinct x) from unnest(p_ids) x) <> v_n then raise exception 'resultado invalido'; end if;
  if auth.uid() is not null then
    insert into public.grilla_dia (dia, user_id, puntos, casilleros, errores, celdas, ids)
    values (p_dia, auth.uid(), v_pts, v_n, p_errores, p_celdas::smallint[], p_ids)
    on conflict (dia, user_id) where user_id is not null do nothing;
    select id into v_id from public.grilla_dia where dia = p_dia and user_id = auth.uid();
  else
    insert into public.grilla_dia (dia, device, apodo, puntos, casilleros, errores, celdas, ids)
    values (p_dia, p_device, a, v_pts, v_n, p_errores, p_celdas::smallint[], p_ids)
    on conflict (dia, device) where device is not null do nothing;
    select id into v_id from public.grilla_dia where dia = p_dia and device = p_device;
  end if;
  return public.grilla_puesto(v_id);
end $$;

create function public.grilla_ranking_dia(p_dia date, p_device uuid default null)
returns table (puesto bigint, apodo text, puntos smallint, casilleros smallint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select rank() over (order by g.puntos desc, g.casilleros desc, g.created_at) as puesto, coalesce(p.apodo, g.apodo) as apodo,
           g.puntos, g.casilleros, g.user_id is not null as cuenta,
           coalesce(g.user_id = auth.uid(), false) or coalesce(g.device = p_device, false) as yo
    from public.grilla_dia g left join public.perfiles p on p.user_id = g.user_id
    where g.dia = p_dia
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

-- semana (lunes a domingo, hora argentina): suma de los puntos de cada día
create function public.grilla_ranking_semana(p_device uuid default null)
returns table (puesto bigint, apodo text, puntos bigint, dias bigint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select coalesce(g.user_id::text, g.device::text) as k, min(g.user_id::text)::uuid as user_id,
           (array_agg(g.apodo order by g.created_at desc))[1] as apodo_anon,
           bool_or(coalesce(g.user_id = auth.uid(), false) or coalesce(g.device = p_device, false)) as yo,
           sum(g.puntos) as puntos, count(*) as dias, sum(g.casilleros) as casilleros
    from public.grilla_dia g
    where g.dia >= date_trunc('week', public.hoy_ar())::date and g.dia <= public.hoy_ar()
    group by 1
  ), r as (
    select rank() over (order by s.puntos desc, s.casilleros desc, s.dias desc) as puesto, coalesce(p.apodo, s.apodo_anon) as apodo,
           s.puntos, s.dias, s.user_id is not null as cuenta, s.yo
    from s left join public.perfiles p on p.user_id = s.user_id
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

create function public.grilla_resumen_dia(p_dia date) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'total', count(*),
    'completas', count(*) filter (where casilleros = 9),
    'promedio', round(avg(casilleros), 1)
  ) from public.grilla_dia where dia = p_dia
$$;

-- ---------- ranking general: ahora suma también la grilla ----------
drop function public.general_ranking_semana(uuid);
create function public.general_ranking_semana(p_device uuid default null)
returns table (puesto bigint, apodo text, puntos bigint, quien bigint, copa bigint, grilla bigint, dias bigint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with x as (
    select coalesce(q.user_id::text, q.device::text) as k, q.user_id as uid, q.apodo as ap, q.created_at as t, q.dia as d,
           case when not q.ok then 0 when q.intentos = 1 then 10 when q.intentos = 2 then 8 when q.intentos = 3 then 6
                when q.intentos = 4 then 4 when q.intentos = 5 then 3 else 2 end as pq,
           0 as pc, 0 as pg,
           coalesce(q.user_id = auth.uid(), false) or coalesce(q.device = p_device, false) as mio
    from public.quien_dia q
    where q.dia >= date_trunc('week', public.hoy_ar())::date and q.dia <= public.hoy_ar()
    union all
    select coalesce(c.user_id::text, c.device::text), c.user_id, c.apodo, c.created_at, c.dia,
           0,
           (array[0,1,2,3,5,7,10])[c.reach + 1],
           0,
           coalesce(c.user_id = auth.uid(), false) or coalesce(c.device = p_device, false)
    from public.copa_dia c
    where c.dia >= date_trunc('week', public.hoy_ar())::date and c.dia <= public.hoy_ar()
    union all
    select coalesce(g.user_id::text, g.device::text), g.user_id, g.apodo, g.created_at, g.dia,
           0, 0,
           g.casilleros + (case when g.casilleros = 9 then 1 else 0 end),
           coalesce(g.user_id = auth.uid(), false) or coalesce(g.device = p_device, false)
    from public.grilla_dia g
    where g.dia >= date_trunc('week', public.hoy_ar())::date and g.dia <= public.hoy_ar()
  ), s as (
    select x.k, min(x.uid::text)::uuid as uid,
           (array_agg(x.ap order by x.t desc) filter (where x.ap is not null))[1] as ap,
           bool_or(x.mio) as mio, sum(x.pq) as pq, sum(x.pc) as pc, sum(x.pg) as pg, count(distinct x.d) as nd
    from x group by x.k
  ), r as (
    select rank() over (order by s.pq + s.pc + s.pg desc, s.nd desc) as puesto, coalesce(p.apodo, s.ap) as apodo,
           s.pq + s.pc + s.pg as puntos, s.pq as quien, s.pc as copa, s.pg as grilla, s.nd as dias, s.uid is not null as cuenta, s.mio as yo
    from s left join public.perfiles p on p.user_id = s.uid
  )
  select * from r where r.puesto <= 20 or r.yo order by r.puesto limit 21
$$;

-- ---------- cuenta: vincular el navegador y recuperar resultados ----------
create or replace function public.vincular_dispositivo(p_device uuid) returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text; nc int; nq int; ng int;
begin
  if auth.uid() is null then raise exception 'sin sesion'; end if;
  if p_device is null then return json_build_object('copa', 0, 'quien', 0, 'grilla', 0); end if;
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
  return json_build_object('copa', nc, 'quien', nq, 'grilla', ng);
end $$;

create or replace function public.mis_resultados() returns json language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else json_build_object(
    'copa', coalesce((select json_agg(json_build_object('dia', dia, 'reach', reach, 'media', media, 'emojis', emojis) order by dia)
                      from public.copa_dia where user_id = auth.uid()), '[]'::json),
    'quien', coalesce((select json_agg(json_build_object('dia', dia, 'intentos', intentos, 'ok', ok, 'filas', filas, 'ids', ids) order by dia)
                       from public.quien_dia where user_id = auth.uid()), '[]'::json),
    'grilla', coalesce((select json_agg(json_build_object('dia', dia, 'puntos', puntos, 'casilleros', casilleros, 'errores', errores, 'celdas', celdas, 'ids', ids) order by dia)
                        from public.grilla_dia where user_id = auth.uid()), '[]'::json)
  ) end
$$;

revoke all on function public.grilla_puesto(bigint) from public, anon, authenticated;
revoke all on function public.grilla_enviar(date, int[], int, int[], uuid, text), public.grilla_ranking_dia(date, uuid),
  public.grilla_ranking_semana(uuid), public.grilla_resumen_dia(date), public.general_ranking_semana(uuid) from public;
grant execute on function public.grilla_enviar(date, int[], int, int[], uuid, text), public.grilla_ranking_dia(date, uuid),
  public.grilla_ranking_semana(uuid), public.grilla_resumen_dia(date), public.general_ranking_semana(uuid) to anon, authenticated;
