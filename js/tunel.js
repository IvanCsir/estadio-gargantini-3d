import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, scene } from './nucleo.js';
import { M, canvasTex, std } from './materiales.js';
import { FOSA_E, PIT, WALL, box } from './entorno.js';
import { V, beam, signTex } from './tribunas.js';

// ---------- Túnel y vestuarios (bajo tierra, debajo de la Platea Oeste) ----------
// La boca sale desde el piso junto a la línea de banda; una escalera baja al pasillo que corre
// por debajo de la platea hasta los vestuarios, que quedan bajo las filas altas.
// Cada lado (local al norte, visitante al sur) se arma con coordenadas propias dentro de su grupo, y el del
// visitante se corre PIT.dzs[1] hacia el sur (el local queda donde estaba)
const tunnel = new THREE.Group(); tunnel.position.set(0, -PIT.depth - .05, PIT.dzs[0]); scene.add(tunnel);
const tunnelS = new THREE.Group(); tunnelS.position.set(0, -PIT.depth - .05, PIT.dzs[1]); scene.add(tunnelS);
const HOLES_IN = PIT.holes.map(([a, b], i) => [a - PIT.dzs[i], b - PIT.dzs[i]]);
{
  // Boca: paredes laterales del hueco, escalera, dintel bajo el muro de la platea y barandas en superficie
  const pitWall = std(0xd9dde3, { roughness: .85 }), n = 12, run = (PIT.x1 - PIT.x0) / n, rise = PIT.depth / n;
  const pitLen = PIT.x1 - PIT.x0, pitC = (PIT.x0 + PIT.x1) / 2, D = PIT.depth + .05;
  for (const [pz0, pz1] of PIT.holes) {
    const zc = (pz0 + pz1) / 2;
    for (let i = 0; i < n; i++) {
      const top = -(i + 1) * rise, xr = PIT.x1 - i * run;
      box(run, top + D, pz1 - pz0, M.aisle, xr - run / 2, (top - D) / 2, zc, scene, false);
      box(run, .03, pz1 - pz0, M.white, xr - .05, top + .015, zc, scene, false);   // nariz del escalón
    }
    for (const zs of [pz0, pz1]) {
      const sg = zs === pz0 ? -1 : 1;
      box(pitLen, D + .05, .2, pitWall, pitC, -D / 2 + .025, zs + sg * .1, scene, false);
      box(pitLen + .2, .14, .28, M.navy, pitC, .07, zs + sg * .14, scene, false);     // cordón
      const rails = [beam(V(PIT.x1, 1.05, zs + sg * .14), V(PIT.x0, 1.05, zs + sg * .14), .03)];
      for (let x = PIT.x1; x >= PIT.x0 - .01; x -= pitLen / 3) rails.push(new THREE.BoxGeometry(.05, 1, .05).translate(x, .55, zs + sg * .14));
      const rm = new THREE.Mesh(mergeGeometries(rails), M.metal); rm.castShadow = true; scene.add(rm);
    }
    box(.4, .3, pz1 - pz0 + .4, M.navyConcrete, PIT.x0 - .1, -.15, zc, scene, false);   // dintel bajo el muro
  }

  const wallMat = std(0xe9edf2, { roughness: .8 });
  const floorTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8d96a1'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7b848f'; g.lineWidth = 2;
    for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  }, [10, 6]);
  const ceilMat = std(0xeef1f5, { emissive: 0x6b6f75 });
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: .7 });
  const slab = (tg, x0, x1, z0, z1) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), floorMat);
    f.rotation.x = -Math.PI / 2; f.position.set((x0 + x1) / 2, .05, (z0 + z1) / 2); f.receiveShadow = true; tg.add(f);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), ceilMat);
    c.rotation.x = Math.PI / 2; c.position.set((x0 + x1) / 2, 2.5, (z0 + z1) / 2); c.castShadow = true; tg.add(c);
  };
  const H = 2.5, t = .15;
  const wall = (tg, x0, x1, z0, z1, mat = wallMat) => { const w = Math.max(Math.abs(x1 - x0), t), d = Math.max(Math.abs(z1 - z0), t); return box(w, H, d, mat, (x0 + x1) / 2, H / 2, (z0 + z1) / 2, tg); };
  const sign = (tg, txt, x, y, z, ry, w = 3.2) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, .42), new THREE.MeshBasicMaterial({ map: signTex(txt, 1024, 136, '#0d2350', '#fff', 84) })); m.position.set(x, y, z); m.rotation.y = ry; tg.add(m); };
  // Cada pasillo sale de su boca y entra directo a su vestuario (local al norte, visitante al sur)
  for (const [i, s] of [-1, 1].entries()) {
    const tg = i ? tunnelS : tunnel, [pz0, pz1] = HOLES_IN[i], a = Math.min(2 * s, 11.2 * s), b = Math.max(2 * s, 11.2 * s);
    slab(tg, -50, -41, pz0, pz1);                                // pasillo bajo la platea
    slab(tg, -62.2, -50, a, b);                                  // vestuario
    wall(tg, -41, -50, pz0, pz0); wall(tg, -41, -50, pz1, pz1);  // paredes del pasillo
    wall(tg, -50, -62.2, 11.2 * s, 11.2 * s);                    // pared exterior del vestuario
    wall(tg, -50, -62.2, 2 * s, 2 * s);                          // pared del lado del centro
    wall(tg, -62.2, -62.2, a, b);                                // fondo
    // frente del vestuario, con el hueco por donde entra el pasillo
    if (pz0 - a > .01) wall(tg, -50, -50, a, pz0);
    if (b - pz1 > .01) wall(tg, -50, -50, pz1, b);
    for (const zw of [pz0 + .09, pz1 - .09]) box(9, .5, .02, M.blue, -45.5, 1.1, zw, tg, false);
    for (let k = 0; k < 8; k++) box(.55, 1.9, .9, M.blue, -61.6, .95, s * (3 + k * 1.0), tg, false);
    box(5.5, .45, .45, std(0xc69c6d), -59.6, .23, s * 10.4, tg, false);
    box(.45, .45, 6.5, std(0xc69c6d), -60.6, .23, s * 6.6, tg, false);
    sign(tg, i ? 'VESTUARIO VISITANTE' : 'VESTUARIO LOCAL', -49.9, 2.18, (pz0 + pz1) / 2, Math.PI / 2);
    sign(tg, 'SALIDA AL CAMPO', -42.2, 2.18, (pz0 + pz1) / 2, -Math.PI / 2, 2.6);
    sign(tg, 'INDEPENDIENTE RIVADAVIA · LA CATEDRAL', -62.05, 1.7, s * 6.6, Math.PI / 2, 3.6);
    for (const [x, z] of [[-45, (pz0 + pz1) / 2], [-57, s * 7]]) {
      const pl = new THREE.PointLight(0xfff1dc, 7, 13, 1.2); pl.position.set(x, 2.3, z); tg.add(pl);
      box(1.2, .05, .25, new THREE.MeshBasicMaterial({ color: 0xffffff }), x, 2.46, z, tg, false);
    }
  }
}
const ZONES = [
  [-38.6, FOSA_E.x0 - 1.3, -53.2, 54],   // campo + perímetro (hasta el frente de cada tribuna; del lado este, hasta los arbustos)
  [-61.6, -40, -5.6, -2.4],       // túnel del banco local
  [-61.6, -40, 22.4 - 1, 24.6],   // túnel del banco visitante
  [-61.6, -50.5, -10.6, -2.4],    // vestuario local
  [-61.6, -50.5, 17.4, 25.6],     // vestuario visitante
  [-73.2, -39.7, -53.4, -19.5],   // playón (entre el paredón, la platea y el muro perimetral)
  [-73.2, -44.6, -85, -53.4],     // playón: tramo detrás de la reja de la Popular Norte
  [-76, -73, -33.6, -26.4],       // portón de la calle
  [-73.4, -36.6, 54.2, 94.4],     // cancha de futsal (entre la Platea Oeste y la Popular Sur)
  [-36, 44, 74.1, 94.3],          // canchitas de fútbol 5 (detrás de la Popular Sur)
  [-43.9, WALL.xE - .6, -85.4, -71.2],   // césped y cancha (detrás de la Popular Norte)
];
const areaName = (x, z) => z < -71 && x > -44 ? [x > -23 && x < 27 ? 'Cancha de césped' : 'Césped', 'Detrás de la Vila'] : z > 54 && x < -36.4 ? ['Cancha de futsal', 'Entre la Platea Oeste y la Iúdica'] : z > 73.8 ? ['Canchas de fútbol 5', 'Sintético, detrás de la Iúdica'] : null;
const inZones = (x, z) => ZONES.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
// Bajo tierra: la escalera de la boca y todo lo que queda debajo de la platea (túnel y vestuarios)
const underground = (x, z) => x < PIT.x1 && PIT.holes.some(([a, b], i) => {
  const dz = PIT.dzs[i], c = i ? dz + 6.6 : -6.6;   // centro del vestuario de ese lado
  return Math.abs(z - c) < 5.8 && (z > a + .3 && z < b - .3 || x < PIT.x0);
});
const inPlayon = (x, z) => z < -19 && (z > -53.5 ? x < -39.4 : x < -44.6);
// Pasos entre zonas que no se conectan caminando en línea recta
const LINKS = {
  fosoN: { x0: -41.5, x1: -39.7, z: -19.5 },          // escalones del playón al pasillo del foso (punta norte de la Oeste)
  escN: { x0: -42.4, x1: -41.5, z: -21.5 },           // escalerita que sube del playón al descanso de la escalera norte
  vest: { x0: -55.1, x1: -53.3, zOut: -19.5, zIn: -10.4, x: -54.2 },   // puerta de los vestuarios en la pared de la tribuna
};
const floorAt = (x, z) => !underground(x, z) ? 0 : -PIT.depth * clamp((PIT.x1 - x) / (PIT.x1 - PIT.x0), 0, 1);

export { LINKS, areaName, floorAt, inPlayon, inZones, underground };
