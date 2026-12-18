-- Rankings mixtos (aplicado sobre cuentas.sql): se puede entrar con cuenta de Google (cuenta = true, ✓ en la página)
-- o solo con apodo, atado al navegador (p_device). Al iniciar sesión, lo jugado con apodo en ese navegador pasa a la cuenta.

alter table public.quien_dia alter column user_id drop not null;
alter table public.quien_dia add column device uuid, add column apodo text check (apodo is null or char_length(apodo) between 2 and 20);
alter table public.quien_dia drop constraint quien_dia_dia_user_id_key;
create unique index quien_dia_user on public.quien_dia (dia, user_id) where user_id is not null;
create unique index quien_dia_device on public.quien_dia (dia, device) where device is not null;
alter table public.quien_dia add constraint quien_dia_quien check ((user_id is not null) <> (device is not null));
alter table public.quien_dia add constraint quien_dia_apodo_anon check (user_id is not null or apodo is not null);

drop function public.copa_enviar(date, int, int, text, text, jsonb);
drop function public.copa_puesto(date, uuid);
drop function public.copa_ranking_dia(date);
drop function public.copa_ranking_semana();
drop function public.quien_enviar(date, int, boolean, text[], int[]);
drop function public.quien_puesto(date, uuid);
drop function public.quien_ranking_dia(date);
drop function public.quien_ranking_semana();

-- ---------- Copa del Día ----------
create function public.copa_puesto(p_id bigint) returns json language sql stable security definer set search_path = '' as $$
  with r as (
    select id, rank() over (order by reach desc, media desc, created_at) as puesto
    from public.copa_dia where dia = (select dia from public.copa_dia where id = p_id)
  )
  select json_build_object('puesto', (select puesto from r where id = p_id), 'total', (select count(*) from r))
$$;

-- con sesión: va a la cuenta (el apodo sale del perfil). Sin sesión: p_device y p_apodo.
create function public.copa_enviar(p_dia date, p_reach int, p_media int, p_emojis text, p_formacion text, p_equipo jsonb,
                                   p_device uuid default null, p_apodo text default null)
returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text; v_id bigint;
begin
  if auth.uid() is not null then
    select apodo into a from public.perfiles where user_id = auth.uid();
    if a is null then raise exception 'sin apodo'; end if;
  else
    if p_device is null then raise exception 'device invalido'; end if;
    a := public.limpiar_apodo(p_apodo);
    if a is null then raise exception 'apodo invalido'; end if;
  end if;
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
  if auth.uid() is not null then
    insert into public.copa_dia (dia, user_id, apodo, reach, media, emojis, formacion, equipo)
    values (p_dia, auth.uid(), a, p_reach, p_media, p_emojis, p_formacion, p_equipo)
    on conflict (dia, user_id) where user_id is not null do nothing;
    select id into v_id from public.copa_dia where dia = p_dia and user_id = auth.uid();
  else
    insert into public.copa_dia (dia, device, apodo, reach, media, emojis, formacion, equipo)
    values (p_dia, p_device, a, p_reach, p_media, p_emojis, p_formacion, p_equipo)
    on conflict (dia, device) do nothing;
    select id into v_id from public.copa_dia where dia = p_dia and device = p_device;
  end if;
  return public.copa_puesto(v_id);
end $$;

