-- Retira el ranking de la Copa del Día por dispositivo (ranking.sql): ahora los rankings usan cuenta de Google (cuentas.sql).
drop function public.enviar_resultado(date, uuid, text, int, int, text, text, jsonb);
drop function public.ranking_dia(date, uuid);
drop function public.ranking_semana(uuid);
drop function public.resumen_dia(date);
drop function public.puesto_dia(date, uuid);
