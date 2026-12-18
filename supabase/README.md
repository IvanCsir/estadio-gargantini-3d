# Ranking de la Copa del Día (Supabase)

Proyecto `La Catedral` (región sa-east-1). `ranking.sql` es el esquema aplicado: una tabla `copa_dia` cerrada (RLS sin políticas y sin permisos para `anon`) y cuatro funciones públicas que llama `copa.html` por `/rest/v1/rpc/`:

- `enviar_resultado`: guarda el resultado del día (uno por día y navegador, no se pisa), valida apodo, ronda, media, casillas, formación y equipo; devuelve `{puesto, total}`.
- `ranking_dia(p_dia, p_device)`: los 20 primeros del día y tu fila.
- `ranking_semana(p_device)`: puntos de lunes a domingo (1 por ronda superada, 10 por salir campeón).
- `resumen_dia(p_dia)`: cuántos jugaron, cuántos salieron campeones y el jugador más elegido.

La clave que usa la página es la publicable (es pública por diseño); todo el acceso pasa por esas funciones.
