import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene } from './nucleo.js';
import { ESCUDO_IMG } from './escudo.js';
import { M, std } from './materiales.js';
import { box } from './entorno.js';
import { V, beam, buildStand, crestCanvas, crestRingsCanvas, crestThinCanvas, scoreboardCanvas, signTex } from './tribunas.js';

const NORTE = buildStand({
  id: 'norte', name: 'Popular Norte «Alfredo Luis Vila»', sub: 'Cabecera norte · visitantes', short: 'VILA', banner: null,
  // OSM: x -43,7 … 45 (89 m) y 11,5 m de profundidad, a ~8 m detrás del arco
  // El foso es ancho (5 m) y llega hasta el borde del césped (z -53): el piso queda casi a nivel de la cancha
  kind: 'popular', origin: V(.7, 0, -53.6), dir: V(0, 0, -1), L: 88.8, rows: 15, tread: .74, riser: .38, base: .1, wall: 0, v0: 5,
  labelU: -22,   // el cartel con el nombre va corrido al este (a la derecha desde la cancha) para no tapar la pantalla

  // Solo escalones azules: sin alambrado delante ni barandas en el medio; baranda únicamente en los bordes
  // y, del lado del playón, la reja azul que separa el sector de los dirigentes visitantes
  // Escalones lisos, todos del mismo azul marino que la Platea Este y la Popular Sur, sin pintura ni escaleras aparte
  bare: true, paint: [0x1f2a55, 0x1f2a55], bodyMat: std(0x1f2a55, { roughness: .88 }), def: [7, .5],
  // Tres escaleras a lo largo de la tribuna que suben desde el foso, como en la Platea Oeste:
  // la primera fila queda elevada y se sube por escaleritas laterales hasta un descanso
  lift: .6, aisles: [-29, 0, 29], noRail: [-29, 0, 29], railRows: 12,
  aisleMat: std(0x1f2a55, { roughness: .88 }),   // las escaleras y escaleritas también van azules, como los escalones
  // Por detrás, como la Iúdica: la estructura de hormigón gris a la vista, con columnas y vigas
  openBack: { mat: std(0x9c9b96, { roughness: .92 }), every: 6.8, cols: [.45, .75, 1] },
  extra(st, g) {
    {
      const blue = [], vs = st.v0, ve = st.vEnd - .1;
      box(st.L, .03, st.v0 - .35, M.concrete, 0, st.base + .015, (.35 + st.v0) / 2, g, false);   // piso gris del foso
      const hy = v => st.stepH(Math.min(st.rows - 1, Math.max(0, Math.floor((v - st.v0) / st.tread))));
      // Paredón del foso, igual al de la Platea Oeste: muro azul oscuro más alto que una persona con
      // ventanales de blindex (tres paños con marco cromado) que bajan hasta el piso
      {
        const T = .35, wt = st.base + 1.85, sill = st.base, head = wt - .15, L = st.L;
        const solid = [], glass = [], frame = [];
        const W = 6, wins = [-36, -18, 0, 18, 36].map(c => [c - W / 2, c + W / 2]);
        const add = (a, b) => { if (b - a > 1e-3) solid.push(new THREE.BoxGeometry(b - a, wt, T).translate((a + b) / 2, wt / 2, T / 2)); };
        let cur = -L / 2;
        for (const [a, b] of wins) {
          add(cur, a);
          solid.push(new THREE.BoxGeometry(b - a, sill, T).translate((a + b) / 2, sill / 2, T / 2), new THREE.BoxGeometry(b - a, wt - head, T).translate((a + b) / 2, (wt + head) / 2, T / 2));
          glass.push(new THREE.BoxGeometry(b - a, head - sill, .02).translate((a + b) / 2, (sill + head) / 2, T / 2));
          for (let i = 0; i <= 3; i++) frame.push(new THREE.BoxGeometry(.06, head - sill, .07).translate(a + .03 + i * (b - a - .06) / 3, (sill + head) / 2, T / 2));
          for (const y of [sill + .02, head - .02]) frame.push(new THREE.BoxGeometry(b - a, .04, .06).translate((a + b) / 2, y, T / 2));
          cur = b;
        }
        add(cur, L / 2);
        const wm = new THREE.Mesh(mergeGeometries(solid), M.navyConcrete); wm.castShadow = wm.receiveShadow = true; g.add(wm);
        const gm = new THREE.Mesh(mergeGeometries(glass), M.blindex); gm.renderOrder = 2; g.add(gm);
        g.add(new THREE.Mesh(mergeGeometries(frame), M.chrome));
      }
      // Sector de dirigentes visitantes (última parte hacia el playón): reja azul por el costado que da a la
      // tribuna, siguiendo los escalones (al frente solo queda la baranda del borde de la primera fila)
      const u0 = st.L / 2 - 9, u1 = st.L / 2 - .06, RH = 1.9;
      for (let v = vs + .05; v <= ve; v += .22) {
        const h = hy(v); blue.push(new THREE.BoxGeometry(.035, RH, .035).translate(u0, h + RH / 2, v));
      }
      const top = [V(u0, st.stepH(0) + RH, vs), V(u0, st.stepH(st.rows - 1) + RH, ve)], mid = [V(u0, st.stepH(0) + RH * .5, vs), V(u0, st.stepH(st.rows - 1) + RH * .5, ve)];
      blue.push(beam(top[0], top[1], .04), beam(mid[0], mid[1], .025));
      // pintada del mismo azul marino que la tribuna
      const bm = new THREE.Mesh(mergeGeometries(blue), std(0x1f2a55, { metalness: .35, roughness: .5 })); bm.castShadow = true; g.add(bm);
    }
    // Paredón de fondo todo azul marino, del mismo color que los escalones, con una junta horizontal a media
    // altura y, en el medio y debajo de la pantalla, tres escudos históricos pintados en blanco mirando a la
    // cancha (desde la cancha, de izquierda a derecha: el monograma fino, el de doble aro y el de aro grueso).
    // Ojo: el grupo está girado 180°, así que la izquierda vista desde la cancha es +u.
    const bh = 2.2, y = st.top + 1.2 + bh / 2, v = st.vEnd + .55, wallTop = y + bh / 2;
    box(st.L, bh, .3, st.bodyMat, 0, y, v + .15, g);
    box(st.L, .025, .02, std(0x141c3c, { roughness: .9 }), 0, y - .05, v - .005, g, false);
    for (const [u, cv, d] of [[5.6, crestThinCanvas(), 2.05], [0, crestRingsCanvas(), 2.05], [-5.6, crestCanvas(), 2.15]]) {
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const e = new THREE.Mesh(new THREE.PlaneGeometry(d, d), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x6a6a6a, transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 }));
      e.rotation.y = Math.PI; e.position.set(u, y, v - .012); g.add(e);
    }
    // Pantalla LED sobre el paredón, como está hoy: la estructura quedó forrada en una caja azul marino con un
    // marco finito alrededor del módulo, sobre una viga con dos columnas y dos tornapuntas en diagonal.
    // Muestra el resultado del clásico: Independiente Rivadavia 5 - 1 Gimnasia y Esgrima de Mendoza.
    {
      const yB = wallTop + .65, yS = yB + .14, CW = 12, CH = 7.2, D = 1, SW = 11.52, SH = 6.72;
      const vF = v + .25, vc = vF + D / 2, cy = yS + CH / 2;
      const navy = std(0x1c2650, { metalness: .35, roughness: .55 }), frameMat = std(0x1b2232, { metalness: .5, roughness: .45 });
      box(CW, CH, D, navy, 0, cy, vc, g);
      box(CW + .3, .28, D + .3, frameMat, 0, yB, vc, g);
      const st2 = [];
      for (const sg of [-1, 1]) {
        st2.push(new THREE.CylinderGeometry(.22, .22, yB - .14, 20).translate(sg * 3.1, (yB - .14) / 2, vc));
        st2.push(beam(V(sg * 5.6, yB - .14, vc), V(sg * 3.3, yB - .8, vc), .1));
      }
      const sm = new THREE.Mesh(mergeGeometries(st2.map(x => x.index ? x.toNonIndexed() : x)), frameMat); sm.castShadow = true; g.add(sm);
      // módulo LED encendido (sin luces de la escena, con sus propios colores)
      const tex = new THREE.CanvasTexture(scoreboardCanvas()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const crestImg = new Image();
      crestImg.onload = () => { tex.image = scoreboardCanvas(crestImg); tex.needsUpdate = true; };
      crestImg.src = ESCUDO_IMG;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      face.rotation.y = Math.PI; face.position.set(0, cy, vF - .012); g.add(face);
    }
  },
});

