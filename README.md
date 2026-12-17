# la-catedral

Estadio Bautista Gargantini en 3D (HTML + Three.js, sin build). Se sirve la carpeta con cualquier servidor estático.

## Estructura

- `index.html`: la página del estadio; carga `css/estilo.css` y `js/main.js`.
- `js/main.js`: importa los módulos en orden; cada uno arma su parte de la escena al cargarse.
  - `nucleo.js` (renderer, escena, cámara, utilidades), `materiales.js`, `escudo.js` (imagen embebida)
  - `cielo.js`, `entorno.js` (suelo, calles, ciudad, muro), `cancha.js`
  - `tribunas.js` (`buildStand` y texturas pintadas) y una por tribuna: `oeste.js`, `este.js`, `sur.js`, `norte.js`
  - `playon.js`, `canchas.js`, `tunel.js` (túnel, vestuarios y zonas caminables), `paisaje.js` (torres, árboles, cordillera)
  - `hora.js` (ciclo día/noche) e `interaccion.js` (cámara, interfaz, puntero, movimiento y bucle)
- `vendor/three/`: Three.js 0.170.0 (build minificado, `OrbitControls` y `BufferGeometryUtils`, con su licencia MIT), copiado del paquete de npm para no depender de un CDN.
- `copa.html` + `copa-datos.js`: el juego de la Copa (al entrar a `index.html` un pop-up lo promociona, una vez por sesión); `scripts/generar-copa-datos.mjs` genera los datos.

Los módulos respetan el orden original: cada uno solo importa de los anteriores.
