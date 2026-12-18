# Rankings de los juegos (Supabase)

Proyecto `La Catedral` (región sa-east-1). Las tablas están cerradas (RLS sin políticas y sin permisos para `anon` ni `authenticated`): todo el acceso pasa por funciones que las páginas llaman por `/rest/v1/rpc/`. La clave que usan las páginas es la publicable (es pública por diseño).

## Con cuenta de Google o solo con apodo (`cuentas.sql` + `apodo-sin-cuenta.sql`)

Se entra a los rankings de dos formas (`js/cuenta.js`): con Google (aparece con ✓, columna `cuenta`) o solo con apodo, atado al navegador (`p_device` + `p_apodo`). Cada cuenta tiene un apodo (tabla `perfiles`), que se usa en los dos juegos. Al iniciar sesión, `vincular_dispositivo(p_device)` pasa a la cuenta lo jugado con apodo en ese navegador (si la cuenta ya tenía resultado ese día, el del navegador se descarta). Las funciones de envío y de ranking de abajo aceptan además `p_device` (y `p_apodo` para enviar sin sesión).

El inicio de sesión usa el botón propio de Google (Google Identity Services, ID de cliente en `js/cuenta.js`) y `signInWithIdToken`: la ventana de Google muestra el nombre de la app y la dirección de la página, no la de Supabase. Si ese botón no carga, queda el inicio de sesión por redirección de Supabase.

- `mi_perfil()`, `guardar_apodo(p_apodo)`: el apodo de la cuenta (pasa por el mismo filtro que antes).
- Copa del Día: `copa_enviar(...)`, `copa_ranking_dia(p_dia)`, `copa_ranking_semana()`, `copa_resumen_dia(p_dia)`.
- ¿Quién es?: `quien_enviar(p_dia, p_intentos, p_ok, p_filas, p_ids)`, `quien_ranking_dia(p_dia)`, `quien_ranking_semana()`, `quien_resumen_dia(p_dia)`. Semana: 6 puntos si lo sacás al primer intento, 1 al sexto, 0 si no salió.
- General (`ranking-general.sql`): `general_ranking_semana(p_device)` suma los dos juegos de la semana, hasta 10 puntos por juego y por día (¿Quién es?: 10/8/6/4/3/2 según el intento; Copa: campeón 10, final 7, semi 5, cuartos 3, octavos 2, 16avos 1). Se ve en la pestaña General del ranking de cada juego.
- La grilla leprosa (`grilla.sql`, aplicar después de `ranking-general.sql`): tabla `grilla_dia` y `grilla_enviar(p_dia, p_celdas, p_errores, p_ids, p_device, p_apodo)`, `grilla_ranking_dia`, `grilla_ranking_semana`, `grilla_resumen_dia`. El servidor recibe los puntos de cada casillero (0, 6, 12, 20 o 30) y recalcula el total (+30 si están los 9). Además cambia `general_ranking_semana` (ahora devuelve la columna `grilla`: 1 punto por casillero lleno y 1 más si está completa, hasta 10 por día) y amplía `vincular_dispositivo` y `mis_resultados`. Hay que aplicarlo antes de publicar las páginas nuevas.
- ¿De qué año es? (`anio.sql`, aplicar después de `grilla.sql`): tabla `anio_dia` y `anio_enviar(p_dia, p_ok, p_anio, p_device, p_apodo)`, `anio_ranking_dia`, `anio_ranking_semana`, `anio_resumen_dia`. Un intento por día: 10 puntos si acertó, 0 si no (el servidor no conoce los planteles, confía en `p_ok` como el resto). Además cambia `general_ranking_semana` (nueva columna `anio`: 10 por día acertado) y amplía `vincular_dispositivo` y `mis_resultados`. Hay que aplicarlo antes de publicar `anio.html` con el ranking.
- `mis_resultados()`: los resultados de la cuenta, para tener la misma racha en todos los dispositivos.

Enviar, el perfil y `mis_resultados` solo los puede usar `authenticated`; los rankings y resúmenes, cualquiera. Un resultado por día y por cuenta (no se pisa).

### Configurar el inicio de sesión con Google

1. **Google Cloud Console** (console.cloud.google.com), en un proyecto nuevo o uno tuyo:
   - *APIs y servicios → Pantalla de consentimiento de OAuth* (o *Google Auth Platform → Branding*): tipo **Externo**, nombre "La Catedral en 3D", tu mail de soporte, logo opcional. Alcances: solo los básicos (`email`, `profile`, `openid`), que no necesitan verificación. Después, en *Público*, tocá **Publicar app** (si queda "en prueba", solo pueden entrar los usuarios de prueba que cargues).
   - *Credenciales → Crear credenciales → ID de cliente de OAuth*, tipo **Aplicación web**:
     - Orígenes de JavaScript autorizados: `https://ivancsir.github.io` (y `http://localhost:8138` para probar en la compu)
     - URI de redireccionamiento autorizados: `https://czlxunxehmzmhklqhyaf.supabase.co/auth/v1/callback`
   - Copiá el **ID de cliente** y el **Secreto del cliente**.
2. **Supabase → Authentication → Sign In / Providers → Google**: activalo y pegá el ID y el secreto. Guardá.
3. **Supabase → Authentication → URL Configuration**:
   - Site URL: `https://ivancsir.github.io/la-catedral/juegos.html`
   - Redirect URLs: `https://ivancsir.github.io/la-catedral/**` y, para probar en la compu, `http://localhost:8137/**` y `http://localhost:8138/**`.

En la pantalla de Google va a figurar la dirección `czlxunxehmzmhklqhyaf.supabase.co`; para que diga otra cosa hace falta un dominio propio en Supabase (es pago).

## Por dispositivo (`ranking.sql`, retirado)

El esquema original: el ranking de la Copa del Día por navegador, sin cuenta. De ahí siguen en uso la tabla `copa_dia`, `hoy_ar()` y `limpiar_apodo()`; sus funciones públicas (`enviar_resultado`, `ranking_dia`, `ranking_semana`, `resumen_dia`, `puesto_dia`) se borraron con `borrar-ranking-por-dispositivo.sql`. La columna `device` de `copa_dia` quedó (vacía en los resultados nuevos).
