# la-catedral

Estadio Bautista Gargantini en 3D (HTML + Three.js, sin build). Se sirve la carpeta con cualquier servidor estático.

## Estructura

- `index.html`: la portada "La Catedral", con dos cajas: Juegos (`juegos.html`, con el ranking general de la semana; la caja muestra el estado de ¿Quién es?, la Copa y la grilla) y La Catedral en 3D.
- `estadio.html`: la página del estadio en 3D; carga `css/estilo.css` y `js/main.js`.
- `js/main.js`: importa los módulos en orden; cada uno arma su parte de la escena al cargarse.
  - `nucleo.js` (renderer, escena, cámara, utilidades), `materiales.js`, `escudo.js` (imagen embebida)
  - `cielo.js`, `entorno.js` (suelo, calles, ciudad, muro), `cancha.js`
  - `tribunas.js` (`buildStand` y texturas pintadas) y una por tribuna: `oeste.js`, `este.js`, `sur.js`, `norte.js`
  - `playon.js`, `canchas.js`, `tunel.js` (túnel, vestuarios y zonas caminables), `paisaje.js` (torres, árboles, cordillera)
  - `hora.js` (ciclo día/noche) e `interaccion.js` (cámara, interfaz, puntero, movimiento y bucle)
- `vendor/three/`: Three.js 0.170.0 (build minificado, `OrbitControls` y `BufferGeometryUtils`, con su licencia MIT), copiado del paquete de npm para no depender de un CDN.
- `grilla.html`: La grilla leprosa (3x3 con pistas cruzadas, 9 intentos). Usa los datos de `copa-datos.js`; la grilla del día sale de una semilla con la fecha en hora argentina (`grilla.html?practica` para una al azar). Puntos según cuántos jugadores cumplen cada casillero. Guarda en `localStorage` (`lepra.grilla`), tiene ranking en Supabase (`supabase/grilla.sql`) y suma al ranking general de la semana.
- `anio.html`: ¿De qué año es? (4 jugadores que coinciden en un único año, un solo intento: 10 puntos si acertás, 0 si no). Usa `copa-datos.js` (temporadas 2010 en adelante), semilla con la fecha argentina, `anio.html?practica` para uno al azar. Guarda en `localStorage` (`lepra.anio`, `lepra.anioarm`), tiene ranking en Supabase (`supabase/anio.sql`) y suma al ranking general de la semana.
- `quien.html`: ¿Quién es? (un jugador misterioso por día, 6 intentos con pistas progresivas). Mismo esquema de datos, rachas y ranking.
- `copa.html` + `copa-datos.js`: el juego de la Copa; `scripts/generar-copa-datos.mjs` genera los datos.
  - Cada partida sale de una semilla (planteles en orden y Copa). Modos: libre, Copa del Día (`copa.html?dia`, semilla de la fecha en hora argentina, una por día y en Difícil) y desafío (`copa.html?d=CÓDIGO&r=ronda&m=media[&h=1]`, el link de "Desafiá a un amigo").
  - Estadísticas, rachas, mejor once y la Copa del Día en curso se guardan en `localStorage` (claves `lepra.*`).
  - Ranking de la Copa del Día (hoy y semana) y datos de la comunidad en Supabase: ver `supabase/`.

Los módulos respetan el orden original: cada uno solo importa de los anteriores.
