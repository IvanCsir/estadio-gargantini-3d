import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rnd, scene } from './nucleo.js';
import { M, canvasTex, std } from './materiales.js';
import { FOSA_E, box, flat, grounds } from './entorno.js';

// ---------- Cancha ----------
// Césped de unos 78 × 106 m (OpenStreetMap), con el campo de juego marcado adentro
// Del lado este el césped llega hasta la fosa de la Platea Este
const PX0 = -39, PX1 = FOSA_E.x0, SW = PX1 - PX0, SL = 106;
const pitchTex = canvasTex(1024, Math.round(1024 * SL / SW), (g, w, h) => {
  const s = w / SW;
  for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? '#3d8a3a' : '#4a9a44'; g.fillRect(0, i * h / 18, w, h / 18 + 1); }
  for (let i = 0; i < 26000; i++) { const k = rnd(); g.fillStyle = `rgba(${k < .5 ? 20 : 120},${k < .5 ? 60 : 160},20,${rnd() * .07})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  const X = m => (m - PX0) * s, Z = m => (m + SL / 2) * s;
  g.strokeStyle = 'rgba(255,255,255,.93)'; g.fillStyle = 'rgba(255,255,255,.93)'; g.lineWidth = .12 * s;
  g.strokeRect(X(-35), Z(-50), 70 * s, 100 * s);
  g.beginPath(); g.moveTo(X(-35), Z(0)); g.lineTo(X(35), Z(0)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 9.15 * s, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), .2 * s, 0, Math.PI * 2); g.fill();
  for (const sg of [-1, 1]) {
    const gz = sg * 50;
    g.strokeRect(X(-20.16), Math.min(Z(gz), Z(gz - sg * 16.5)), 40.32 * s, 16.5 * s);
    g.strokeRect(X(-9.16), Math.min(Z(gz), Z(gz - sg * 5.5)), 18.32 * s, 5.5 * s);
    g.beginPath(); g.arc(X(0), Z(gz - sg * 11), .2 * s, 0, Math.PI * 2); g.fill();
    const a = Math.acos(5.5 / 9.15), base = sg < 0 ? Math.PI / 2 : -Math.PI / 2;
    g.beginPath(); g.arc(X(0), Z(gz - sg * 11), 9.15 * s, base - a, base + a); g.stroke();
  }
  g.save(); g.beginPath(); g.rect(X(-35), Z(-50), 70 * s, 100 * s); g.clip();
  for (const cx of [-35, 35]) for (const cz of [-50, 50]) { g.beginPath(); g.arc(X(cx), Z(cz), 1 * s, 0, Math.PI * 2); g.stroke(); }
  g.restore();
});
const pitch = flat(SW, SL, new THREE.MeshStandardMaterial({ map: pitchTex, roughness: .95 }), (PX0 + PX1) / 2, 0, 0.03, 0, true);
pitch.userData.field = true;

// Arcos
const netTex = canvasTex(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3;
  for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
}, [12, 4]);
const netMat = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: .4, side: THREE.DoubleSide, roughness: .8 });
function goal(sg) {
  const gz = sg * 50, g = new THREE.Group(); scene.add(g);
  const post = new THREE.CylinderGeometry(.06, .06, 2.44, 10);
  for (const x of [-3.66, 3.66]) { const m = new THREE.Mesh(post, M.white); m.position.set(x, 1.22, gz); m.castShadow = true; g.add(m); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 7.44, 10), M.white); bar.rotation.z = Math.PI / 2; bar.position.set(0, 2.44, gz); bar.castShadow = true; g.add(bar);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 2.44), netMat); back.position.set(0, 1.22, gz + sg * 2); g.add(back);
  const topN = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 2), netMat); topN.rotation.x = Math.PI / 2; topN.position.set(0, 2.44, gz + sg * 1); g.add(topN);
  for (const x of [-3.66, 3.66]) { const sN = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.44), netMat); sN.rotation.y = Math.PI / 2; sN.position.set(x, 1.22, gz + sg); g.add(sN); }
}
goal(-1); goal(1);
// Banderines
for (const x of [-35, 35]) for (const z of [-50, 50]) {
  box(.04, 1.5, .04, M.white, x, .75, z, scene, false);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(.45, .3), std(0xf2c230, { side: THREE.DoubleSide })); f.position.set(x + .23, 1.33, z); scene.add(f);
}

// Carteles LED bajos
const adTex = canvasTex(1024, 64, (g, w, h) => {
  g.fillStyle = '#0d2350'; g.fillRect(0, 0, w, h);
  g.font = 'bold 40px "Barlow Condensed", Arial'; g.textBaseline = 'middle';
  const parts = ['INDEPENDIENTE RIVADAVIA', 'LA CATEDRAL', 'MENDOZA'];
  let x = 18; let i = 0;
  while (x < w) { g.fillStyle = i % 2 ? '#8fb3f2' : '#ffffff'; const t = parts[i % 3] + '   •   '; g.fillText(t, x, h / 2 + 2); x += g.measureText(t).width; i++; }
}, [1, 1]);
adTex.wrapS = THREE.RepeatWrapping;
const adMat = new THREE.MeshStandardMaterial({ map: adTex, emissive: 0xffffff, emissiveMap: adTex, emissiveIntensity: .25, roughness: .5 });
function adBoard(len, x, z, rotY) {
  const t = adMat.clone(); t.map = adTex.clone(); t.map.repeat.set(len / 30, 1); t.map.needsUpdate = true; t.emissiveMap = t.map;
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, .9, .12), t); m.position.set(x, .45, z); m.rotation.y = rotY; m.castShadow = true; scene.add(m); adMats.push(t);
}
const adMats = [];
// (del lado de la Platea Este no hay carteles: el césped llega hasta los arbustos)
adBoard(56, 0, -53.3, 0); adBoard(56, 0, 53.3, Math.PI);

// ---------- Lado este: césped hasta los arbustos, fosa profunda y paredón de la tribuna ----------
{
  const F = FOSA_E, len = F.z1 - F.z0, zc = (F.z0 + F.z1) / 2;
  // El césped llega hasta la fosa (el plano de la cancha termina en F.x0); en la esquina norte, entre la
  // punta de la tribuna y la cabecera, sigue un poco más (primera franja del corte)
  const cg = flat(F.x1 + .5 - F.x0, F.z0 + 53, std(0x4a9a44, { roughness: .95 }), (F.x0 + F.x1 + .5) / 2, (F.z0 - 53) / 2, .03);
  cg.userData.field = true; grounds.push(cg);
  // Fosa: paredes de cemento, piso al fondo y el cordón blanco al pie del paredón
  const D = F.depth, cem = std(0x8d8a83, { roughness: .95 }), dark = std(0x6f6c66, { roughness: 1 });
  box(.25, D, len, cem, F.x0 - .125, -D / 2, zc, scene, false);
  box(.25, D, len, dark, F.x1 + .125, -D / 2, zc, scene, false);
  box(F.x1 - F.x0 + .5, .2, len, dark, (F.x0 + F.x1) / 2, -D - .1, zc, scene, false);
  for (const z of [F.z0 - .125, F.z1 + .125]) box(F.x1 - F.x0 + .5, D, .25, cem, (F.x0 + F.x1) / 2, -D / 2, z, scene, false);
  box(.06, .14, len, M.white, F.x1 - .02, .07, zc, scene, false);
  box(.3, .05, len, cem, F.x0 + .1, .015, zc, scene, false);          // borde de cemento del lado del césped
  // Arbustos a lo largo del borde del césped: matas sueltas y algunas corridas, con huecos.
  // Cada mata es una nube de manojos de hojas (planos cruzados con hojitas recortadas): aireada, con
  // ramitas y luz entre las hojas; adentro, manojos más oscuros para que el medio no quede vacío.
  const leafTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(92,70,45,.9)'; g.lineWidth = 2;                       // ramitas
    for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(w / 2, h); const a = -Math.PI / 2 + (rnd() - .5) * 1.8; g.lineTo(w / 2 + Math.cos(a) * h * .7, h + Math.sin(a) * h * .7); g.stroke(); }
    for (let i = 0; i < 340; i++) {
      // más hojas hacia el centro del manojo, ralas en el borde
      const r = Math.sqrt(rnd()) * w * .46, a = rnd() * Math.PI * 2, x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r * .9;
      const l = 5 + rnd() * 4, k = rnd();
      g.fillStyle = `rgb(${80 + k * 80 | 0},${130 + k * 70 | 0},${35 + k * 35 | 0})`;
      g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI); g.beginPath(); g.ellipse(0, 0, l, l * .45, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
  });
  // Tres planos cruzados, cada uno con sus dos caras armadas aparte y la normal hacia arriba: así las hojas
  // toman la luz del cielo de los dos lados, como el follaje real, y no quedan negras de espaldas al sol
  const card = mergeGeometries([new THREE.PlaneGeometry(1, 1), new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2), new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2)]
    .flatMap(p => { const b = p.clone(), ix = b.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; return [p, b]; }).map(p => { const n = p.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return p; }));
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: .5, roughness: .85 });
  const tufts = [];
  // Setos podados en forma de caja, alargados a lo largo de la tribuna, con huecos entre uno y otro
  for (let z = F.z0 + 1.5; z < F.z1 - 2; ) {
    const hx = .38 + rnd() * .08, hy = .4 + rnd() * .12, hz = Math.min(.8 + rnd() * 1.1, (F.z1 - 1 - z) / 2);
    const cx = F.x0 - .65 + (rnd() - .5) * .08, cz = z + hz, hue = .23 + rnd() * .05;
    // relleno de adentro: más manojos sueltos y más oscuros (en vez de un bloque macizo que se ve entre las hojas)
    for (let i = 0, n = Math.round(2 * hz * 2 * hx * 2 * hy * 30); i < n; i++)
      tufts.push([cx + (rnd() * 2 - 1) * hx * .8, Math.max(.2, hy + (rnd() * 2 - 1) * hy * .8), cz + (rnd() * 2 - 1) * hz * .9, .4 + rnd() * .25, hue, true]);
    // los manojos se reparten sobre las caras de la caja (arriba y los costados) según su superficie,
    // apenas metidos o salidos, así el borde queda recto pero desflecado
    const faces = [
      [2 * hz * 2 * hx, (a, b) => [cx + a * hx, 2 * hy, cz + b * hz]],                       // arriba
      [2 * hz * 2 * hy, (a, b) => [cx - hx, hy + a * hy, cz + b * hz]],                     // frente (césped)
      [2 * hz * 2 * hy, (a, b) => [cx + hx, hy + a * hy, cz + b * hz]],                     // atrás (fosa)
      [2 * hx * 2 * hy, (a, b) => [cx + a * hx, hy + b * hy, cz - hz]],                     // puntas
      [2 * hx * 2 * hy, (a, b) => [cx + a * hx, hy + b * hy, cz + hz]],
    ];
    for (const [area, at] of faces) for (let i = 0, n = Math.round(area * 16); i < n; i++) {
      const [x, y, zz] = at(rnd() * 2 - 1, rnd() * 2 - 1), j = () => (rnd() - .5) * .14;
      tufts.push([x + j(), Math.max(.18, Math.min(2 * hy, y) + j()), zz + j(), .3 + rnd() * .2, hue]);
    }
    z += 2 * hz + .6 + rnd() * 2.2;
  }
  const tmp = new THREE.Object3D(), col = new THREE.Color();
  const tm = new THREE.InstancedMesh(card, leafMat, tufts.length);
  tufts.forEach(([x, y, z, s, hue, inner], i) => {
    tmp.position.set(x, y, z); tmp.rotation.set(rnd() * .6 - .3, rnd() * 6.3, rnd() * .6 - .3); tmp.scale.setScalar(s); tmp.updateMatrix(); tm.setMatrixAt(i, tmp.matrix);
    // más claras y amarillentas arriba (donde da el sol), más oscuras abajo y adentro
    col.setHSL(hue + rnd() * .02, .3 + rnd() * .2, (inner ? .42 : .68) + y * .18 + rnd() * .1, THREE.SRGBColorSpace); tm.setColorAt(i, col);
  });
  tm.castShadow = tm.receiveShadow = true; scene.add(tm);
  // la sombra también sale recortada por las hojas, no cuadrada
  tm.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: .5, side: THREE.DoubleSide });
}

// Bancos de suplentes (lado oeste, a los costados del túnel)
// Son pozos con borde de cemento azul, pegados al paredón: asientos tipo butaca gris rosado en fila,
// techo azul oscuro que sale del paredón y un lateral vidriado. (Quedan «hundidos» por el borde alto.)
{
  const rim = std(0x1b3a86, { roughness: .8 }), seatM = std(0x9b8f93, { roughness: .75 }), floorM = std(0x8c8f93, { roughness: .9 });
  const roofM = std(0x14224d, { roughness: .6 }), DL = 6, DW = 2.4;
  const glassM = new THREE.MeshStandardMaterial({ color: 0xd6eef2, transparent: true, opacity: .22, roughness: .05, side: THREE.DoubleSide, depthWrite: false });
  for (const z of [-10, 29]) {   // cada uno al lado de la boca de su túnel; el visitante, más hacia la Popular Sur
    const g = new THREE.Group(); g.position.set(-39, 0, z); scene.add(g);   // x local 0 = cara del paredón
    box(DW - .1, .05, DL, floorM, DW / 2, .06, 0, g, false);                // piso de cemento
    box(.35, .5, DL + .35, rim, DW + .05, .25, 0, g);                          // borde del lado de la cancha
    for (const s of [-1, 1]) box(DW, .5, .35, rim, DW / 2, .25, s * (DL / 2 + .1), g);   // bordes laterales
    for (let i = 0; i < 7; i++) {
      const sz = -2.4 + i * .8;
      box(.5, .12, .5, seatM, 1.0, .38, sz, g, false);                         // asiento
      box(.1, .55, .5, seatM, .72, .68, sz, g, false);                         // respaldo
      box(.1, .3, .46, std(0x4a4d55), .98, .22, sz, g, false);                 // pie
    }
    // techo: sale del paredón y se curva en el frente; fascia azul oscuro
    box(DW + .5, .1, DL + .5, roofM, (DW + .5) / 2, 2.35, 0, g);
    box(.1, .5, DL + .5, roofM, DW + .6, 2.1, 0, g, false);
    for (const s of [-1, 1]) {
      box(DW + .5, .4, .1, roofM, (DW + .5) / 2, 2.15, s * (DL / 2 + .25), g, false);
      box(DW - .2, 1.7, .04, glassM, DW / 2, 1.3, s * (DL / 2 + .05), g, false);   // lateral vidriado
    }
  }
}

export { adMats, pitch };
