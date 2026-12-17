import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rnd, scene } from './nucleo.js';
import { M, canvasTex, std } from './materiales.js';
import { box, flat, grounds } from './entorno.js';
import { V, beam, crestCanvas } from './tribunas.js';

// ---------- Playón de entrada (lado oeste, entre la Platea Oeste y la Popular Norte) ----------
{
  const x0 = -73.6, x1 = -39.4, z0 = -85.6, z1 = -19.4, w = x1 - x0, l = z1 - z0;
  const pave = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#a9a69f'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '60,58,55' : '235,232,225'},${rnd() * .08})`; g.fillRect(rnd() * W, rnd() * H, 2, 2); }
    g.strokeStyle = 'rgba(70,68,64,.45)'; g.lineWidth = 2;
    for (let i = 0; i <= W; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
  }, [w / 8, l / 8]);
  grounds.push(flat(w, l, new THREE.MeshStandardMaterial({ map: pave, roughness: .95 }), (x0 + x1) / 2, (z0 + z1) / 2, .025));
  // demarcación de estacionamiento y autos
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe9e6dc });
  const carCols = [0xd8dadd, 0x2b2f36, 0x9aa1aa, 0x7a1f24, 0xeeeeee, 0x23407a, 0x50555c, 0xc9c2b0];
  const glassCar = std(0x1d2733, { roughness: .2, metalness: .5 });
  // Cancha de fútbol 5 en desuso, al fondo del playón casi llegando a la Popular Norte: sintético azul
  // gastado y descolorido, con manchones de tierra y pasto, líneas borradas y sin alambrado ni red;
  // quedan los arcos oxidados y algunos caños sueltos de lo que fue el cerco.
  // Entre la cancha y la punta de la platea queda libre: por ahí se entra a la Platea Oeste.
  const cx = -55.4, cz = -55, cw = 18, cl = 28;
  {
    const court = canvasTex(256, 384, (c, W, H) => {
      c.fillStyle = '#5f7f98'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#6a8ba3'; c.fillRect(18, 18, W - 36, H - 36);
      for (let i = 0; i < 4000; i++) { c.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '40,40,35'},${rnd() * .07})`; c.fillRect(rnd() * W, rnd() * H, 2, 2); }
      // manchones de tierra y pasto que crece entre el sintético
      for (let i = 0; i < 26; i++) {
        c.fillStyle = rnd() < .55 ? `rgba(128,110,84,${.25 + rnd() * .35})` : `rgba(96,122,62,${.25 + rnd() * .35})`;
        c.beginPath(); c.ellipse(rnd() * W, rnd() * H, 6 + rnd() * 26, 4 + rnd() * 18, rnd() * 3, 0, 7); c.fill();
      }
      c.strokeStyle = 'rgba(235,235,230,.35)'; c.lineWidth = 3; c.setLineDash([22, 9, 5, 14]);
      c.strokeRect(18, 18, W - 36, H - 36);
      c.beginPath(); c.moveTo(18, H / 2); c.lineTo(W - 18, H / 2); c.stroke();
      c.beginPath(); c.arc(W / 2, H / 2, 30, 0, 7); c.stroke();
    });
    grounds.push(flat(cw, cl, new THREE.MeshStandardMaterial({ map: court, roughness: 1 }), cx, cz, .04));
    const rust = std(0x7a4a30, { roughness: .8, metalness: .35 });
    for (const s of [-1, 1]) {
      const gz = cz + s * (cl / 2 - 1.2);
      box(3, .07, .07, rust, cx, 2, gz, scene, false);
      for (const x of [-1.5, 1.5]) box(.07, 2, .07, rust, cx + x, 1, gz, scene, false);
    }
    // caños que quedaron del cerco (algunos faltan, otros torcidos)
    const fh = 4, posts = [];
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) for (const [x, z] of [[cx + s * cw / 2, cz - cl / 2 + i * cl / 6], [cx - cw / 2 + i * cw / 6, cz + s * cl / 2]]) {
      if (rnd() < .45) continue;
      const h = fh * (rnd() < .3 ? .4 + rnd() * .4 : 1);
      const p = new THREE.BoxGeometry(.08, h, .08).translate(0, h / 2, 0); p.rotateZ((rnd() - .5) * .12); p.translate(x, 0, z);
      posts.push(p);
    }
    scene.add(new THREE.Mesh(mergeGeometries(posts), rust));
  }
  // Ingreso desde la calle: el edificio de entrada sobre el muro perimetral, todo pintado de azul, con
  // «CLUB INDEPENDIENTE · escudo · SPORTIVO RIVADAVIA» en letras blancas arriba, una cornisa con ménsulas
  // y abajo dos puertas y el portón de rejas entre pilastras. Adentro, del lado del playón, los molinetes;
  // de ahí se cruza el playón hasta la escalera del foso en la punta de la platea.
  {
    const gx = -74, gz = -30, BW = 12, BH = 6.6, BD = 3.8, xf = gx - BD;     // xf: frente, hacia la avenida
    box(BD + .2, BH, BW, M.wallBlue, gx - BD / 2 + .1, BH / 2, gz);
    const dk = [], drk = std(0x0f1626, { roughness: .7, metalness: .3 });
    dk.push(new THREE.BoxGeometry(.12, .7, BW + .02).translate(xf - .06, .35, gz));                    // zócalo
    dk.push(new THREE.BoxGeometry(.4, .28, BW + .4).translate(xf - .2, 4.15, gz));                    // cornisa
    for (let z = gz - BW / 2 + .5; z <= gz + BW / 2 - .4; z += .85) dk.push(new THREE.BoxGeometry(.24, .26, .16).translate(xf - .12, 3.88, z));   // ménsulas
    dk.push(new THREE.BoxGeometry(.32, .2, BW + .3).translate(xf - .1, BH + .1, gz));                 // coronamiento
    dk.push(new THREE.BoxGeometry(BD + .4, .2, .3).translate(gx - BD / 2, BH + .1, gz - BW / 2), new THREE.BoxGeometry(BD + .4, .2, .3).translate(gx - BD / 2, BH + .1, gz + BW / 2));
    for (const z of [gz - BW / 2 + .25, gz - 2.3, gz + 2.3, gz + BW / 2 - .25]) dk.push(new THREE.BoxGeometry(.14, 3.4, .5).translate(xf - .07, 2.4, z));   // pilastras
    const dm = new THREE.Mesh(mergeGeometries(dk), M.wallBlueDark); dm.castShadow = true; scene.add(dm);
    // vanos: portón de rejas en el medio y una puerta a cada lado
    const gate = [];
    const opening = (z, w, h) => box(.06, h, w, M.dark, xf - .01, h / 2 + .7, z, scene, false);
    opening(gz, 3.4, 3); opening(gz - 4.15, 1.5, 2.6); opening(gz + 4.15, 1.5, 2.6);
    for (let z = gz - 1.62; z <= gz + 1.63; z += .18) gate.push(new THREE.BoxGeometry(.05, 3, .05).translate(xf - .06, 2.2, z));
    for (const y of [.78, 2.1, 3.65]) gate.push(new THREE.BoxGeometry(.07, .08, 3.4).translate(xf - .07, y, gz));
    for (const z of [gz - 4.15, gz + 4.15]) {
      gate.push(new THREE.BoxGeometry(.06, 2.5, 1.36).translate(xf - .04, 1.95, z));                 // hoja de chapa
      gate.push(new THREE.BoxGeometry(.08, .06, 1.5).translate(xf - .07, 3.3, z));
    }
    scene.add(new THREE.Mesh(mergeGeometries(gate), drk));
    // letras y escudo en blanco
    const lt = canvasTex(2048, 330, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
      const word = (t, x, y, px, align) => { g.font = `800 ${px}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.textAlign = align; g.fillText(t, x, y); };
      const cx = w / 2, R = 150;
      word('CLUB', cx - R - 40, 140, 90, 'right'); word('INDEPENDIENTE', cx - R - 40, 290, 122, 'right');
      word('SPORTIVO', cx + R + 40, 140, 90, 'left'); word('RIVADAVIA', cx + R + 40, 290, 122, 'left');
      g.drawImage(crestCanvas(), cx - R, h / 2 - R, 2 * R, 2 * R);
    }, [1, 1]);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(BW - .4, (BW - .4) * 330 / 2048), new THREE.MeshStandardMaterial({ map: lt, alphaTest: .5, roughness: .6 }));
    sg.rotation.y = -Math.PI / 2; sg.position.set(xf - .02, 5.4, gz); scene.add(sg);
    // molinetes del lado del playón
    const mol = [];
    for (let i = -2; i <= 2; i++) {
      const z = gz + i * 1.3;
      mol.push(new THREE.BoxGeometry(.3, .95, .45).translate(gx + 2.4, .475, z));
      if (i < 2) mol.push(beam(V(gx + 2.4, .9, z + .2), V(gx + 2.4, .9, z + .75), .025));
    }
    const mm = new THREE.Mesh(mergeGeometries(mol), M.navy); mm.castShadow = true; scene.add(mm);
  }
  for (const xr of [-67, -56]) {
    for (let z = z0 + 4; z < (xr > -64 ? cz - cl / 2 - 1.5 : -52); z += 2.7) {
      flat(5, .1, lineMat, xr, z - 1.35, .03);
      if (rnd() < .38) continue;
      const g = new THREE.Group(); g.position.set(xr + (rnd() - .5) * .3, 0, z); g.rotation.y = (rnd() - .5) * .06; scene.add(g);
      const cm = std(carCols[Math.floor(rnd() * carCols.length)], { roughness: .35, metalness: .45 });
      box(4.2, .7, 1.78, cm, 0, .6, 0, g);
      box(2.3, .55, 1.6, glassCar, -.2, 1.22, 0, g);
      box(2.2, .06, 1.5, cm, -.2, 1.52, 0, g, false);
      box(3.3, .34, 1.7, M.dark, 0, .22, 0, g, false);
    }
  }
  // columnas de alumbrado
  for (const z of [-80, -30]) {
    box(.18, 9, .18, M.metal, -61.5, 4.5, z);
    box(1.6, .12, .4, M.dark, -61.5, 9, z, scene, false);
  }
}