// Reja azul que separa la Popular Norte del playón: sale del paredón de la Platea Oeste y sigue por el costado
// oeste de la tribuna hasta pasar el fondo
{
  const pts = [[-44.3, -53.6], [-44.3, -72]], H = 2.3, geo = [];
  for (let s = 0; s < pts.length - 1; s++) {
    const [x0, z0] = pts[s], [x1, z1] = pts[s + 1], len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0);
    const seg = [], n = Math.max(1, Math.round(len / .14));
    for (let i = 0; i <= n; i++) seg.push(new THREE.BoxGeometry(.03, H, .03).translate(0, H / 2, -len / 2 + len * i / n));
    for (const y of [.08, H * .5, H - .03]) seg.push(new THREE.BoxGeometry(.05, .05, len).translate(0, y, 0));
    for (let d = 0; d <= len + .01; d += 3) seg.push(new THREE.BoxGeometry(.09, H + .1, .09).translate(0, (H + .1) / 2, -len / 2 + Math.min(d, len)));
    const m = new THREE.Mesh(mergeGeometries(seg), std(0x1546b5, { metalness: .35, roughness: .5 }));
    m.rotation.y = ang; m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); m.castShadow = true; scene.add(m);
  }
}

// Baño de mujeres: bloque azul entre el fondo de la Platea Oeste y el muro perimetral, al ras de la pared
// de la tribuna que da al playón; cierra el paso y tapa lo que queda detrás de la platea
{
  const xa = -73.8, xb = -60.9, zf = -18.82, D = 6, H = 3.6, xc = (xa + xb) / 2;
  box(xb - xa, H, D, M.navyConcrete, xc, H / 2, zf + D / 2);
  box(xb - xa + .3, .22, D + .3, M.wallBlueDark, xc, H + .11, zf + D / 2, scene, false);   // coronamiento
  box(xb - xa, .5, .06, M.wallBlueDark, xc, .25, zf - .03, scene, false);                   // zócalo
  const dx = -66.5, dw = 1.4, dh = 2.5;
  box(dw, dh, .06, M.dark, dx, dh / 2, zf - .03, scene, false);                              // vano de la puerta
  box(dw + .3, .14, .12, M.white, dx, dh + .07, zf - .06, scene, false);                     // marco
  for (const s of [-1, 1]) box(.15, dh, .12, M.white, dx + s * (dw / 2 + .07), dh / 2, zf - .06, scene, false);
  box(dw + 1, .12, 1.4, M.navy, dx, dh + .45, zf - .7, scene);                               // alero
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(dw + .6, .45), new THREE.MeshStandardMaterial({ map: signTex('BAÑO MUJERES', 512, 80, '#1f2b4b', '#fff', 40), roughness: .6 }));
  sg.rotation.y = Math.PI; sg.position.set(dx, dh + .85, zf - .04); scene.add(sg);
  // ventanitas altas de ventilación
  for (const x of [-71.5, -69.2, -63.8, -62.2]) box(.9, .4, .05, M.dark, x, 2.9, zf - .03, scene, false);
}
