import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, rnd, scene } from './nucleo.js';
import { M, canvasTex, std } from './materiales.js';

// ---------- Tribunas ----------
const stands = [];
const pickables = [];
const seatGeo = mergeGeometries([
  new THREE.BoxGeometry(.42, .06, .36).translate(0, .42, 0),
  new THREE.BoxGeometry(.42, .4, .06).translate(0, .62, .19),
]);
// Banco de la Platea Oeste: planchuelas de chapa pintadas de azul oscuro sobre estructura de caño,
// cuatro en el asiento y dos en el respaldo inclinado, y en cada punta el caño curvo que hace de apoyabrazos.
// Largo de referencia: 3 m (se estira para llenar cada tramo).
const BENCH_L = 3.0;
const benchGeo = (() => {
  const B = BENCH_L, slats = [], frame = [], P = (x, y, z) => new THREE.Vector3(x, y, z);
  for (let i = 0; i < 4; i++) slats.push(new THREE.BoxGeometry(B, .022, .075).translate(0, .455, -.16 + i * .1));
  for (let i = 0; i < 2; i++) slats.push(new THREE.BoxGeometry(B, .085, .02).rotateX(.12).translate(0, .63 + i * .15, .262 + i * .018));
  const n = 3;
  for (let k = 0; k < n; k++) {
    const x = -B / 2 + .12 + k * (B - .24) / (n - 1);
    frame.push(new THREE.BoxGeometry(.032, .44, .032).translate(x, .22, -.15));     // pata delantera
    frame.push(beam(P(x, 0, .24), P(x, .86, .305), .017));                          // pata trasera que sube al respaldo
    frame.push(new THREE.BoxGeometry(.03, .03, .46).translate(x, .43, .04));        // travesaño del asiento
    frame.push(beam(P(x, .05, -.15), P(x, .05, .24), .012));                        // pie
  }
  // Apoyabrazos azules, uno entre cada lugar (~50 cm) a lo largo de todo el banco:
  // caño recto en L, sube desde el frente del asiento y va derecho hacia atrás hasta el respaldo
  const arms = [], na = Math.round(B / .5);
  for (let k = 0; k <= na; k++) {
    const x = -B / 2 + .03 + k * (B - .06) / na;
    arms.push(new THREE.BoxGeometry(.03, .25, .03).translate(x, .58, -.17));   // parante vertical
    arms.push(new THREE.BoxGeometry(.03, .03, .46).translate(x, .69, .05));    // tramo horizontal
  }
  return { slats: mergeGeometries(slats), frame: mergeGeometries(frame), arms: mergeGeometries(arms) };
})();
function maskFrom(cols, rows, draw) {
  const c = document.createElement('canvas'); c.width = cols; c.height = rows;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cols, rows);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  draw(g, cols, rows);
  const d = g.getImageData(0, 0, cols, rows).data;
  // vista desde la cancha: la izquierda del espectador es +u y arriba son las filas de atrás
  return (col, row) => d[((rows - 1 - row) * cols + (cols - 1 - col)) * 4] > 110;
}
function textMask(cols, rows, text, px, sx = 1) {
  return maskFrom(cols, rows, g => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${px}px Arial Black, Arial, sans-serif`;
    g.setTransform(sx, 0, 0, 1, 0, 0); g.fillText(text, cols / 2 / sx, rows / 2 + 1);
  });
}
// Escudo como está pintado en la Popular Sur (blanco sobre transparente; el azul lo pone la tribuna):
// sin leyenda, un aro blanco grueso y, adentro, el monograma CSIR en trazo lleno y ancho: la C grande
// abierta a la derecha y, entrelazadas, la S, la I y la R. Visto desde la cancha.
function crestCanvas() {
  const N = 1024, R = 488, D = Math.PI / 180, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), s = x => x * R;
  g.translate(N / 2, N / 2); g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = 'round';
  g.lineWidth = s(.13); g.beginPath(); g.arc(0, 0, s(.9), 0, Math.PI * 2); g.stroke();          // aro
  // Cada pieza primero borra un margen alrededor (así se ven entrelazadas) y después se pinta
  const piece = (path, w, cap = 'butt', gap = .07) => {
    const pass = (op, lw) => { g.globalCompositeOperation = op; g.lineWidth = lw; g.lineCap = cap; g.beginPath(); path(); g.stroke(); };
    if (gap) pass('destination-out', w + s(gap));
    pass('source-over', w);
    g.globalCompositeOperation = 'source-over';
  };
  const k = 1.17, p = (x, y) => [s(x * k), s(y * k)];                                               // el monograma, más grande
  piece(() => g.arc(0, 0, s(.68), 48 * D, 305 * D), s(.145));                                           // C
  piece(() => { g.ellipse(...p(-.07, -.235), s(.25 * k), s(.2 * k), 0, -12 * D, 90 * D, true);           // S
                g.ellipse(...p(-.02, .165), s(.29 * k), s(.2 * k), 0, -90 * D, 168 * D); }, s(.12));
  piece(() => { g.moveTo(...p(-.15, -.25)); g.lineTo(...p(-.15, .22)); }, s(.1), 'square');             // I
  piece(() => { g.moveTo(...p(-.02, .22)); g.lineTo(...p(-.02, -.25)); g.lineTo(...p(.08, -.25));        // R
                g.arc(...p(.08, -.135), s(.115 * k), -90 * D, 90 * D); g.lineTo(...p(-.02, -.02)); }, s(.1), 'square');
  piece(() => { g.moveTo(...p(.06, -.02)); g.lineTo(...p(.21, .22)); }, s(.1), 'butt', .035);              // pata de la R
  return c;
}
// Escudos antiguos pintados en el paredón de la Popular Norte, debajo de la pantalla (blanco sobre transparente).
// El primero: monograma de trazo fino sin aro, con la C grande abierta a la derecha, la S alta en el medio,
// la I con travesaño y gancho abajo y la R a la derecha.
function crestThinCanvas() {
  const N = 1024, R = 470, D = Math.PI / 180, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), s = x => x * R;
  g.translate(N / 2, N / 2); g.strokeStyle = '#fff'; g.lineWidth = s(.055); g.lineCap = 'round'; g.lineJoin = 'round';
  const st = f => { g.beginPath(); f(); g.stroke(); };
  st(() => g.arc(s(.06), 0, s(.95), -95 * D, 35 * D, true));                                             // C
  st(() => { g.ellipse(s(.02), s(-.42), s(.3), s(.4), 0, -15 * D, 90 * D, true);                        // S
             g.ellipse(s(.02), s(.38), s(.34), s(.4), 0, -90 * D, 165 * D); });
  st(() => { g.moveTo(s(-.3), s(-.12)); g.lineTo(s(-.3), s(.38)); g.quadraticCurveTo(s(-.3), s(.55), s(-.45), s(.5)); });   // I con gancho
  st(() => { g.moveTo(s(-.47), s(.1)); g.lineTo(s(-.13), s(.1)); });                                      // travesaño
  st(() => { g.moveTo(s(.36), s(.45)); g.lineTo(s(.36), s(-.12)); g.lineTo(s(.48), s(-.12));              // R
             g.arc(s(.48), s(.02), s(.14), -90 * D, 90 * D); g.lineTo(s(.36), s(.16)); g.moveTo(s(.47), s(.16)); g.lineTo(s(.66), s(.45)); });
  return c;
}
// El del medio: doble aro fino y, adentro, la C y el monograma S·I R dibujados en contorno (trazo hueco),
// entrelazados.
function crestRingsCanvas() {
  const N = 1024, R = 488, D = Math.PI / 180, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), s = x => x * R;
  g.translate(N / 2, N / 2); g.strokeStyle = g.fillStyle = '#fff'; g.lineJoin = 'round';
  const ring = (r, w) => { g.lineWidth = s(w); g.beginPath(); g.arc(0, 0, s(r), 0, Math.PI * 2); g.stroke(); };
  ring(.93, .05); ring(.74, .06);
  // pieza en contorno: borra un margen, pinta el trazo ancho y le vacía el centro
  const piece = (path, w, t = .03, cap = 'butt') => {
    const pass = (op, lw) => { g.globalCompositeOperation = op; g.lineWidth = s(lw); g.lineCap = cap; g.beginPath(); path(); g.stroke(); };
    pass('destination-out', w + .06); pass('source-over', w); pass('destination-out', w - 2 * t);
    g.globalCompositeOperation = 'source-over';
  };
  piece(() => g.arc(0, 0, s(.53), 40 * D, 320 * D), .15);                                                // C
  piece(() => { g.ellipse(s(-.02), s(-.2), s(.2), s(.17), 0, -10 * D, 90 * D, true);                     // S
                g.ellipse(s(.0), s(.14), s(.23), s(.17), 0, -90 * D, 170 * D); }, .12);
  piece(() => { g.moveTo(s(.0), s(-.24)); g.lineTo(s(.0), s(.22)); }, .1, .03, 'square');               // I
  piece(() => { g.moveTo(s(.14), s(.24)); g.lineTo(s(.14), s(-.24)); g.lineTo(s(.22), s(-.24));          // R
                g.arc(s(.22), s(-.13), s(.11), -90 * D, 90 * D); g.lineTo(s(.14), s(-.02)); }, .1, .03, 'square');
  piece(() => { g.moveTo(s(.22), s(-.02)); g.lineTo(s(.36), s(.24)); }, .1);                             // pata de la R
  g.beginPath(); g.arc(s(-.16), s(.1), s(.045), 0, Math.PI * 2); g.fill();                                // punto
  return c;
}
// Lo que muestra la pantalla de la Popular Norte: fondo azul violáceo con «1913» repetido, estrellitas en
// las esquinas, el logo de la Liga Profesional arriba, el escudo de Independiente Rivadavia con la estrella
// dorada, el 5-1, el escudo a bastones de Gimnasia y Esgrima («G Y E 1908») y la fila de sponsors abajo.
function scoreboardCanvas(img) {
  const W = 2048, H = 1195, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), X = f => f * W, Y = f => f * H, D = Math.PI / 180;
  const bg = g.createRadialGradient(W * .5, H * .5, 0, W * .5, H * .5, W * .6);
  bg.addColorStop(0, '#272b74'); bg.addColorStop(1, '#191d58');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // «1913» de fondo, en filas corridas
  g.font = `900 ${Y(.125)}px "Arial Black", Arial, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = 'rgba(150,160,235,.09)';
  const tw = g.measureText('1913').width + Y(.03);
  for (let r = 0; r < 9; r++) { const y = Y(.05 + r * .118), off = -((r * .37) % 1) * tw; for (let x = off; x < W; x += tw) g.fillText('1913', x, y); }
  const star = (x, y, r, col) => {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -90 * D + i * 36 * D, rr = i % 2 ? r * .42 : r; g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); }
    g.closePath(); g.fill();
  };
  star(X(.03), Y(.04), Y(.012), '#fff'); star(X(.965), Y(.06), Y(.012), '#fff');
  g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center';
  // Liga Profesional de Fútbol
  g.lineWidth = 5; g.beginPath(); g.roundRect(X(.41), Y(.11), X(.045), Y(.135), 8); g.stroke();
  g.beginPath(); g.arc(X(.4325), Y(.15), Y(.022), 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(X(.418), Y(.2)); g.quadraticCurveTo(X(.4325), Y(.16), X(.447), Y(.2)); g.lineTo(X(.418), Y(.2)); g.fill();
  g.font = `800 ${Y(.03)}px Arial, sans-serif`; g.fillText('LPF', X(.4325), Y(.225));
  g.textAlign = 'left'; g.font = `700 ${Y(.032)}px "Barlow Condensed", Arial, sans-serif`;
  ['LIGA', 'PROFESIONAL', 'DE FÚTBOL'].forEach((t, i) => g.fillText(t, X(.468), Y(.14 + i * .04)));
  // Independiente Rivadavia: el escudo oficial (la imagen embebida, recortada al aro blanco) con la estrella
  // dorada arriba. Mientras la imagen no cargó se dibuja una versión a mano.
  {
    const cx = X(.243), cy = Y(.54), R = Y(.2);
    star(cx, cy - R * 1.38, R * .27, '#e0a52a');
    if (img) {
      g.save(); g.beginPath(); g.arc(cx, cy, R * .975, 0, Math.PI * 2); g.clip();
      g.drawImage(img, cx - R, cy - R, 2 * R, 2 * R); g.restore();
    } else {
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = R * .075; g.beginPath(); g.arc(cx, cy, R * .955, 0, Math.PI * 2); g.stroke();
    g.lineWidth = R * .035; g.beginPath(); g.arc(cx, cy, R * .64, 0, Math.PI * 2); g.stroke();
    g.font = `700 ${R * .17}px "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const arcText = (txt, r, mid, span, top) => {
      for (let i = 0; i < txt.length; i++) {
        const t = i / (txt.length - 1), a = top ? mid - span / 2 + t * span : mid + span / 2 - t * span;
        g.save(); g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); g.rotate(top ? a + 90 * D : a - 90 * D); g.fillText(txt[i], 0, 0); g.restore();
      }
    };
    arcText('INDEPENDIENTE RIVADAVIA', R * .78, -90 * D, 200 * D, true);
    arcText('MENDOZA', R * .78, 90 * D, 72 * D, false);
    for (const a of [32, 148]) { g.beginPath(); g.arc(cx + R * .78 * Math.cos(a * D), cy + R * .78 * Math.sin(a * D), R * .03, 0, Math.PI * 2); g.fill(); }
    const k = .66; g.drawImage(crestCanvas(), cx - R * k, cy - R * k, 2 * R * k, 2 * R * k);
    }
  }
  // resultado
  g.fillStyle = '#fff'; g.font = `900 ${Y(.27)}px "Arial Black", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('5', X(.446), Y(.5)); g.fillText('1', X(.594), Y(.5));
  g.fillRect(X(.5), Y(.49), X(.035), Y(.04));
  // Gimnasia y Esgrima de Mendoza: escudo a bastones blancos y negros con la franja «G Y E 1908»
  {
    const L = X(.664), R = X(.893), T = Y(.308), hb = Y(.38), se = Y(.6), B = Y(.774), mx = (L + R) / 2;
    const ks = .72; g.save(); g.translate(mx, (T + B) / 2); g.scale(ks, ks); g.translate(-mx, -(T + B) / 2);   // un poco más chico
    const body = () => { g.beginPath(); g.moveTo(L, hb); g.lineTo(R, hb); g.lineTo(R, se); g.quadraticCurveTo(R, Y(.7), mx, B); g.quadraticCurveTo(L, Y(.7), L, se); g.closePath(); };
    g.save(); body(); g.clip();
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#f4f4f4' : '#0c0c0c'; g.fillRect(L + i * (R - L) / 7, hb, (R - L) / 7 + 1, B - hb); }
    g.restore();
    g.fillStyle = '#f4f4f4'; g.fillRect(L, T, R - L, hb - T);
    g.fillStyle = '#111'; g.font = `800 ${Y(.055)}px Arial, sans-serif`; g.textAlign = 'center';
    g.fillText('G Y E 1908', mx, (T + hb) / 2 + 2);
    g.strokeStyle = '#fff'; g.lineWidth = Y(.012); g.lineJoin = 'round';
    body(); g.stroke(); g.strokeRect(L, T, R - L, hb - T);
    g.strokeStyle = '#0c0c0c'; g.lineWidth = Y(.004); g.beginPath(); g.moveTo(L, hb); g.lineTo(R, hb); g.stroke();
    g.restore();
  }
  // fila de sponsors (los que no se leen en la foto van solo con su ícono y una línea)
  {
    const items = [['edemsa', 0], ['UNO', 0], ['ZANELLA', 0], ['', 1], ['', 1], ['', 2], ['saigro', 0]];
    const bw = X(.12), gap = X(.012), y0 = Y(.875), bh = Y(.08);
    items.forEach(([t, icon], i) => {
      const x0 = X(.043) + i * (bw + gap), xm = x0 + bw / 2, ym = y0 + bh / 2;
      g.fillStyle = '#161a44'; g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(x0, y0, bw, bh, 10); g.fill(); g.stroke();
      g.fillStyle = '#fff';
      if (t) { g.font = `${t === 'UNO' ? 900 : 700} ${Y(t === 'ZANELLA' ? .036 : .042)}px Arial, sans-serif`; g.fillText(t, xm, ym + 2); }
      else if (icon === 1) {
        g.beginPath(); g.arc(x0 + bw * .2, ym, bh * .17, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x0 + bw * .32, ym - bh * .07, bw * .55, bh * .14);
      } else {
        g.beginPath(); g.moveTo(xm, ym - bh * .3); g.lineTo(xm + bh * .2, ym - bh * .05); g.lineTo(xm, ym + bh * .2); g.lineTo(xm - bh * .2, ym - bh * .05); g.closePath(); g.fill();
        g.fillRect(xm - bw * .12, ym + bh * .26, bw * .24, bh * .06);
      }
    });
  }
  // líneas de los módulos LED
  g.fillStyle = 'rgba(0,0,20,.14)';
  for (let y = 0; y < H; y += 5) g.fillRect(0, y, W, 1.5);
  return c;
}
function signTex(text, w = 1024, h = 96, bg = '#0d2350', fg = '#ffffff', font = 64) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${font}px "Barlow Condensed", Arial`; g.fillText(text, w / 2, h / 2 + 3);
  });
}
const fenceTex = canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.strokeStyle = '#d6dbe0'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
}, [1, 1]);
M.navyConcrete = std(0x3a4a72, { roughness: .85 });
M.mint = std(0x9fd5c3, { roughness: .5, metalness: .2 });
M.aisle = std(0x9c9a95);
M.benchSlat = std(0xffffff, { roughness: .55, metalness: .25 });
M.benchFrame = std(0x1f2639, { roughness: .5, metalness: .35 });
M.benchArm = std(0x2552b8, { roughness: .45, metalness: .3 });
M.vipSeat = std(0xffffff, { roughness: .42 });
M.chrome = std(0xe3e7ec, { metalness: .9, roughness: .22 });
M.blindex = new THREE.MeshPhysicalMaterial({ color: 0xd6eef2, metalness: 0, roughness: .04, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false });
M.palcoGlass = std(0x46688c, { metalness: .55, roughness: .08 });
M.palcoFrame = std(0x2c3138, { metalness: .5, roughness: .35 });
M.blindexEdge =std(0x8cc7b6, { transparent: true, opacity: .6, roughness: .15 });
// Butaca VIP: asiento y respaldo de plástico con laterales y apoyabrazos
const vipSeatGeo = (() => {
  const shell = [
    new THREE.BoxGeometry(.46, .07, .42).translate(0, .46, -.02),
    new THREE.BoxGeometry(.46, .04, .05).translate(0, .47, -.22),
    new THREE.BoxGeometry(.44, .52, .06).rotateX(.14).translate(0, .78, .2),
    new THREE.BoxGeometry(.4, .06, .07).rotateX(.14).translate(0, 1.03, .23),
  ];
  const frame = [];
  for (const x of [-.255, .255]) {
    frame.push(new THREE.BoxGeometry(.04, .5, .36).translate(x, .25, .03));
    frame.push(new THREE.BoxGeometry(.055, .045, .34).translate(x, .65, .02));
  }
  return { shell: mergeGeometries(shell), frame: mergeGeometries(frame) };
})();
// Blindex del sector VIP: laterales escalonados con pasamanos cromado y frente vidriado
function vipGlass(st, g) {
  const { u0, u1, r1 } = st.vip, t = st.tread, R = st.riser, H = 1.1;
  const v1 = st.v0 + (r1 + 1) * t, h0 = st.stepH(0);
  const topAt = v => h0 + H + (v - st.v0) * R / t;
  const glass = [], edges = [], chrome = [], posts = [];
  for (const u of [u0, u1]) {
    // panel lateral: abajo sigue los escalones, arriba la pendiente
    const sh = new THREE.Shape();
    sh.moveTo(st.v0, st.base + .05);
    for (let r = 0; r <= r1; r++) { const h = st.stepH(r) + .05; sh.lineTo(st.v0 + r * t, h); sh.lineTo(st.v0 + (r + 1) * t, h); }
    sh.lineTo(v1, topAt(v1)); sh.lineTo(st.v0, topAt(st.v0)); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: .016, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2); geo.translate(u + .008, 0, 0);
    glass.push(geo);
    chrome.push(beam(V(u, topAt(st.v0 - .05) + .04, st.v0 - .05), V(u, topAt(v1) + .04, v1), .028));
    for (let r = 0; r <= r1 + 1; r += 3) {
      const v = st.v0 + Math.min(r, r1 + 1) * t - (r > r1 ? .05 : -.04), h = st.stepH(Math.min(r, r1)), top = topAt(v);
      posts.push(new THREE.BoxGeometry(.07, top - h + .04, .07).translate(u, (top + h) / 2, v));
      edges.push(new THREE.BoxGeometry(.03, top - h - .1, .03).translate(u, (top + h) / 2, v + .06));
    }
  }
  // Frente: murete azul con blindex sobre el pasillo del foso (y sobre el muro en la zona del túnel)
  const front = (a, b, floor, v, curb) => {
    const len = b - a, c = (a + b) / 2, n = Math.max(1, Math.round(len / 1.6)), pw = len / n;
    if (curb) posts.push(new THREE.BoxGeometry(len, curb, .2).translate(c, floor + curb / 2, v));
    const gb = floor + curb, gh = .95;
    for (let i = 0; i < n; i++) glass.push(new THREE.BoxGeometry(pw - .06, gh, .016).translate(a + (i + .5) * pw, gb + gh / 2, v));
    for (let i = 0; i <= n; i++) posts.push(new THREE.BoxGeometry(.06, gh + .05, .06).translate(a + i * pw, gb + gh / 2, v));
    chrome.push(beam(V(a, gb + gh + .05, v), V(b, gb + gh + .05, v), .028));
  };
  if (st.lift) front(u0, u1, st.stepH(0), st.v0 + .06, 0);   // sobre el borde de la primera fila, elevada
  else front(u0, u1, st.base, st.v0 - .12, .35);
  const gm = new THREE.Mesh(mergeGeometries(glass.map(x => x.index ? x.toNonIndexed() : x)), M.blindex); gm.renderOrder = 2; g.add(gm);
  g.add(new THREE.Mesh(mergeGeometries(edges), M.blindexEdge));
  const cm = new THREE.Mesh(mergeGeometries(chrome), M.chrome); cm.castShadow = true; g.add(cm);
  const pm = new THREE.Mesh(mergeGeometries(posts), M.navy); pm.castShadow = true; g.add(pm);
}

function buildStand(cfg) {
  const { rows, tread, riser, base, L } = cfg;
  // lift: la primera fila queda elevada sobre el pasillo del foso; se sube por escaleritas en cada pasada
  const lift = cfg.lift ?? 0, v0 = cfg.v0 ?? 1.2, vEnd = v0 + rows * tread, top = base + lift + rows * riser;
  Object.assign(cfg, { v0, vEnd, top, lift });
  cfg.stepH = r => r < 0 ? base : base + lift + (r + 1) * riser;
  // Escaleritas del foso: pegadas al frente de la tribuna, un tramo a cada lado de la pasada que suben
  // de costado (a lo largo del pasillo) y se juntan en un descanso frente a la escalera de la tribuna.
  // En la punta de la platea hay un solo tramo.
  const upN = lift ? Math.ceil((lift + riser) / .2) : 0, upTr = .28, upD = .9, upRun = Math.max(0, upN - 1) * upTr;
  Object.assign(cfg, { upN, upTr, upD, upRun });
  cfg.upSides = au => [-1, 1].filter(s => s > 0 ? au + .7 + upRun <= L / 2 - .1 : au - .7 - upRun >= -L / 2 + .1);
  // con edgeStairs, el tramo que no entra en la punta sigue más allá del borde hasta el piso de afuera (y = 0)
  const nG = Math.ceil(cfg.stepH(0) / .2);
  cfg.edgeG = { nG, H0: cfg.stepH(0), run: (nG - 1) * upTr };
  cfg.edgeFlight = au => cfg.edgeStairs && lift ? [-1, 1].filter(s => !cfg.upSides(au).includes(s)) : [];
  // altura del piso en el pasillo (u, v): sobre las escaleritas, el escalón que toca
  // Con edgeStairs, pasando la punta norte (u < -L/2) siguen afuera: por el pasillo, los escalones que
  // bajan al piso (cfg.out) y, por la franja de atrás, la escalerita del descanso que baja hasta el piso
  cfg.out = { n: 5, tr: .32 };
  cfg.outMin = cfg.edgeStairs ? -L / 2 - Math.max(cfg.out.n * cfg.out.tr, cfg.edgeG.run + upTr * 2) : -L / 2;
  cfg.upH = (u, v) => {
    const out = cfg.edgeStairs && u < -L / 2;
    if (!lift || v < v0 - upD) {
      if (out) { const i = Math.ceil((-L / 2 - u) / cfg.out.tr); return Math.max(0, base - i * base / cfg.out.n); }
      return base;
    }
    for (const au of cfg.aisles || []) {
      const d = Math.abs(u - au) - .7, s = Math.sign(u - au);
      if (d <= 0) return cfg.stepH(0);
      if (d < upRun && cfg.upSides(au).includes(s)) return base + (upN - 1 - Math.floor(d / upTr)) * (cfg.stepH(0) - base) / upN;
      if (d < cfg.edgeG.run + upTr && cfg.edgeFlight(au).includes(s)) return Math.max(0, cfg.edgeG.nG - 1 - Math.floor(d / upTr)) * cfg.edgeG.H0 / cfg.edgeG.nG;
    }
    return out ? 0 : base;
  };
  const grp = new THREE.Group();
  grp.position.copy(cfg.origin);
  grp.rotation.y = Math.atan2(cfg.dir.x, cfg.dir.z);
  scene.add(grp); cfg.group = grp;

  // Cuerpo escalonado (perfil extruido a lo largo de la tribuna). minH levanta el piso (p. ej. sobre el túnel)
  const body = (u0, u1, minH = 0) => {
    const wallTop = Math.max(base + (cfg.wall ?? 1), minH + .5);
    const pts = [[0, 0], [0, wallTop], [.35, wallTop], [.35, Math.max(base, minH)], [v0, Math.max(base, minH)]];
    for (let i = 0; i < rows; i++) { const h = Math.max(cfg.stepH(i), minH); pts.push([v0 + i * tread, h], [v0 + (i + 1) * tread, h]); }
    const bh = cfg.backH ?? 1.2;
    if (cfg.openBack) {
      // Losa escalonada sobre la estructura: por debajo sigue la pendiente de las gradas (ver openBack abajo)
      const ob = cfg.openBack;
      pts.push([vEnd + .35, top], [vEnd + .35, top + bh], [vEnd + .7, top + bh], [vEnd + .7, top - ob.t], [vEnd, top - ob.t], [ob.v1, 0]);
    } else pts.push([vEnd + .35, top], [vEnd + .35, top + bh], [vEnd + .7, top + bh], [vEnd + .7, 0]);
    const sh = new THREE.Shape();
    let last = null;
    pts.forEach(([x, y], i) => { if (last && Math.abs(last[0] - x) < 1e-6 && Math.abs(last[1] - y) < 1e-6) return; i ? sh.lineTo(x, y) : sh.moveTo(x, y); last = [x, y]; });
    const geo = new THREE.ExtrudeGeometry(sh, { depth: u1 - u0, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2); geo.translate(u1, 0, 0);
    const m = new THREE.Mesh(geo, cfg.bodyMat || M.concrete);
    m.castShadow = m.receiveShadow = true; m.userData.stand = cfg;
    grp.add(m); pickables.push(m);
  };
  // openBack: la tribuna no es maciza por detrás; las gradas apoyan sobre una estructura de hormigón gris
  // a la vista (vigas inclinadas, columnas y vigas de atado), como se ve desde atrás.
  if (cfg.openBack) {
    const ob = cfg.openBack, slope = riser / tread;
    ob.t = ob.t ?? .6;
    ob.line = v => base + lift + (v - v0) * slope - ob.t;                 // cara de abajo de la losa
    ob.v1 = Math.max(.35, v0 + (ob.t - base - lift) / slope);           // donde la cara de abajo toca el piso
  }
  body(-L / 2, L / 2);
  if (cfg.openBack) {
    const ob = cfg.openBack, mat = ob.mat || M.concrete, parts = [];
    const vA = ob.v1, vB = vEnd, yB = top - ob.t, run = Math.hypot(vB - vA, yB), ang = Math.atan2(yB, vB - vA);
    // revestimiento gris de la cara de abajo de la losa (apenas por debajo, para que no se vea el azul)
    const under = new THREE.BoxGeometry(L, .04, run).rotateX(-ang).translate(0, yB / 2 - .03, (vA + vB) / 2);
    parts.push(under, new THREE.BoxGeometry(L, ob.t + (cfg.backH ?? 1.2) + .02, .04).translate(0, top - ob.t + (ob.t + (cfg.backH ?? 1.2)) / 2, vEnd + .72));
    const n = Math.round(L / (ob.every ?? 6.5)), du = L / n, colV = ob.cols ?? [.45, .75, 1];   // filas de columnas, en fracción del fondo
    for (let i = 0; i <= n; i++) {
      const u = -L / 2 + i * du + (i === 0 ? .3 : i === n ? -.3 : 0);
      // viga inclinada (cremallera) bajo la losa
      parts.push(new THREE.BoxGeometry(.4, .7, run).translate(0, -.35, 0).rotateX(-ang).translate(u, yB / 2 - .03, (vA + vB) / 2));
      for (const f of colV) {
        const v = vA + (vB - vA) * f - (f === 1 ? .3 : 0), h = ob.line(v) - .4;
        if (h < 1.2) continue;
        parts.push(new THREE.BoxGeometry(.45, h, .45).translate(u, h / 2, v));
      }
    }
    // vigas de atado a lo largo de la tribuna, a media altura de cada fila de columnas
    for (const f of colV) {
      const v = vA + (vB - vA) * f - (f === 1 ? .3 : 0), h = ob.line(v) - .4;
      if (h < 1.2) continue;
      parts.push(new THREE.BoxGeometry(L, .4, .3).translate(0, h * .5, v));
      if (h > 7) parts.push(new THREE.BoxGeometry(L, .4, .3).translate(0, h * .25, v), new THREE.BoxGeometry(L, .4, .3).translate(0, h * .75, v));
    }
    const sm = new THREE.Mesh(mergeGeometries(parts.map(x => x.index ? x.toNonIndexed() : x)), mat);
    sm.castShadow = sm.receiveShadow = true; grp.add(sm);
  }

  // Cartel con el nombre sobre el muro del foso
  if (cfg.banner) {
    const bw = Math.min(L * .5, 40);
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(bw, .85), new THREE.MeshStandardMaterial({ map: signTex(cfg.banner, 1536, 64, '#0d2350', '#fff', 44), roughness: .6 }));
    ban.rotation.y = Math.PI; ban.position.set(cfg.bannerU ?? 0, base + (cfg.wall ?? 1) - .5, -.02); grp.add(ban);
  }

  const tmp = new THREE.Object3D(), col = new THREE.Color();
  cfg.cols = Math.floor((L - 1.2) / .5);
  const aisles = cfg.aisles || [];
  if (cfg.kind === 'platea' && cfg.benches) {
    // Bancos corridos entre escaleras
    // Tramos libres entre huecos (escaleras y, en las filas del VIP, el sector vidriado)
    const mkRanges = gaps => {
      const out = []; let a = -L / 2 + .5;
      [...gaps].sort((x, y) => x[0] - y[0]).forEach(([g0, g1]) => { if (g0 > a) out.push([a, g0]); a = Math.max(a, g1); });
      out.push([a, L / 2 - .5]); return out;
    };
    const gaps = aisles.map(au => [au - .8, au + .8]), vip = cfg.vip;
    const rangesAll = mkRanges(gaps), rangesVip = vip ? mkRanges([...gaps, [vip.u0 - .3, vip.u1 + .3]]) : rangesAll;
    const list = [];
    for (let r = 0; r < rows; r++) (vip && r <= vip.r1 ? rangesVip : rangesAll).forEach(([r0, r1]) => {
      const R = r1 - r0, n = Math.max(1, Math.round(R / 3.1)), B = (R - (n - 1) * .2) / n;
      for (let i = 0; i < n; i++) {
        const u = r0 + B / 2 + i * (B + .2);
        if (cfg.skip && (cfg.skip(u - B / 2 + .2, r) || cfg.skip(u + B / 2 - .2, r) || cfg.skip(u, r))) continue;
        list.push([u, r, B / BENCH_L]);
      }
    });
    const slats = new THREE.InstancedMesh(benchGeo.slats, M.benchSlat, list.length);
    const frame = new THREE.InstancedMesh(benchGeo.frame, M.benchFrame, list.length);
    const arms = new THREE.InstancedMesh(benchGeo.arms, M.benchArm, list.length);
    list.forEach(([u, r, s], i) => {
      tmp.position.set(u, cfg.stepH(r), v0 + r * tread + tread * .42); tmp.scale.set(s, 1, 1); tmp.updateMatrix();
      slats.setMatrixAt(i, tmp.matrix); frame.setMatrixAt(i, tmp.matrix); arms.setMatrixAt(i, tmp.matrix);
      // azul oscuro gastado por el sol: algunos bancos más lavados que otros
      col.setHSL(.62, .5 - rnd() * .08, .24 + rnd() * .05, THREE.SRGBColorSpace); slats.setColorAt(i, col);
    });
    tmp.scale.set(1, 1, 1);
    slats.castShadow = true; slats.receiveShadow = true; frame.castShadow = true; arms.castShadow = true;
    slats.userData.stand = frame.userData.stand = arms.userData.stand = cfg;
    grp.add(slats, frame, arms); pickables.push(slats, frame, arms);
    if (vip) {
      // Sector VIP: butacas individuales rebatibles, azul marino
      const { u0, u1, r1 } = vip, sp = .52, n = Math.floor((u1 - u0 - .8) / sp) + 1, uc = (u0 + u1) / 2;
      const vl = [];
      for (let r = 0; r <= r1; r++) for (let k = 0; k < n; k++) {
        const u = uc + (k - (n - 1) / 2) * sp;
        if (cfg.skip && cfg.skip(u, r)) continue;
        vl.push([u, r]);
      }
      const shell = new THREE.InstancedMesh(vipSeatGeo.shell, M.vipSeat, vl.length);
      const legs = new THREE.InstancedMesh(vipSeatGeo.frame, M.benchFrame, vl.length);
      vl.forEach(([u, r], i) => {
        tmp.position.set(u, cfg.stepH(r), v0 + r * tread + tread * .42); tmp.updateMatrix();
        shell.setMatrixAt(i, tmp.matrix); legs.setMatrixAt(i, tmp.matrix);
        col.setHSL(.635, .62, .2 + rnd() * .04, THREE.SRGBColorSpace); shell.setColorAt(i, col);
      });
      shell.castShadow = shell.receiveShadow = true; legs.castShadow = true;
      shell.userData.stand = legs.userData.stand = cfg;
      grp.add(shell, legs); pickables.push(shell, legs);
    }
  } else if (cfg.paintCanvas) {
    // Escalones de cemento pintados, sin asientos: un dibujo (cfg.paintCanvas) se pega como pintura sobre
    // cada contrahuella y cada pisada. En el lienzo, x recorre la tribuna vista desde la cancha (izquierda del
    // espectador = +u) e y las filas (arriba = fila de atrás); la contrahuella de la fila r ocupa de r a r + .72
    // y la pisada el resto, así desde la cancha las letras se leen enteras.
    const W = 8192, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    cfg.paintCanvas(cv.getContext('2d'), W, H);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const pos = [], uv = [], idx = [], a = L / 2;
    const quad = vs => {
      const k = pos.length / 3;
      for (const [u, y, z, t] of vs) { pos.push(u, y, z); uv.push(.5 - u / L, t / rows); }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    for (let r = 0; r < rows; r++) {
      const y0 = cfg.stepH(r - 1), y1 = cfg.stepH(r), z = v0 + r * tread;
      quad([[a, y0, z - .01, r], [-a, y0, z - .01, r], [-a, y1, z - .01, r + .72], [a, y1, z - .01, r + .72]]);
      quad([[a, y1 + .006, z - .01, r + .72], [-a, y1 + .006, z - .01, r + .72], [-a, y1 + .006, z + tread, r + 1], [a, y1 + .006, z + tread, r + 1]]);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    pg.setIndex(idx); pg.computeVertexNormals();
    const pm = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: tex, roughness: .88, side: THREE.DoubleSide }));
    pm.receiveShadow = true; pm.userData.stand = cfg; grp.add(pm); pickables.push(pm);
  } else if (cfg.kind === 'platea') {
    const cols = cfg.cols;
    const mask = cfg.seatMask ? cfg.seatMask(cols, rows) : textMask(cols, rows, cfg.seatText, Math.round(rows * .85), 2);
    const list = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const lat = c / (cols - 1), u = (lat - .5) * (L - 1.2);
      if (cfg.skip && cfg.skip(u, r)) continue;
      list.push([u, r, mask(c, r)]);
    }
    const im = new THREE.InstancedMesh(seatGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .55 }), list.length);
    list.forEach(([u, r, on], i) => {
      tmp.position.set(u, cfg.stepH(r), v0 + r * tread + tread * .48); tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
      col.set(on ? 0xf3f5f8 : 0x1c2f66); if (!on && rnd() < .05) col.set(0x26407e);
      im.setColorAt(i, col);
    });
    im.receiveShadow = true; im.castShadow = false; im.userData.stand = cfg;
    grp.add(im); pickables.push(im);
  } else if (cfg.emblem) {
    // Tribuna pintada de azul con el escudo en blanco: el escudo se dibuja en alta resolución y se pega como
    // pintura sobre cada contrahuella y cada pisada. En el escudo, "t" cuenta filas: la contrahuella de la fila r
    // ocupa de r a r + .72 y la pisada el resto, así visto desde la cancha el dibujo queda continuo.
    const e = cfg.emblem, cy = e.cy ?? rows / 2;
    const tex = new THREE.CanvasTexture(crestCanvas()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const pos = [], uv = [], idx = [];
    const quad = vs => {
      const k = pos.length / 3;
      for (const [u, y, z, t] of vs) { pos.push(u, y, z); uv.push(.5 - u / (2 * e.rx), (t - cy) / (2 * e.ry) + .5); }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const rx = e.rx;
    for (let r = Math.max(0, Math.floor(cy - e.ry)); r <= Math.min(rows - 1, Math.ceil(cy + e.ry)); r++) {
      const y0 = base + r * riser, y1 = y0 + riser, z = v0 + r * tread;
      quad([[rx, y0, z - .02, r], [-rx, y0, z - .02, r], [-rx, y1, z - .02, r + .72], [rx, y1, z - .02, r + .72]]);
      quad([[rx, y1 + .012, z, r + .72], [-rx, y1 + .012, z, r + .72], [-rx, y1 + .012, z + tread, r + 1], [rx, y1 + .012, z + tread, r + 1]]);
    }
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    eg.setIndex(idx); eg.computeVertexNormals();
    const em = new THREE.Mesh(eg, new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, roughness: .85, side: THREE.DoubleSide }));
    em.receiveShadow = true; grp.add(em);
  } else {
    // Escalones con franjas pintadas
    const n = Math.floor(L);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.98, riser * .96, .03), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), n * rows);
    let k = 0;
    // nombre pintado en blanco en el medio de la tribuna
    const nameMask = cfg.stepText ? textMask(n, rows, cfg.stepText, Math.round(rows * .8), 2.4) : null;
    for (let r = 0; r < rows; r++) for (let c = 0; c < n; c++) {
      // la contrahuella va del escalón anterior (o del pasillo) hasta este; con lift la primera es más alta
      const y0 = cfg.stepH(r - 1), y1 = cfg.stepH(r);
      tmp.position.set(c + .5 - L / 2, (y0 + y1) / 2, v0 + r * tread - .016); tmp.scale.set(1, (y1 - y0) / (riser * .96), 1); tmp.updateMatrix();
      im.setMatrixAt(k, tmp.matrix);
      col.set(nameMask && nameMask(c, r) ? 0xffffff : Math.floor(c / 6) % 2 === 0 ? cfg.paint[0] : cfg.paint[1]);
      im.setColorAt(k++, col);
    }
    grp.add(im);
  }
  if (cfg.kind === 'popular' && !cfg.bare) {
    // Barandas antiavalancha
    const railGeo = [];
    for (let r = 4; r < rows - 1; r += 5) {
      const h = cfg.stepH(r) + 1.05, v = v0 + (r + 1) * tread - .08;
      railGeo.push(new THREE.BoxGeometry(L - 2, .06, .06).translate(0, h, v));
      for (let u = -L / 2 + 1; u <= L / 2 - 1; u += 3) railGeo.push(new THREE.BoxGeometry(.06, 1.05, .06).translate(u, h - .52, v));
    }
    if (cfg.barriers) {
      // Paravalanchas cortos y escalonados (tramos de caño con dos patas), como en la Popular Sur
      railGeo.length = 0;
      const { every, seg, gap, mat } = cfg.barriers, H = 1.0;
      for (let r = every - 1, k = 0; r < rows - 2; r += every, k++) {
        const h = cfg.stepH(r), v = v0 + (r + 1) * tread - .1, off = k % 2 ? (seg + gap) / 2 : 0;
        for (let u = -L / 2 + 1.5 + off; u + seg <= L / 2 - 1.5; u += seg + gap) {
          railGeo.push(new THREE.BoxGeometry(seg, .07, .07).translate(u + seg / 2, h + H, v));
          railGeo.push(new THREE.BoxGeometry(seg, .05, .05).translate(u + seg / 2, h + H * .55, v));
          for (const p of [u + .1, u + seg - .1]) railGeo.push(new THREE.BoxGeometry(.07, H, .07).translate(p, h + H / 2, v));
        }
      }
      const rails = new THREE.Mesh(mergeGeometries(railGeo), mat); rails.castShadow = true; grp.add(rails);
    } else if (railGeo.length && !cfg.noBarriers) { const rails = new THREE.Mesh(mergeGeometries(railGeo), cfg.railMat || M.metal); rails.castShadow = true; grp.add(rails); }
    // Alambrado sobre el muro del foso
    const fh = cfg.fenceH ?? 2.6, wt = base + (cfg.wall ?? 1);
    const fc = cfg.fenceCell ?? .9;   // lado del rombo
    const ft = fenceTex.clone(); ft.repeat.set(L / fc, fh / fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.needsUpdate = true;
    const fence = new THREE.Mesh(new THREE.PlaneGeometry(L, fh), new THREE.MeshStandardMaterial({ map: ft, transparent: true, alphaTest: .35, side: THREE.DoubleSide, metalness: .4, roughness: .5 }));
    fence.position.set(0, wt + fh / 2, .17); grp.add(fence);
    const posts = [];
    for (let u = -L / 2; u <= L / 2 + .01; u += 3) posts.push(new THREE.BoxGeometry(.09, fh + .2, .09).translate(u, wt + fh / 2 + .1, .17));
    posts.push(new THREE.BoxGeometry(L, .08, .08).translate(0, wt + fh + .1, .17));
    grp.add(new THREE.Mesh(mergeGeometries(posts), cfg.fencePostMat || M.metal));
  }
  // Escaleras de circulación: medio escalón por fila y barandas verdes
  if (aisles.length) {
    const steps = [], rails = [];
    aisles.forEach(au => {
      let last = 0;
      for (let r = 0; r < rows - 1; r++) {
        if (cfg.skip && cfg.skip(au, r + 1)) break;
        steps.push(new THREE.BoxGeometry(1.4, riser / 2, tread / 2).translate(au, cfg.stepH(r) + riser / 4, v0 + r * tread + tread * .75));
        last = r;
      }
      if (cfg.lift) {
        // Descanso frente a la pasada y tramos laterales de escalones macizos pegados al frente
        const { upN, upTr, upD } = cfg, H = cfg.stepH(0) - base, vc = v0 - upD / 2;
        steps.push(new THREE.BoxGeometry(1.4, H, upD).translate(au, base + H / 2, vc));
        for (const s of cfg.upSides(au)) for (let k = 1; k < upN; k++) {
          const h = k * H / upN, u = au + s * (.7 + (upN - 1 - k) * upTr + upTr / 2);
          steps.push(new THREE.BoxGeometry(upTr, h, upD).translate(u, base + h / 2, vc));
        }
        // En la punta de la tribuna el tramo de ese lado sigue más allá del borde y baja hasta el piso de afuera
        for (const s of cfg.edgeFlight(au)) {
          const { nG, H0 } = cfg.edgeG;
          for (let k = 1; k < nG; k++) {
            const h = k * H0 / nG, u = au + s * (.7 + (nG - 1 - k) * upTr + upTr / 2);
            steps.push(new THREE.BoxGeometry(upTr, h, upD).translate(u, h / 2, vc));
          }
        }
      } else steps.push(new THREE.BoxGeometry(1.4, (cfg.stepH(0) - base) / 2, .5).translate(au, base + (cfg.stepH(0) - base) / 4, v0 - .25));
      if (cfg.lift) {
        // Baranda del lado del foso: recorre los tramos laterales y el frente del descanso
        const vr = v0 - cfg.upD + .05, H0 = cfg.stepH(0), sides = cfg.upSides(au), edge = cfg.edgeFlight(au);
        const ends = [-1, 1].map(s => sides.includes(s) ? au + s * (.7 + cfg.upRun) : edge.includes(s) ? au + s * (.7 + cfg.edgeG.run) : au + s * .7);
        const yEnd = s => (sides.includes(s) ? base : edge.includes(s) ? 0 : H0) + .95;
        const pts = [V(ends[0], yEnd(-1), vr), V(au - .7, H0 + .95, vr), V(au + .7, H0 + .95, vr), V(ends[1], yEnd(1), vr)];
        for (let i = 0; i < 3; i++) if (pts[i].distanceTo(pts[i + 1]) > .01) rails.push(beam(pts[i], pts[i + 1], .03));
        for (const s of edge) { const e = pts[s < 0 ? 0 : 3], m = pts[s < 0 ? 1 : 2]; pts.push(e.clone().lerp(m, 1 / 3), e.clone().lerp(m, 2 / 3)); }
        for (const p of pts) {
          const s = Math.sign(p.x - au), d = Math.abs(p.x - au) - .7;
          const h = edge.includes(s) && d > .01 ? Math.max(1, cfg.edgeG.nG - 1 - Math.floor((d - .05) / cfg.upTr)) * cfg.edgeG.H0 / cfg.edgeG.nG : cfg.upH(p.x + Math.sign(au - p.x) * .05, vr);
          rails.push(new THREE.BoxGeometry(.04, p.y - h, .04).translate(p.x, (p.y + h) / 2, vr)); }
      }
      if (cfg.noRail && cfg.noRail.includes(au)) return;   // escaleras sin baranda
      const rr = Math.min(rows - 1, cfg.railRows ?? 8, last);
      for (const s of [-.78, .78]) {
        const a = cfg.lift ? V(au + s, cfg.stepH(0) + .95, v0 + .1) : V(au + s, base + .95, v0 - .6), b = V(au + s, cfg.stepH(rr) + .95, v0 + rr * tread + tread * .5);
        rails.push(beam(a, b, .03));
        const pv = cfg.lift ? [] : [[v0 - .55, base]];
        for (let r = 2; r <= rr; r += 2) pv.push([v0 + (r - 1) * tread + tread * .75, cfg.stepH(r - 1)]);
        for (const [v, h] of pv) { const y = lerp(a.y, b.y, (v - a.z) / (b.z - a.z)); rails.push(new THREE.BoxGeometry(.04, y - h, .04).translate(au + s, (y + h) / 2, v)); }
      }
    });
    grp.add(new THREE.Mesh(mergeGeometries(steps), cfg.aisleMat || M.aisle));
    if (rails.length) { const rm = new THREE.Mesh(mergeGeometries(rails), M.mint); rm.castShadow = true; grp.add(rm); }
  }
  if (lift) {
    // Baranda de caño sobre el borde de la primera fila, del lado del foso (cortada en las escaleritas
    // y en el frente del VIP, que tiene blindex). No corta el paso a lo largo de la fila.
    const cuts = [...aisles.map(au => [au - .7, au + .7]), ...(cfg.vip ? [[cfg.vip.u0 - .05, cfg.vip.u1 + .05]] : [])].sort((x, y) => x[0] - y[0]);
    const rg = [], h0 = cfg.stepH(0), v = v0 + .06, H = .95;
    let a = -L / 2 + .1;
    const run = (p, q) => {
      if (q - p < .3) return;
      rg.push(beam(V(p, h0 + H, v), V(q, h0 + H, v), .03), beam(V(p, h0 + .5, v), V(q, h0 + .5, v), .02));
      const n = Math.max(1, Math.round((q - p) / 2));
      for (let i = 0; i <= n; i++) rg.push(new THREE.BoxGeometry(.045, H, .045).translate(p + (q - p) * i / n, h0 + H / 2, v));
    };
    for (const [c0, c1] of cuts) { run(a, c0); a = Math.max(a, c1); }
    run(a, L / 2 - .1);
    const rm = new THREE.Mesh(mergeGeometries(rg), M.mint); rm.castShadow = true; grp.add(rm);
  }
  grp.updateMatrixWorld(true);
  cfg.labelPos = grp.localToWorld(new THREE.Vector3(cfg.labelU ?? 0, top + 4, vEnd * .55));   // labelU corre el cartel a lo largo
  if (cfg.extra) cfg.extra(cfg, grp);
  stands.push(cfg);
  return cfg;
}
function beam(a, b, r) {
  const d = b.clone().sub(a), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, 6); g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate(a.x, a.y, a.z); return g;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export { V, beam, buildStand, crestCanvas, crestRingsCanvas, crestThinCanvas, pickables, scoreboardCanvas, signTex, stands, vipGlass };