-- cuenta: entró con Google · yo: es tu fila (por cuenta o por este dispositivo)
create function public.copa_ranking_dia(p_dia date, p_device uuid default null)
returns table (puesto bigint, apodo text, reach smallint, media smallint, emojis text, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select rank() over (order by c.reach desc, c.media desc, c.created_at) as puesto, c.apodo, c.reach, c.media, c.emojis,
           c.user_id is not null as cuenta,
           coalesce(c.user_id = auth.uid(), false) or coalesce(c.device = p_device, false) as yo
    from public.copa_dia c where c.dia = p_dia
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

create function public.copa_ranking_semana(p_device uuid default null)
returns table (puesto bigint, apodo text, puntos bigint, dias bigint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select coalesce(c.user_id::text, c.device::text) as quien, bool_or(c.user_id is not null) as cuenta,
           bool_or(coalesce(c.user_id = auth.uid(), false) or coalesce(c.device = p_device, false)) as yo,
           (array_agg(c.apodo order by c.created_at desc))[1] as apodo,
           sum(case when c.reach = 6 then 10 else c.reach end) as puntos,
           count(*) as dias,
           max(c.reach) as mejor
    from public.copa_dia c
    where c.dia >= date_trunc('week', public.hoy_ar())::date and c.dia <= public.hoy_ar()
    group by 1
  ), r as (
    select rank() over (order by puntos desc, mejor desc, dias desc) as puesto, apodo, puntos, dias, cuenta, yo from s
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

create or replace function public.copa_resumen_dia(p_dia date) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'total', (select count(*) from public.copa_dia where dia = p_dia),
    'campeones', (select count(*) from public.copa_dia where dia = p_dia and reach = 6),
    'top', (select json_build_object('id', (e->>'id')::int, 'y', e->>'y', 'veces', count(*))
            from public.copa_dia c, jsonb_array_elements(c.equipo) e
            where c.dia = p_dia group by e->>'id', e->>'y' order by count(*) desc limit 1)
  )
$$;

-- ---------- ¿Quién es? ----------
create function public.quien_puesto(p_id bigint) returns json language sql stable security definer set search_path = '' as $$
  with r as (
    select id, rank() over (order by ok desc, intentos, created_at) as puesto
    from public.quien_dia where dia = (select dia from public.quien_dia where id = p_id)
  )
  select json_build_object('puesto', (select puesto from r where id = p_id), 'total', (select count(*) from r))
$$;

create function public.quien_enviar(p_dia date, p_intentos int, p_ok boolean, p_filas text[], p_ids int[],
                                    p_device uuid default null, p_apodo text default null)
returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text; f text; v_id bigint;
begin
  if auth.uid() is not null then
    if not exists (select 1 from public.perfiles where user_id = auth.uid()) then raise exception 'sin apodo'; end if;
  else
    if p_device is null then raise exception 'device invalido'; end if;
    a := public.limpiar_apodo(p_apodo);
    if a is null then raise exception 'apodo invalido'; end if;
  end if;
  if p_dia is null or p_dia > public.hoy_ar() or p_dia < public.hoy_ar() - 1 then raise exception 'dia invalido'; end if;
  if p_intentos is null or p_intentos < 1 or p_intentos > 6 or p_ok is null then raise exception 'resultado invalido'; end if;
  if not p_ok and p_intentos <> 6 then raise exception 'resultado invalido'; end if;
  if coalesce(array_length(p_filas, 1), 0) <> p_intentos or coalesce(array_length(p_ids, 1), 0) <> p_intentos then raise exception 'filas invalidas'; end if;
  foreach f in array p_filas loop
    if f is null or f !~ '^[🟩🟨⬛]{6}$' then raise exception 'filas invalidas'; end if;
  end loop;
  if p_ok and p_filas[p_intentos] <> '🟩🟩🟩🟩🟩🟩' then raise exception 'filas invalidas'; end if;
  if exists (select 1 from unnest(p_filas[1:p_intentos - (case when p_ok then 1 else 0 end)]) x where x = '🟩🟩🟩🟩🟩🟩') then raise exception 'filas invalidas'; end if;
  if auth.uid() is not null then
    insert into public.quien_dia (dia, user_id, intentos, ok, filas, ids)
    values (p_dia, auth.uid(), p_intentos, p_ok, p_filas, p_ids)
    on conflict (dia, user_id) where user_id is not null do nothing;
    select id into v_id from public.quien_dia where dia = p_dia and user_id = auth.uid();
  else
    insert into public.quien_dia (dia, device, apodo, intentos, ok, filas, ids)
    values (p_dia, p_device, a, p_intentos, p_ok, p_filas, p_ids)
    on conflict (dia, device) where device is not null do nothing;
    select id into v_id from public.quien_dia where dia = p_dia and device = p_device;
  end if;
  return public.quien_puesto(v_id);
end $$;

create function public.quien_ranking_dia(p_dia date, p_device uuid default null)
returns table (puesto bigint, apodo text, intentos smallint, ok boolean, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select rank() over (order by q.ok desc, q.intentos, q.created_at) as puesto, coalesce(p.apodo, q.apodo) as apodo, q.intentos, q.ok,
           q.user_id is not null as cuenta,
           coalesce(q.user_id = auth.uid(), false) or coalesce(q.device = p_device, false) as yo
    from public.quien_dia q left join public.perfiles p on p.user_id = q.user_id
    where q.dia = p_dia
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

create function public.quien_ranking_semana(p_device uuid default null)
returns table (puesto bigint, apodo text, puntos bigint, dias bigint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select coalesce(q.user_id::text, q.device::text) as quien, min(q.user_id::text)::uuid as user_id,
           (array_agg(q.apodo order by q.created_at desc))[1] as apodo_anon,
           bool_or(coalesce(q.user_id = auth.uid(), false) or coalesce(q.device = p_device, false)) as yo,
           sum(case when q.ok then 7 - q.intentos else 0 end) as puntos, count(*) as dias,
           sum(case when q.ok then 1 else 0 end) as acertados
    from public.quien_dia q
    where q.dia >= date_trunc('week', public.hoy_ar())::date and q.dia <= public.hoy_ar()
    group by 1
  ), r as (
    select rank() over (order by s.puntos desc, s.acertados desc, s.dias desc) as puesto, coalesce(p.apodo, s.apodo_anon) as apodo,
           s.puntos, s.dias, s.user_id is not null as cuenta, s.yo
    from s left join public.perfiles p on p.user_id = s.user_id
  )
  select * from r where puesto <= 20 or yo order by puesto limit 21
$$;

-- ---------- pasar a la cuenta lo jugado con apodo en este dispositivo ----------
create function public.vincular_dispositivo(p_device uuid) returns json language plpgsql volatile security definer set search_path = '' as $$
declare a text; nc int; nq int;
begin
  if auth.uid() is null then raise exception 'sin sesion'; end if;
  if p_device is null then return json_build_object('copa', 0, 'quien', 0); end if;
  select apodo into a from public.perfiles where user_id = auth.uid();
  -- si la cuenta ya tiene resultado ese día, el del dispositivo sobra
  delete from public.copa_dia c where c.device = p_device and c.user_id is null
    and exists (select 1 from public.copa_dia x where x.dia = c.dia and x.user_id = auth.uid());
  update public.copa_dia set user_id = auth.uid(), device = null, apodo = coalesce(a, apodo) where device = p_device and user_id is null;
  get diagnostics nc = row_count;
  delete from public.quien_dia q where q.device = p_device and q.user_id is null
    and exists (select 1 from public.quien_dia x where x.dia = q.dia and x.user_id = auth.uid());
  update public.quien_dia set user_id = auth.uid(), device = null, apodo = null where device = p_device and user_id is null;
  get diagnostics nq = row_count;
  return json_build_object('copa', nc, 'quien', nq);
end $$;

revoke all on function public.copa_puesto(bigint), public.quien_puesto(bigint) from public, anon, authenticated;
revoke all on function public.copa_enviar(date, int, int, text, text, jsonb, uuid, text), public.copa_ranking_dia(date, uuid), public.copa_ranking_semana(uuid),
  public.quien_enviar(date, int, boolean, text[], int[], uuid, text), public.quien_ranking_dia(date, uuid), public.quien_ranking_semana(uuid),
  public.vincular_dispositivo(uuid) from public;
grant execute on function public.copa_enviar(date, int, int, text, text, jsonb, uuid, text), public.copa_ranking_dia(date, uuid), public.copa_ranking_semana(uuid),
  public.quien_enviar(date, int, boolean, text[], int[], uuid, text), public.quien_ranking_dia(date, uuid), public.quien_ranking_semana(uuid) to anon, authenticated;
grant execute on function public.vincular_dispositivo(uuid) to authenticated;
revoke execute on function public.vincular_dispositivo(uuid) from anon;
