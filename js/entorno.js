import * as THREE from 'three';
import { TILT, rnd, scene } from './nucleo.js';
import { M, canvasTex, std } from './materiales.js';

// ---------- Suelo y entorno ----------
const grassTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#6f8a4c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) { const k = rnd(); g.fillStyle = `rgba(${40 + k * 60},${70 + k * 60},${20 + k * 30},.35)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
}, [700, 700]);
// Boca del túnel: hueco en el piso junto a la línea de banda oeste. Escalera que baja hacia la Platea Oeste.
// Hay una boca por cada banco de suplentes: cada una baja por su propio túnel al vestuario de ese lado.
// El banco y túnel visitante queda 15 m más al sur (hacia la Popular Sur, a la altura del centro de la platea).
const PIT = { x0: -41, x1: -36.6, depth: 2.65, dzs: [0, 15], holes: [[-6, -2], [21, 25]] };   // [z0, z1] de cada boca (mundo)
// Fosa de la Platea Este: zanja profunda entre los arbustos del borde del césped y el paredón de la tribuna
// (de ahí los alcanzapelotas sacan la pelota con un palo con red)
// Los arbustos quedan a ~2 m de la línea de banda (x = 35), como en las fotos; la fosa corre a lo largo de la
// Platea Este (de su punta norte a la sur) y el césped termina en su borde.
const FOSA_E = { x0: 38.1, x1: 40.2, z0: -50.7, z1: 54.3, depth: 2.6 };
// Plano horizontal (w × l, centrado en cx, cz) con los huecos de las bocas del túnel recortados
function holedPlane(w, l, cx, cz) {
  const W = w / 2, Lh = l / 2, hx0 = PIT.x0 - cx, hx1 = PIT.x1 - cx;
  // en coordenadas de la forma, y = cz - z (el plano se gira después)
  const hs = PIT.holes.map(([a, b]) => [cz - b, cz - a]).sort((p, q) => q[0] - p[0]);   // [y0, y1] de arriba a abajo
  const sh = new THREE.Shape();
  if (hx0 <= -W) {
    // los huecos tocan el borde izquierdo: contorno con muescas
    sh.moveTo(-W, -Lh); sh.lineTo(W, -Lh); sh.lineTo(W, Lh); sh.lineTo(-W, Lh);
    for (const [y0, y1] of hs) { sh.lineTo(-W, y1); sh.lineTo(hx1, y1); sh.lineTo(hx1, y0); sh.lineTo(-W, y0); }
    sh.closePath();
  } else {
    sh.moveTo(-W, -Lh); sh.lineTo(W, -Lh); sh.lineTo(W, Lh); sh.lineTo(-W, Lh); sh.closePath();
    for (const [y0, y1] of hs) {
      const h = new THREE.Path(); h.moveTo(hx0, y0); h.lineTo(hx0, y1); h.lineTo(hx1, y1); h.lineTo(hx1, y0); h.closePath();
      sh.holes.push(h);
    }
  }
  // la fosa de la Este, si el plano la cubre entera
  const F = FOSA_E;
  if (F.x0 - cx > -W && F.x1 - cx < W && cz - F.z1 > -Lh && cz - F.z0 < Lh) {
    const h = new THREE.Path(), a = F.x0 - cx, b = F.x1 - cx, y0 = cz - F.z1, y1 = cz - F.z0;
    h.moveTo(a, y0); h.lineTo(a, y1); h.lineTo(b, y1); h.lineTo(b, y0); h.closePath(); sh.holes.push(h);
  }
  const g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + W) / w, (p.getY(i) + Lh) / l);
  return g;
}
const ground = new THREE.Mesh(holedPlane(9000, 9000, 0, 0), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

function flat(w, l, mat, x, z, y = 0.02, rotY = 0, holed = false) {
  const m = new THREE.Mesh(holed ? holedPlane(w, l, x, z) : new THREE.PlaneGeometry(w, l), mat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = rotY; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
}
// Playón interno del estadio
// pisos donde se puede tocar para ir caminando (se suman el playón y la cancha)
// Muro perimetral: al oeste sobre la avenida y al este pegado detrás de las torres de la Platea Este
const WALL = { xW: -74, xE: 64.6 };
const FX0 = WALL.xW + 3, FX1 = WALL.xE - .2, FW = FX1 - FX0, FXC = (FX0 + FX1) / 2;
const grounds = [flat(FW, 168, std(0xb7ab95), FXC, 0, 0.015, 0, true), flat(FW, 11, std(0xb7ab95), FXC, 89.5, 0.015)];
// Avenida Boulogne Sur Mer (al oeste)
const roadTex = canvasTex(64, 256, (g, w, h) => {
  g.fillStyle = '#3d3f43'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * .05})`; g.fillRect(rnd() * w, rnd() * h, 1, 1); }
  g.fillStyle = '#e8e2c8'; g.fillRect(w / 2 - 1.5, 0, 3, h * .5);
  g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(4, 0, 1.5, h); g.fillRect(w - 5.5, 0, 1.5, h);
}, [1, 40]);
flat(20, 2400, new THREE.MeshStandardMaterial({ map: roadTex, roughness: .95 }), -102, 0, 0.03, -TILT * 0);
// Caminitos de polvo de ladrillo a los dos lados de la avenida, justo afuera de las hileras de árboles
const dustTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#b8603f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '140,60,35' : '215,140,105'},${.1 + rnd() * .2})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
}, [1, 120]);
const dustMat = new THREE.MeshStandardMaterial({ map: dustTex, roughness: 1 });
flat(12, 2400, dustMat, -80, 0, 0.035);     // pegado al muro del club: se entra caminando por el polvo de ladrillo
flat(5, 2400, dustMat, -119.5, 0, 0.035);
// Boulogne Sur Mer también pasa detrás de la Platea Este (espejo del lado oeste)
flat(20, 2400, new THREE.MeshStandardMaterial({ map: roadTex, roughness: .95 }), 93, 0, 0.03);
// Tramo de hormigón detrás de la Popular Norte: une las dos Boulogne Sur Mer; es una ciclovía verde de lado a lado
// (x de -92 a 83: entre el asfalto de las dos avenidas, sin superponerse)
flat(175, 12, std(0x2f9e55, { roughness: .9 }), -4.5, -92.2, 0.036);       // todo el hormigón está pintado de verde (ciclovía), pegado al paredón
flat(175, .25, std(0xf2f2ee, { roughness: .9 }), -4.5, -98, 0.04);
flat(175, .25, std(0xf2f2ee, { roughness: .9 }), -4.5, -86.6, 0.04);
const dashTex = canvasTex(64, 8, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w / 2, h); }, [175 / 6, 1]);
const dashMat = new THREE.MeshStandardMaterial({ map: dashTex, roughness: .9, transparent: true, depthWrite: false });
flat(175, .3, dashMat, -4.5, -92.2, 0.042);                                  // línea intermitente del medio
// Callecita detrás de la Popular Sur: sale de la avenida de las Tipas (oeste), sigue recta y se va curvando
// hacia la derecha (sur) y vuelve a enderezarse, como una S, hasta la Boulogne Sur Mer del este
const sCurve = new THREE.CatmullRomCurve3([[-100, 110], [-55, 110], [-22, 112], [8, 121], [34, 134], [58, 142], [75, 142], [96, 142]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
{
  const n = 160, SW = 8, pos = [], uv = [], idx = [], len = sCurve.getLength();
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = sCurve.getPoint(t), tg = sCurve.getTangent(t), nx = -tg.z, nz = tg.x;
    pos.push(p.x + nx * SW / 2, .06, p.z + nz * SW / 2, p.x - nx * SW / 2, .06, p.z - nz * SW / 2);   // más alto que las avenidas (0.03) para que no pelee con ellas
    uv.push(0, t * len / 8, 1, t * len / 8);       // una repetición de la textura cada 8 m (raya blanca intermitente del medio)
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const lane = canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = '#3d3f43'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * .05})`; c.fillRect(rnd() * w, rnd() * h, 1, 1); }
    c.fillStyle = '#e8e2c8'; c.fillRect(w / 2 - 2.5, 0, 5, h * .5);            // raya del medio: 4 m pintados, 4 m libres
  }, [1, 1]);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: lane, roughness: .95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.receiveShadow = true; scene.add(m);
}
const sPts = sCurve.getSpacedPoints(60);
// Calle Comandante Giachino, al norte de la ciclovía: bulevar con cantero central arbolado y una calle a cada lado
const GIA = { z: -230, x0: -92, x1: 83, road: 9, med: 8 };   // entre los bordes de asfalto de las dos Boulogne Sur Mer: ahí terminan la calle y el bulevar
{
  const L = GIA.x1 - GIA.x0, xc = (GIA.x0 + GIA.x1) / 2, off = GIA.med / 2 + GIA.road / 2;
  const gl = canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = '#3d3f43'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * .05})`; c.fillRect(rnd() * w, rnd() * h, 1, 1); }
    c.fillStyle = '#e8e2c8'; c.fillRect(w / 2 - 2, 0, 4, h * .5);
    c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(3, 0, 2, h); c.fillRect(w - 5, 0, 2, h);
  }, [1, L / 8]);
  const mat = new THREE.MeshStandardMaterial({ map: gl, roughness: .95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const s of [-1, 1]) flat(GIA.road, L, mat, xc, GIA.z + s * off, .05, Math.PI / 2);
  const curb = std(0xcfccc4, { roughness: .9 });
  flat(L, GIA.med + 1, curb, xc, GIA.z, .052);                                              // cordón del cantero
  flat(L, GIA.med - .2, std(0x5f9f4a, { roughness: 1 }), xc, GIA.z, .056);                  // césped del cantero
}
const giaTrees = [];
for (let x = GIA.x0 + 6; x <= GIA.x1 - 6; x += 12) for (const dz of [-16, 0, 16]) giaTrees.push([x, GIA.z + dz]);   // cantero y las dos veredas
// Av. Aristides Villanueva: sale hacia el este desde la Boulogne Sur Mer del lado de la Platea Este, perpendicular a ella.
// Queda a la altura del medio de la tribuna; los edificios de la universidad se corrieron al norte para dejarle lugar.
{
  const A = { z: 0, x0: 103, x1: 800, w: 16 }, L = A.x1 - A.x0;
  const al = canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = '#3d3f43'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * .05})`; c.fillRect(rnd() * w, rnd() * h, 1, 1); }
    c.fillStyle = '#e8e2c8'; c.fillRect(w / 2 - 2, 0, 4, h * .5);
    c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(3, 0, 2, h); c.fillRect(w - 5, 0, 2, h);
  }, [1, L / 8]);
  flat(A.w, L, new THREE.MeshStandardMaterial({ map: al, roughness: .95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), (A.x0 + A.x1) / 2, A.z, .05, Math.PI / 2);
  for (let x = A.x0 + 15; x <= A.x1 - 6; x += 12) for (const dz of [-11.5, 11.5]) giaTrees.push([x, A.z + dz]);
}
// Ciudad al este de la Boulogne Sur Mer (Aristides y alrededores): todo urbanizado, sin verde salvo el arbolado de las calles.
{
  const X0 = 103, X1 = 800, ZA = -500, ZB = 500;
  flat(X1 - X0, ZB - ZA, std(0xa9a59c, { roughness: .95 }), (X0 + X1) / 2, 0, 0.012);            // veredas / manzanas
  const cm = canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = '#3d3f43'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * .05})`; c.fillRect(rnd() * w, rnd() * h, 1, 1); }
    c.fillStyle = '#e8e2c8'; c.fillRect(w / 2 - 2, 0, 4, h * .5);
  }, [1, 700 / 8]);
  const cmat = new THREE.MeshStandardMaterial({ map: cm, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ew = [-450, -300, -150, 0, 150, 300, 450], ns = [290, 480, 670];
  ew.filter(z => z !== 0).forEach(z => flat(14, X1 - X0, cmat, (X0 + X1) / 2, z, .04, Math.PI / 2));
  ns.forEach(x => flat(14, ZB - ZA, cmat, x, 0, .04));
  // manzanas: lotes de ~20 m con edificios bajos y algunos altos
  const xs = [X0, ...ns, X1], zs = [ZA, ...ew, ZB];
  const lots = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const bx0 = xs[i] + (i ? 11 : 9), bx1 = xs[i + 1] - (i < xs.length - 2 ? 11 : 0), bz0 = zs[j] + (j ? 11 : 0) + (zs[j] === 0 ? 3 : 0), bz1 = zs[j + 1] - (j < zs.length - 2 ? 11 : 0) - (zs[j + 1] === 0 ? 3 : 0);
    const nx = Math.max(1, Math.floor((bx1 - bx0) / 20)), nz = Math.max(1, Math.floor((bz1 - bz0) / 20)), sx = (bx1 - bx0) / nx, sz = (bz1 - bz0) / nz;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      if (rnd() < .1) continue;
      const h = rnd() < .15 ? 16 + rnd() * 16 : 6 + rnd() * 7;
      lots.push([bx0 + (a + .5) * sx, bz0 + (b + .5) * sz, sx - 2.5, h, sz - 2.5]);
    }
  }
  const cityFacade = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5b6b7e';
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) g.fillRect(10 + x * 30, 14 + y * 38, 17, 22);
  }, [1, 1]);
  const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), new THREE.MeshStandardMaterial({ map: cityFacade, roughness: .9 }), lots.length);
  const tmpB = new THREE.Object3D(), tint = new THREE.Color();
  const pal = [0xe8dcc4, 0xd8c9ab, 0xcfd3d6, 0xe2b99a, 0xc9a98b, 0xdcdcd2, 0xb9c4cf];
  lots.forEach(([x, z, w, h, d], i) => {
    tmpB.position.set(x, 0, z); tmpB.scale.set(w, h, d); tmpB.updateMatrix(); bm.setMatrixAt(i, tmpB.matrix);
    bm.setColorAt(i, tint.setHex(pal[Math.floor(rnd() * pal.length)]));
  });
  bm.receiveShadow = false; bm.castShadow = false; scene.add(bm);
}
// Canchas de tenis
const clay = canvasTex(128, 256, (g, w, h) => {
  g.fillStyle = '#b8603a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f4efe6'; g.lineWidth = 2.5; g.strokeRect(14, 12, w - 28, h - 24); g.strokeRect(26, 12, w - 52, h - 24);
  g.beginPath(); g.moveTo(26, h / 2); g.lineTo(w - 26, h / 2); g.moveTo(w / 2, 62); g.lineTo(w / 2, h - 62); g.moveTo(26, 62); g.lineTo(w - 26, 62); g.moveTo(26, h - 62); g.lineTo(w - 26, h - 62); g.stroke();
});
for (let i = 0; i < 6; i++) flat(17, 34, new THREE.MeshStandardMaterial({ map: clay, roughness: 1 }), -30 + i * 18.5, 215, 0.04);

// Edificios de la universidad (al este)
function box(w, h, d, mat, x, y, z, parent = scene, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
}
const facade = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#d9cfbd'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#4b5d72';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) g.fillRect(8 + x * 25, 10 + y * 30, 15, 16);
}, [1, 1]);
const facadeMat = new THREE.MeshStandardMaterial({ map: facade, roughness: .9 });
// (los edificios sueltos de la universidad se reemplazaron por la trama urbana de más abajo)

// Muro perimetral pintado de azul, con zócalo y coronamiento más oscuros
M.wallBlue = std(0x26386f, { roughness: .85 });
M.wallBlueDark = std(0x18244c, { roughness: .8 });
{
  // El lado sur va más lejos: detrás de la Popular Sur entran las dos canchitas de fútbol 5.
  // El lado este va pegado detrás de las torres de luz de la Platea Este.
  const xW = WALL.xW, xE = WALL.xE, W = xE - xW, xc = (xW + xE) / 2, zN = -86, zS = 95, L = zS - zN, zc = (zN + zS) / 2, H = 3.2;
  const segs = [[xc, zN, W, 0], [xc, zS, W, 0], [xW, zc, L, 1], [xE, zc, L, 1]];
  segs.forEach(([x, z, len, vert]) => {
    // Portones (en los laterales a z ±30, en los fondos a x ±18, como siempre)
    const gates = vert ? [-30 - zc, 30 - zc] : [-18 - xc, 18 - xc];
    const pieces = [];
    let a = -len / 2;
    gates.forEach(gc => { pieces.push([a, gc - 4]); a = gc + 4; });
    pieces.push([a, len / 2]);
    pieces.forEach(([p0, p1]) => {
      const l = p1 - p0, c = (p0 + p1) / 2;
      const w1 = box(vert ? .4 : l, H, vert ? l : .4, M.wallBlue, vert ? x : x + c, H / 2, vert ? z + c : z);
      box(vert ? .46 : l, .6, vert ? l : .46, M.wallBlueDark, w1.position.x, .3, w1.position.z, scene, false);   // zócalo
      box(vert ? .5 : l, .16, vert ? l : .5, M.wallBlueDark, w1.position.x, H + .08, w1.position.z, scene, false); // coronamiento
    });
  });
}

export { FOSA_E, PIT, WALL, box, flat, giaTrees, grounds, sPts };