// Arco de fútbol 5 / futsal (3 × 2 m) con su red. La boca queda en (x, z) y mira hacia `dir`:
// 'E' (+x), 'W' (-x), 'S' (+z) o 'N' (-z), es decir, hacia adentro de la cancha
const GOAL_NET = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .35, side: THREE.DoubleSide, roughness: 1 });
function smallGoal(x, z, dir, frameMat) {
  const grp = new THREE.Group(), g = [], d = 1, w = 3, h = 2;
  grp.position.set(x, 0, z); grp.rotation.y = { E: 0, W: Math.PI, S: -Math.PI / 2, N: Math.PI / 2 }[dir]; scene.add(grp);
  // armado mirando a +x: la red queda hacia -x
  for (const s of [-1, 1]) {
    g.push(new THREE.BoxGeometry(.08, h, .08).translate(0, h / 2, s * w / 2));
    g.push(beam(V(0, h, s * w / 2), V(-d, 0, s * w / 2), .03));
  }
  g.push(new THREE.BoxGeometry(.08, .08, w + .08).translate(0, h, 0));
  g.push(new THREE.BoxGeometry(.05, .05, w).translate(-d, .03, 0));
  const fm = new THREE.Mesh(mergeGeometries(g), frameMat); fm.castShadow = true; grp.add(fm);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, Math.hypot(h, d)), GOAL_NET);
  back.rotation.order = 'YXZ'; back.rotation.y = Math.PI / 2; back.rotation.x = Math.atan2(d, h);
  back.position.set(-d / 2, h / 2, 0); grp.add(back);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, h), new THREE.Vector2(-d, 0)])), GOAL_NET);
    side.position.z = s * w / 2; grp.add(side);
  }
}

export { smallGoal };
