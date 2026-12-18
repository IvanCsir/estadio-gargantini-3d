-- Ranking general de la semana (aplicado sobre apodo-sin-cuenta.sql): suma ¿Quién es? y Copa del Día.
-- Cada juego da hasta 10 puntos por día, así pesan lo mismo:
--   ¿Quién es?: 10 al primer intento, 8 al segundo, 6, 4, 3 y 2 al sexto; 0 si no salió.
--   Copa del Día: campeón 10, final 7, semifinal 5, cuartos 3, octavos 2, 16avos 1, 32avos 0.
-- Una misma persona es su cuenta (user_id) o, sin cuenta, su navegador (device), como en los otros rankings.

create function public.general_ranking_semana(p_device uuid default null)
returns table (puesto bigint, apodo text, puntos bigint, quien bigint, copa bigint, dias bigint, cuenta boolean, yo boolean)
language sql stable security definer set search_path = '' as $$
  with x as (
    select coalesce(q.user_id::text, q.device::text) as k, q.user_id as uid, q.apodo as ap, q.created_at as t, q.dia as d,
           case when not q.ok then 0 when q.intentos = 1 then 10 when q.intentos = 2 then 8 when q.intentos = 3 then 6
                when q.intentos = 4 then 4 when q.intentos = 5 then 3 else 2 end as pq,
           0 as pc,
           coalesce(q.user_id = auth.uid(), false) or coalesce(q.device = p_device, false) as mio
    from public.quien_dia q
    where q.dia >= date_trunc('week', public.hoy_ar())::date and q.dia <= public.hoy_ar()
    union all
    select coalesce(c.user_id::text, c.device::text), c.user_id, c.apodo, c.created_at, c.dia,
           0,
           (array[0,1,2,3,5,7,10])[c.reach + 1],
           coalesce(c.user_id = auth.uid(), false) or coalesce(c.device = p_device, false)
    from public.copa_dia c
    where c.dia >= date_trunc('week', public.hoy_ar())::date and c.dia <= public.hoy_ar()
  ), s as (
    select x.k, min(x.uid::text)::uuid as uid,
           (array_agg(x.ap order by x.t desc) filter (where x.ap is not null))[1] as ap,
           bool_or(x.mio) as mio, sum(x.pq) as pq, sum(x.pc) as pc, count(distinct x.d) as nd
    from x group by x.k
  ), r as (
    select rank() over (order by s.pq + s.pc desc, s.nd desc) as puesto, coalesce(p.apodo, s.ap) as apodo,
           s.pq + s.pc as puntos, s.pq as quien, s.pc as copa, s.nd as dias, s.uid is not null as cuenta, s.mio as yo
    from s left join public.perfiles p on p.user_id = s.uid
  )
  select * from r where r.puesto <= 20 or r.yo order by r.puesto limit 21
$$;

revoke all on function public.general_ranking_semana(uuid) from public;
grant execute on function public.general_ranking_semana(uuid) to anon, authenticated;
