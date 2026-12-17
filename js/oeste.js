import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from './nucleo.js';
import { ESCUDO_IMG } from './escudo.js';
import { M, canvasTex, std } from './materiales.js';
import { box } from './entorno.js';
import { V, beam, buildStand, signTex, vipGlass } from './tribunas.js';

// Facha de los palcos: zócalo azul, ventanales con marco blanco
const palcoTex = canvasTex(256, 160, (g, w, h) => {
  g.fillStyle = '#f1f2f0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b2d63'; g.fillRect(0, h * .58, w, h * .42);
  const gl = g.createLinearGradient(0, 0, 0, h * .55); gl.addColorStop(0, '#9fb9d4'); gl.addColorStop(1, '#4f6f93');
  g.fillStyle = gl; g.fillRect(10, 10, w - 20, h * .5);
  g.fillStyle = '#f1f2f0'; g.fillRect(w / 2 - 3, 10, 6, h * .5);
  g.fillStyle = '#e4e6e3'; g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h);
});
palcoTex.wrapS = THREE.RepeatWrapping;
const roofTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#5b3c2a'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,220,180,.08)'; g.fillRect(x + 3, 0, 2, h); }
}, [1, 1]);
const OESTE = buildStand({
  id: 'oeste', name: 'Platea Oeste', sub: 'La histórica · bancos, VIP y palcos', short: 'OESTE', banner: null,
  vip: { u0: -8.5, u1: 8.5, r1: 17 },
  // Medidas según OpenStreetMap: no ocupa todo el lateral, va de la cabecera sur hasta pasando la mitad
  // de la cancha (z -19 … 53, 72 m) y su frente está a ~10 m del césped (bancos de suplentes y túnel).
  // Del lado norte queda el playón de entrada que llega hasta la Popular Norte.
  kind: 'platea', benches: true, origin: V(-39, 0, 17.2), dir: V(-1, 0, 0), L: 72, rows: 22, tread: .85, riser: .42,
  base: .9, v0: 3.4, wall: 0, lift: .75, edgeStairs: true, bodyMat: M.navyConcrete,   // el paredón con ventanas se arma aparte (extra)
  palco: [-30, 14], cabin: 26,
  // Escaleras: la de la entrada (norte, pegada al borde de la tribuna), la que llega al blindex del VIP
  // y, del otro lado, dos sin baranda
  // Las escaleras de la tribuna no tienen baranda (solo el blindex del VIP separa); sí la tienen
  // el borde de la fila 1 y las escaleritas, del lado del foso
  aisles: [-35.1, -9.6, 14, 25], noRail: [-35.1, -9.6, 14, 25], railRows: 21,
  def: [9, .5],
  skip: (u, r) => (u > -30.5 && u < 14.5 && r >= 18) || (u > 17.5 && u < 34.5 && r >= 17),
  extra(st, g) {
    vipGlass(st, g);
    // Paredón de abajo (del lado de la cancha): muro azul con ventanas de blindex calado cada tanto.
    // Sigue más allá de la punta de la platea, a lo largo del playón, hasta la Popular Norte.
    {
      // Más alto que una persona parada en el foso: la cancha solo se ve a través de las ventanas
      // Las ventanas de blindex bajan hasta el piso del foso
      const T = .35, wt = st.base + 1.85, sill = st.base, head = wt - .15, uS = -st.L / 2;
      const uN = -53.6 - st.origin.z;                      // frente de la Popular Norte
      const solid = [], glass = [], frame = [];
      const add = (a, b, y0, y1) => {
        if (b - a < 1e-3) return;
        if (a < uS && b > uS) { add(a, uS, y0, y1); add(uS, b, y0, y1); return; }
        const lo = Math.max(y0, a >= uS ? st.base : 0);   // sobre la platea el cuerpo ya llega a la base
        if (y1 > lo) solid.push(new THREE.BoxGeometry(b - a, y1 - lo, T).translate((a + b) / 2, (y1 + lo) / 2, T / 2));
      };
      // Solo tres ventanales anchos: uno frente al VIP y uno a cada lado; cada uno, tres paños
      // (y en el tramo que sigue por el playón, otros tres iguales)
      const W = 6, wins = [-66, -56, -46, -30, 0, 26].map(c => [c - W / 2, c + W / 2]);
      let cur = uN;
      for (const [a, b] of wins) {
        add(cur, a, 0, wt); add(a, b, 0, sill); add(a, b, head, wt);
        glass.push(new THREE.BoxGeometry(b - a, head - sill, .02).translate((a + b) / 2, (sill + head) / 2, T / 2));
        for (let i = 0; i <= 3; i++) frame.push(new THREE.BoxGeometry(.06, head - sill, .07).translate(a + .03 + i * (b - a - .06) / 3, (sill + head) / 2, T / 2));
        for (const y of [sill + .02, head - .02]) frame.push(new THREE.BoxGeometry(b - a, .04, .06).translate((a + b) / 2, y, T / 2));
        cur = b;
      }
      add(cur, st.L / 2, 0, wt);
      const wm = new THREE.Mesh(mergeGeometries(solid), st.bodyMat); wm.castShadow = wm.receiveShadow = true; g.add(wm);
      const gm = new THREE.Mesh(mergeGeometries(glass), M.blindex); gm.renderOrder = 2; g.add(gm);
      g.add(new THREE.Mesh(mergeGeometries(frame), M.chrome));
    }
    // Desde el playón se sube al pasillo del foso por la punta norte
    const uS = -st.L / 2;
    {
      const va = .35, vb = st.v0 - st.upD, wv = vb - va, vc = (va + vb) / 2, n = 5, rs = st.base / n, tr = .32;   // al fondo baja la escalerita
      const stp = [];
      for (let i = 1; i < n; i++) { const h = st.base - i * rs; stp.push(new THREE.BoxGeometry(tr, h, wv).translate(uS - (i - .5) * tr, h / 2, vc)); }
      g.add(new THREE.Mesh(mergeGeometries(stp), M.aisle));
    }
    // Baranda en el costado de la tribuna que da al playón: sigue la pendiente de las filas
    {
      const u = uS + .06, rg = [], a = V(u, st.stepH(0) + .95, st.v0 + .05), b = V(u, st.stepH(st.rows - 1) + .95, st.vEnd - .1);
      rg.push(beam(a, b, .03), beam(V(u, a.y - .45, a.z), V(u, b.y - .45, b.z), .02));
      for (let r = 0; r < st.rows; r += 2) {
        const v = st.v0 + r * st.tread + .1, h = st.stepH(r), y = lerp(a.y, b.y, (v - a.z) / (b.z - a.z));
        rg.push(new THREE.BoxGeometry(.045, y - h, .045).translate(u, (y + h) / 2, v));
      }
      const rm = new THREE.Mesh(mergeGeometries(rg), M.mint); rm.castShadow = true; g.add(rm);
    }
    // Puertas en la pared de la tribuna que da al playón: el ingreso a los vestuarios (baja al nivel del
    // túnel) y, al lado, el baño de hombres
    for (const [vd, txt, dw] of [[15.2, 'VESTUARIOS', 2], [18.4, 'BAÑO HOMBRES', 1.4]]) {   // vestuarios a x = -54,2 (LINKS.vest)
      const dh = 2.5, u = uS - .02;
      box(.06, dh, dw, M.dark, u, dh / 2, vd, g, false);                          // vano de la puerta
      box(.12, .14, dw + .3, M.white, u - .03, dh + .07, vd, g, false);           // marco
      for (const s of [-1, 1]) box(.12, dh, .15, M.white, u - .03, dh / 2, vd + s * (dw / 2 + .07), g, false);
      box(1.4, .12, dw + 1, M.navy, u - .7, dh + .45, vd, g);                     // alero
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(dw + .6, .45), new THREE.MeshStandardMaterial({ map: signTex(txt, 512, 80, '#1f2b4b', '#fff', dw < 2 ? 40 : 48), roughness: .6 }));
      sg.rotation.y = -Math.PI / 2; sg.position.set(uS - .03, dh + .85, vd); g.add(sg);
    }
    // Escudo del club en relieve sobre la pared que da al playón, a la izquierda de los vestuarios
    {
      const vd = 11.4, r = 1.05, cy = 1.85, u = uS - .01, dep = .16;
      // la imagen del escudo (recortada al círculo) va embebida para que cargue también abriendo el archivo local
      const tex = new THREE.TextureLoader().load(ESCUDO_IMG); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const disk = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dep, 64).rotateZ(Math.PI / 2), std(0x1b1f4f, { roughness: .5 }));
      disk.position.set(u - dep / 2, cy, vd); disk.castShadow = true; g.add(disk);
      const face = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: .45 }));
      face.rotation.y = -Math.PI / 2; face.position.set(u - dep - .005, cy, vd); g.add(face);
      // estrella naranja arriba del escudo
      const star = new THREE.Shape(), R0 = .32, R1 = .13;
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R1 : R0; i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      const sm = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: .1, bevelEnabled: false }).rotateY(-Math.PI / 2), std(0xf59a0c, { roughness: .4 }));
      sm.position.set(u, cy + r + .38, vd); sm.castShadow = true; g.add(sm);
    }
    // Palcos: bloque largo arriba, con zócalo azul y ventanales
    const pr = 18, pb = st.stepH(pr - 1), pv0 = st.v0 + pr * st.tread;
    const [u0, u1] = st.palco, len = u1 - u0, uc = (u0 + u1) / 2;
    const ph = st.top + 3.3 - pb, pd = st.vEnd + .7 - pv0;
    box(len, ph, pd, M.white, uc, pb + ph / 2, pv0 + pd / 2, g);
    const ft = palcoTex.clone(); ft.repeat.set(len / 4.1, 1); ft.needsUpdate = true;
    const fac = new THREE.Mesh(new THREE.PlaneGeometry(len, ph), new THREE.MeshStandardMaterial({ map: ft, roughness: .35, metalness: .1 }));
    fac.rotation.y = Math.PI; fac.position.set(uc, pb + ph / 2, pv0 - .02); g.add(fac);
    // Techo de chapa marrón a un agua que vuela sobre las filas altas, con columnas
    const rv0 = pv0 - 6.5, rv1 = st.vEnd + 1.4, rd = rv1 - rv0, rhF = st.top + 4.3, rhB = st.top + 3.7;
    const rt = roofTex.clone(); rt.repeat.set(len / 3, rd / 3); rt.wrapS = rt.wrapT = THREE.RepeatWrapping; rt.needsUpdate = true;
    const roofMat = new THREE.MeshStandardMaterial({ map: rt, roughness: .75, metalness: .25, side: THREE.DoubleSide });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, .16, Math.hypot(rd, rhF - rhB)), roofMat);
    roof.position.set(uc, (rhF + rhB) / 2, rv0 + rd / 2); roof.rotation.x = Math.atan2(rhF - rhB, rd); roof.castShadow = roof.receiveShadow = true; g.add(roof);
    box(len + 2, .55, .12, std(0x4a3022), uc, rhF - .2, rv0 - .02, g, false);
    const colGeo = [];
    for (let u = u0 + 1; u <= u1 + .5; u += 6.2) {
      const r = Math.floor((rv0 + .6 - st.v0) / st.tread), hb = st.stepH(r);
      colGeo.push(new THREE.BoxGeometry(.16, rhF - hb, .16).translate(u, (rhF + hb) / 2, rv0 + .6));
      colGeo.push(beam(V(u, rhF - .8, rv0 + .6), V(u, rhF - .1, rv0 + 2.6), .06));
    }
    g.add(new THREE.Mesh(mergeGeometries(colGeo), std(0x3d2a1f, { metalness: .4, roughness: .5 })));
    // Edificio blanco de palcos hacia el sur: dos niveles vidriados de frente y en los costados
    const wb = st.stepH(16), wv0 = st.v0 + 17 * st.tread, wh = st.top + 5.2 - wb, wd = st.vEnd + 1.2 - wv0;
    const cu = st.cabin, cw = 16;
    box(cw, wh, wd, M.white, cu, wb + wh / 2, wv0 + wd / 2, g);
    box(cw - .6, .8, .12, M.navy, cu, st.top + .55, wv0 - .05, g, false);          // losa entre los dos niveles
    {
      const pg = [], pf = [], fv = wv0 - .04;
      const levels = [[wb + .2, st.top + .1], [st.top + 1.05, st.top + 4.65]];
      // frente: paños de ~1,9 m con parantes y travesaños
      const n = 8, a = cu - (cw - .8) / 2, b = cu + (cw - .8) / 2, pw = (b - a) / n;
      for (const [y0, y1] of levels) {
        pg.push(new THREE.BoxGeometry(b - a, y1 - y0, .02).translate((a + b) / 2, (y0 + y1) / 2, fv));
        for (let i = 0; i <= n; i++) pf.push(new THREE.BoxGeometry(.08, y1 - y0, .08).translate(a + i * pw, (y0 + y1) / 2, fv - .03));
        for (const y of [y0, y1, y0 + .95]) pf.push(new THREE.BoxGeometry(b - a + .08, .07, .07).translate((a + b) / 2, y, fv - .03));
      }
      // costados norte y sur: ventanales en ambos niveles
      const c0 = wv0 + .5, c1 = wv0 + wd - .6, m = 3, cwp = (c1 - c0) / m;
      for (const s of [-1, 1]) {
        const x = cu + s * (cw / 2 + .02);
        for (const [y0, y1] of levels) {
          pg.push(new THREE.BoxGeometry(.02, y1 - y0, c1 - c0).translate(x, (y0 + y1) / 2, (c0 + c1) / 2));
          for (let i = 0; i <= m; i++) pf.push(new THREE.BoxGeometry(.08, y1 - y0, .08).translate(x + s * .03, (y0 + y1) / 2, c0 + i * cwp));
          for (const y of [y0, y1]) pf.push(new THREE.BoxGeometry(.07, .07, c1 - c0 + .08).translate(x + s * .03, y, (c0 + c1) / 2));
        }
      }
      g.add(new THREE.Mesh(mergeGeometries(pg), M.palcoGlass));
      g.add(new THREE.Mesh(mergeGeometries(pf), M.palcoFrame));
    }
    box(17.4, .3, wd + 1.6, M.dark, cu, wb + wh + .15, wv0 + wd / 2 - .5, g);
    // Cartel de la platea sobre el muro, del lado norte
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(17, .6), new THREE.MeshStandardMaterial({ map: signTex('PLATEA OESTE', 1536, 64, '#1f2b4b', '#fff', 44), roughness: .6 }));
    ban.rotation.y = Math.PI; ban.position.set(-17, st.base + .7, -.02); g.add(ban);   // entre dos ventanales
  },
});

export { OESTE };
