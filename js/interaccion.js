import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { $, camera, canvas, clamp, lerp, renderer, scene, viewer } from './nucleo.js';
import { sky } from './cielo.js';
import { grounds } from './entorno.js';
import { pitch } from './cancha.js';
import { V, pickables, stands } from './tribunas.js';
import { OESTE } from './oeste.js';
import { ESTE, waveFlag } from './este.js';
import { LINKS, areaName, floorAt, inPlayon, inZones, underground } from './tunel.js';
import { setTime } from './hora.js';

// ---------- Controles de cámara ----------
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: .08, minDistance: 45, maxDistance: 1000, maxPolarAngle: 1.42, enabled: false });
controls.target.set(0, 4, 0);
const OV = { pos: V(118, 92, 132), target: V(0, 4, 0) };

let mode = 'intro';           // overview | stand | field | moving
let cur = null;               // tribuna actual
const fp = { yaw: 0, pitch: 0, seated: true, row: 0, lat: .5, y: 0 };
let tween = null;
const keys = {};
let showLabels = true;

const lookQuat = (eye, target) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, V(0, 1, 0)));
const ypQuat = (y, p) => new THREE.Quaternion().setFromEuler(new THREE.Euler(p, y, 0, 'YXZ'));
function flyTo(pos, quat, dur, done, fov) {
  tween = { t0: performance.now(), dur, p0: camera.position.clone(), q0: camera.quaternion.clone(), p1: pos, q1: quat, f0: camera.fov, f1: fov ?? camera.fov, done };
}

function standLocal(st, row, lat) {
  const u = (lat - .5) * (st.L - 1.2);
  const v = st.v0 + row * st.tread + st.tread * .55;
  return { u, v };
}
function fixSpot(st, row, lat) {
  row = clamp(Math.round(row), 0, st.rows - 1); lat = clamp(lat, 0, 1);
  if (st.skip) {
    const { u } = standLocal(st, row, lat);
    if (st.skip(u, row)) {
      let best = row;
      for (let d = 1; d < st.rows; d++) {
        if (row - d >= 0 && !st.skip(u, row - d)) { best = row - d; break; }
        if (row + d < st.rows && !st.skip(u, row + d)) { best = row + d; break; }
      }
      row = best;
    }
  }
  return [row, lat];
}
function seatWorld(st, row, lat) {
  const { u, v } = standLocal(st, row, lat);
  const eye = st.kind === 'platea' ? 1.12 : 1.6;
  return st.group.localToWorld(V(u, st.stepH(row) + eye, v));
}
function lookFromSeat(p) {
  const t = V(clamp(p.x, -32, 32) * .45, 0, clamp(p.z, -46, 46) * .45);
  const d = t.sub(p);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) * .8 };
}

function goOverview(dur = 1500) {
  mode = 'moving'; cur = null; controls.enabled = false;
  flyTo(OV.pos.clone(), lookQuat(OV.pos, OV.target), dur, () => {
    mode = 'overview'; controls.target.copy(OV.target); controls.enabled = true; controls.update();
  }, 45);
  ui();
}
function goStand(st, row, lat, dur = 1500) {
  [row, lat] = fixSpot(st, row ?? st.def[0], lat ?? st.def[1]);
  if (mode === 'overview') saveOverview();
  const p = seatWorld(st, row, lat), lk = lookFromSeat(p);
  Object.assign(fp, { row, lat, yaw: lk.yaw, pitch: lk.pitch, seated: true, y: p.y });
  cur = st; controls.enabled = false;
  if (dur === 0) { tween = null; camera.fov = 62; camera.updateProjectionMatrix(); camera.position.copy(p); camera.rotation.set(fp.pitch, fp.yaw, 0); mode = 'stand'; ui(); return; }
  mode = 'moving';
  flyTo(p, ypQuat(fp.yaw, fp.pitch), dur, () => { mode = 'stand'; camera.rotation.set(fp.pitch, fp.yaw, 0); }, 62);
  ui();
}
function goField() {
  if (mode === 'overview') saveOverview();
  cur = null; controls.enabled = false; mode = 'moving';
  const p = V(-27, 1.7, 0);
  Object.assign(fp, { yaw: -Math.PI / 2, pitch: -.04, y: 1.7 });
  flyTo(p, ypQuat(fp.yaw, fp.pitch), 1600, () => { mode = 'field'; camera.rotation.set(fp.pitch, fp.yaw, 0); ui(); }, 66);
  ui('field');
}
function saveOverview() { OV.pos.copy(camera.position); OV.target.copy(controls.target); }

// ---------- Interfaz ----------
const list = $('list');
const items = [];
function addItem(key, title, sub, cls, onClick, icon) {
  const b = document.createElement('button'); b.className = 'item ' + (cls || ''); b.type = 'button';
  b.innerHTML = `<span class="ic" style="${icon || ''}"></span><span><strong>${title}</strong>${sub ? `<small>${sub}</small>` : ''}</span><span class="go">↗</span>`;
  b.addEventListener('click', onClick); list.appendChild(b); items.push([key, b]);
}
addItem('overview', 'Vista general', '', '', () => goOverview(), 'background:#0d2350');
addItem('field', 'Ir al campo de juego', '', 'field', () => goField(), 'background:#4a9a44;border-radius:50%');
addItem('playon', 'Playón e ingreso', 'Desde la calle a la Platea Oeste', '', () => goPlayon(), 'background:#a9a69f;border-radius:3px');
stands.forEach(st => addItem(st.id, st.name, st.sub, '', () => goStand(st), st.kind === 'platea' ? 'background:#1d4ea8' : 'background:#9fb2d6;border-radius:4px 9px 9px 4px'));

const labelsEl = $('labels');
stands.forEach(st => {
  const b = document.createElement('button'); b.className = 'lbl'; b.textContent = st.short;
  b.setAttribute('aria-label', 'Ver la cancha desde ' + st.name);
  b.addEventListener('click', () => goStand(st)); labelsEl.appendChild(b); st.labelEl = b;
});

const HINTS = {
  overview: 'Tocá cualquier lugar (una butaca, la cancha, el playón) para ir ahí · Arrastrá para girar',
  platea: 'WASD o flechas · Shift para correr · Arrastrá para mirar · Tocá una butaca para sentarte',
  popular: 'WASD o flechas · Shift para correr · Arrastrá para mirar · Tocá un escalón para pararte ahí',
  field: 'WASD o flechas · Shift para correr · Arrastrá para mirar · La boca del túnel está junto a la banda oeste, entre los bancos de suplentes',
};
function ui(force) {
  const m = force || (mode === 'moving' ? (cur ? 'stand' : 'overview') : mode);
  const key = m === 'stand' && cur ? cur.id : m;
  items.forEach(([k, b]) => b.classList.toggle('on', k === key));
  $('pointPanel').hidden = !(m === 'stand' && cur);
  $('sideHint').textContent = m === 'stand' ? 'Usá el mapa, los controles o tocá un lugar de la tribuna para moverte.' : m === 'field' ? 'Caminá por la cancha o entrá por el túnel a los vestuarios.' : 'Elegí la cancha o una tribuna.';
  $('hint').textContent = m === 'stand' && cur ? HINTS[cur.kind] : HINTS[m] || HINTS.overview;
  if (m === 'stand' && cur) {
    $('rowR').max = cur.rows; $('rowR').value = fp.row + 1; $('latR').value = Math.round(fp.lat * 1000);
    $('rowInfo').textContent = `${cur.kind === 'platea' ? 'Fila' : 'Escalón'} ${fp.row + 1}/${cur.rows}`;
    drawMini();
  }
  badge(m);
}
function spotText() {
  if (!cur) return '';
  if (fp.row < 0) return 'Pasillo del foso';
  if (cur.kind === 'platea' && !cur.steps) {
    const vp = cur.vip, u = (fp.lat - .5) * (cur.L - 1.2), inVip = vp && fp.row <= vp.r1 && u > vp.u0 && u < vp.u1;
    return `${inVip ? 'Sector VIP · ' : ''}Fila ${fp.row + 1} · ${inVip ? 'Butaca' : 'Asiento'} ${Math.round(fp.lat * (cur.cols - 1)) + 1}`;
  }
  const side = fp.lat < .33 ? 'sector izquierdo' : fp.lat > .67 ? 'sector derecho' : 'sector central';
  return `Escalón ${fp.row + 1} · ${side}`;
}
function badge(m) {
  let t = 'Vista general', s = '';
  if (m === 'stand' && cur) { t = cur.name.replace(/«|»/g, ''); s = spotText() + (fp.seated ? '' : ' · caminando'); }
  else if (m === 'field') {
    const inT = camera.position.y < 1.2, inP = inPlayon(camera.position.x, camera.position.z) || camera.position.x < -73;
    const an = areaName(camera.position.x, camera.position.z);
    t = inT ? 'Túnel y vestuarios' : inP ? 'Playón' : an ? an[0] : 'Campo de juego';
    s = inT ? 'Debajo de la Platea Oeste' : inP ? 'Ingreso a la Platea Oeste y a los vestuarios' : an ? an[1] : '100 × 70 m';
  }
  $('badgeTitle').textContent = t; $('badgeSub').textContent = s;
}

// Minimapa de la tribuna
const mini = $('mini'), mg = mini.getContext('2d');
const MX0 = 26, MX1 = 514, MY0 = 16, MY1 = 186;
function drawMini() {
  if (!cur) return;
  const w = mini.width, h = mini.height, st = cur;
  mg.fillStyle = '#13295a'; mg.fillRect(0, 0, w, h);
  const rh = (MY1 - MY0) / st.rows;
  for (let r = 0; r < st.rows; r++) {
    const y = MY1 - (r + 1) * rh;
    mg.fillStyle = r % 2 ? '#2d5bb4' : '#3466c2';
    if (st.kind === 'popular') mg.fillStyle = st.mapCol ? st.mapCol[r % 2] : r % 2 ? '#56627c' : '#616e8a';
    mg.fillRect(MX0, y + 1, MX1 - MX0, rh - 2);
  }
  if (st.vip) {
    const ux = u => MX0 + (u / (st.L - 1.2) + .5) * (MX1 - MX0), y0 = MY1 - (st.vip.r1 + 1) * rh;
    mg.fillStyle = '#1c2f73'; mg.fillRect(ux(st.vip.u0), y0, ux(st.vip.u1) - ux(st.vip.u0), MY1 - y0);
    mg.fillStyle = '#bfe3ef'; mg.fillRect(ux(st.vip.u0) - 1, y0, 2, MY1 - y0); mg.fillRect(ux(st.vip.u1) - 1, y0, 2, MY1 - y0);
  }
  if (st.skip) {
    // sectores sin lugares (palcos, cabinas, túnel)
    const N = 160, cw = (MX1 - MX0) / N;
    mg.fillStyle = '#0b1d42';
    for (let r = 0; r < st.rows; r++) for (let c = 0; c < N; c++) {
      const u = ((c + .5) / N - .5) * (st.L - 1.2);
      if (st.skip(u, r)) mg.fillRect(MX0 + c * cw, MY1 - (r + 1) * rh, cw + .5, rh);
    }
  }
  if (st.id === 'oeste') {
    const ux = u => MX0 + (u / (st.L - 1.2) + .5) * (MX1 - MX0);
    const rr = Math.floor((st.v0 + 18 * st.tread - 6.5 - st.v0) / st.tread);
    const [p0, p1] = st.palco;
    mg.fillStyle = 'rgba(160,110,80,.28)'; mg.fillRect(ux(p0 - 1), MY0, ux(p1 + 1) - ux(p0 - 1), MY1 - rr * rh - MY0);
    mg.fillStyle = '#c9d6ef'; mg.font = '600 15px Inter'; mg.textAlign = 'center';
    mg.fillText('Palcos', ux((p0 + p1) / 2), MY0 + 16); mg.fillText('Palcos', ux(st.cabin), MY0 + 16);
    mg.fillText('VIP', ux(0), MY1 - (st.vip.r1 - 1) * rh);
  }
  mg.fillStyle = '#3f8a3a'; mg.fillRect(MX0, MY1 + 8, MX1 - MX0, 30);
  mg.fillStyle = '#e8f0e4'; mg.font = '600 15px Inter'; mg.textAlign = 'center'; mg.fillText('Cancha', w / 2, MY1 + 28);
  if (fp.row >= 0) {
    const x = MX0 + fp.lat * (MX1 - MX0), y = MY1 - (fp.row + .5) * rh;
    mg.fillStyle = 'rgba(242,194,48,.35)'; mg.beginPath(); mg.arc(x, y, 14, 0, 7); mg.fill();
    mg.fillStyle = '#f2c230'; mg.strokeStyle = '#0b1d42'; mg.lineWidth = 2.5; mg.beginPath(); mg.arc(x, y, 7, 0, 7); mg.fill(); mg.stroke();
  }
}
function miniPick(e) {
  if (!cur) return;
  const r = mini.getBoundingClientRect();
  const x = (e.clientX - r.left) * mini.width / r.width, y = (e.clientY - r.top) * mini.height / r.height;
  const lat = (x - MX0) / (MX1 - MX0), row = Math.floor((MY1 - y) / (MY1 - MY0) * cur.rows);
  goStand(cur, clamp(row, 0, cur.rows - 1), lat, 0);
}
let miniDrag = false;
mini.addEventListener('pointerdown', e => { miniDrag = true; mini.setPointerCapture(e.pointerId); miniPick(e); });
mini.addEventListener('pointermove', e => { if (miniDrag) miniPick(e); });
mini.addEventListener('pointerup', () => miniDrag = false);
$('rowR').addEventListener('input', e => cur && goStand(cur, +e.target.value - 1, fp.lat, 0));
$('latR').addEventListener('input', e => cur && goStand(cur, fp.row < 0 ? 0 : fp.row, +e.target.value / 1000, 0));

// Botones de cámara
$('bLabels').addEventListener('click', e => { showLabels = !showLabels; e.currentTarget.setAttribute('aria-pressed', String(!showLabels)); e.currentTarget.title = showLabels ? 'Ocultar nombres' : 'Mostrar nombres'; });
let zoomPush = 1;   // cuánto se siguió alejando con la cámara ya abierta al máximo
function zoom(k) {
  if (mode === 'overview') {
    const off = camera.position.clone().sub(controls.target);
    off.setLength(clamp(off.length() * k, controls.minDistance, controls.maxDistance));
    camera.position.copy(controls.target).add(off);
  } else if (mode === 'stand' || mode === 'field') {
    // de teleobjetivo (18°) a gran angular (100°): alejar abre bastante más que la vista normal (62°).
    // Si ya está abierta del todo y se sigue alejando, se vuelve volando a la vista general (donde se la dejó).
    if (k > 1 && camera.fov >= 99.9) {
      zoomPush *= k;
      if (zoomPush > 1.2) { zoomPush = 1; drag = null; goOverview(1200); }
      return;
    }
    zoomPush = 1;
    camera.fov = clamp(camera.fov * k, 18, 100); camera.updateProjectionMatrix();
  }
}
$('bIn').addEventListener('click', () => zoom(.8));
$('bOut').addEventListener('click', () => zoom(1.25));
$('bReset').addEventListener('click', () => {
  if (mode === 'stand') { camera.fov = 62; camera.updateProjectionMatrix(); goStand(cur, fp.row < 0 ? 0 : fp.row, fp.lat, 500); }
  else if (mode === 'field') { camera.fov = 66; camera.updateProjectionMatrix(); fp.pitch = -.04; }
  else { OV.pos.set(118, 92, 132); OV.target.set(0, 4, 0); goOverview(1000); }
});

// Hora
$('tRange').addEventListener('input', e => setTime(+e.target.value));
$('tTime').addEventListener('change', e => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) setTime(h * 60 + (m || 0)); });
document.querySelectorAll('.pre button').forEach(b => b.addEventListener('click', () => animTime(+b.dataset.t)));
let timeAnim = null;
function animTime(to) { timeAnim = { from: +$('tRange').value, to, t0: performance.now() }; }

// ---------- Puntero: arrastrar para mirar, tocar para elegir ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let drag = null, hoverT = 0;
function pick(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([...pickables, pitch, ...grounds], false);
  return hits[0] || null;
}
// Lo tocado: una tribuna (con su lugar exacto) o un piso por el que se puede caminar
function walkTarget(h) {
  if (!h) return null;
  const st = h.object.userData.stand;
  if (st) return { st };
  const p = h.point;
  return inZones(p.x, p.z) && !underground(p.x, p.z) ? { p } : null;
}
// Ir al lugar tocado de una tribuna: la fila y el lugar exactos; en la Oeste, también el pasillo del foso
function goSpot(st, point, dur) {
  const loc = st.group.worldToLocal(point.clone());
  const row = Math.floor((loc.z - st.v0) / st.tread), lat = loc.x / (st.L - 1.2) + .5;
  if (row < 0 && st.lift) return goFoso(st, clamp(loc.x, -st.L / 2 + .7, st.L / 2 - .7), clamp(loc.z, .8, st.v0 - st.upD - .1), dur);
  goStand(st, clamp(row, 0, st.rows - 1), clamp(lat, 0, 1), dur);
}
function goFoso(st, u, v, dur = 1200) {
  if (mode === 'overview') saveOverview();
  const y = st.upH(u, v) + 1.6, w = st.group.localToWorld(V(u, y, v)), lk = lookFromSeat(w);
  cur = st; controls.enabled = false;
  Object.assign(fp, { row: -1, lat: clamp(u / (st.L - 1.2) + .5, 0, 1), seated: false, y, yaw: lk.yaw, pitch: lk.pitch });
  mode = 'moving';
  flyTo(w, ypQuat(fp.yaw, fp.pitch), dur, () => { mode = 'stand'; camera.rotation.set(fp.pitch, fp.yaw, 0); ui(); }, 62);
  ui('stand');
}
// Caminar (volando) hasta un punto del piso: la cancha, el perímetro o el playón
function goWalk(p) {
  if (mode === 'overview') saveOverview();
  const to = V(p.x, floorAt(p.x, p.z) + 1.7, p.z), d = to.clone().sub(camera.position); d.y = 0;
  const yaw = d.length() > .5 ? Math.atan2(-d.x, -d.z) : fp.yaw;
  const dur = clamp(camera.position.distanceTo(to) * 18, 500, 1600);
  cur = null; controls.enabled = false; mode = 'moving';
  Object.assign(fp, { yaw, pitch: -.04, y: to.y });
  flyTo(to, ypQuat(fp.yaw, fp.pitch), dur, () => { mode = 'field'; camera.rotation.set(fp.pitch, fp.yaw, 0); ui(); }, 66);
  ui('field');
}
// Pellizco con dos dedos: en la tribuna y en la cancha acerca o aleja la vista (como la ruedita);
// en la vista general lo maneja OrbitControls. Mientras hay dos dedos no se gira ni cuenta como toque.
const touches = new Map();
let pinch = null;
const pinchDist = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', e => {
  canvas.focus();
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) { pinch = { d: pinchDist() }; if (drag) drag.moved = true; return; }
  if (touches.size > 2) return;
  drag = { x: e.clientX, y: e.clientY, moved: false, yaw: fp.yaw, pitch: fp.pitch };
  if (mode === 'stand' || mode === 'field') canvas.setPointerCapture(e.pointerId);
});
const endTouch = e => {
  touches.delete(e.pointerId);
  if (touches.size < 2 && pinch) {
    pinch = null;
    // el dedo que queda sigue girando desde donde está, sin saltar
    const [rest] = touches.values();
    drag = rest ? { x: rest.x, y: rest.y, moved: true, yaw: fp.yaw, pitch: fp.pitch } : null;
  }
};
canvas.addEventListener('pointercancel', e => { endTouch(e); if (!touches.size) drag = null; });
canvas.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch) {
    const d = pinchDist();
    if (d > 10 && (mode === 'stand' || mode === 'field')) zoom(pinch.d / d);   // separar los dedos acerca
    pinch.d = d;
    return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if ((mode === 'stand' || mode === 'field') && drag.moved) {
      const k = camera.fov / 62 * .0042;
      fp.yaw = drag.yaw + dx * k; fp.pitch = clamp(drag.pitch + dy * k, -1.35, 1.35);
      camera.rotation.set(fp.pitch, fp.yaw, 0);
    }
    return;
  }
  const now = performance.now(); if (now - hoverT < 60) return; hoverT = now;
  if (mode === 'overview' || mode === 'stand' || mode === 'field') {
    const h = pick(e), t = walkTarget(h), st = t && t.st;
    canvas.classList.toggle('pick', !!t);
    if (mode === 'overview') $('hint').textContent = st ? `${st.name.replace(/«|»/g, '')} · tocá para ir a ese lugar` : t ? (inPlayon(t.p.x, t.p.z) ? 'Playón' : (areaName(t.p.x, t.p.z) || ['Campo de juego'])[0]) + ' · tocá para ir ahí' : HINTS.overview;
  }
});
canvas.addEventListener('pointerup', e => {
  const wasPinch = touches.size >= 2 || pinch;
  endTouch(e);
  if (wasPinch || touches.size) return;
  const d = drag; drag = null;
  if (!d || d.moved) return;
  // Tocar cualquier lugar lleva ahí: una butaca o escalón de cualquier tribuna, el foso, la cancha o el playón
  if (!['overview', 'stand', 'field'].includes(mode)) return;
  const h = pick(e), t = walkTarget(h); if (!t) return;
  if (t.st) goSpot(t.st, h.point, t.st === cur ? 650 : 1400);
  else goWalk(t.p);
});
// Ruedita: hacia atrás aleja, hacia adelante acerca (proporcional, así el touchpad también va suave).
// En la vista general la maneja OrbitControls.
canvas.addEventListener('wheel', e => {
  if (mode !== 'stand' && mode !== 'field') return;
  e.preventDefault();
  const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  zoom(Math.exp(clamp(dy, -200, 200) * .0012));
}, { passive: false });

let viewerHot = false;
viewer.addEventListener('pointerenter', () => viewerHot = true);
viewer.addEventListener('pointerleave', () => viewerHot = false);
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (!viewerHot && document.activeElement !== canvas) return;
  keys[e.code] = true;
  if (/Arrow|Space/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// En el celular el texto de ayuda de abajo ocupa lugar: se va apenas la persona toca la vista
if (matchMedia('(pointer:coarse),(max-width:900px)').matches) {
  const hideHint = () => { $('hint').parentElement.classList.add('gone'); canvas.removeEventListener('pointerdown', hideHint); $('stick').removeEventListener('pointerdown', hideHint); };
  canvas.addEventListener('pointerdown', hideHint); $('stick').addEventListener('pointerdown', hideHint);
}
// Joystick táctil: arrastrar desde el centro mueve en esa dirección; llegando al borde se corre
{
  const st = $('stick'), knob = st.firstElementChild, R = 34;
  let pid = null;
  const set = (dx, dy) => {
    const m = Math.hypot(dx, dy), k = m > R ? R / m : 1; dx *= k; dy *= k;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    const T = .3 * R;
    keys.KeyW = dy < -T; keys.KeyS = dy > T; keys.KeyA = dx < -T; keys.KeyD = dx > T;
    const run = Math.min(m, R) > R * .92; keys.ShiftLeft = run; st.classList.toggle('run', run);
  };
  const move = e => { const r = st.getBoundingClientRect(); set(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); };
  st.addEventListener('pointerdown', e => { e.preventDefault(); pid = e.pointerId; st.setPointerCapture(pid); move(e); });
  st.addEventListener('pointermove', e => { if (e.pointerId === pid) move(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) st.addEventListener(ev, e => { if (e.pointerId === pid) { pid = null; set(0, 0); } });
  st.addEventListener('contextmenu', e => e.preventDefault());
}
// ---------- Movimiento en primera persona ----------
function walk(dt) {
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (!f && !r) return false;
  const sp = (keys.ShiftLeft || keys.ShiftRight ? 9 : 3.8) * dt / Math.hypot(f, r);
  const fx = -Math.sin(fp.yaw), fz = -Math.cos(fp.yaw), rx = Math.cos(fp.yaw), rz = -Math.sin(fp.yaw);
  return { dx: (fx * f + rx * r) * sp, dz: (fz * f + rz * r) * sp };
}
function moveField(dt) {
  const m = walk(dt), p = camera.position;
  if (!m) { p.y = lerp(p.y, floorAt(p.x, p.z) + 1.7, 1 - Math.exp(-dt * 14)); return; }
  // solo se entra o sale de abajo por la escalera de la boca, no por los costados del hueco
  const ok = (x, z) => inZones(x, z) && (underground(p.x, p.z) === underground(x, z) || (Math.abs(p.z) < 1.7 && Math.abs(z) < 1.7));
  if (ok(p.x + m.dx, p.z + m.dz)) { p.x += m.dx; p.z += m.dz; }
  else if (ok(p.x + m.dx, p.z)) p.x += m.dx;
  else if (ok(p.x, p.z + m.dz)) p.z += m.dz;
  // Del playón: subir al foso de la Platea Oeste o entrar a los vestuarios por la puerta de la tribuna;
  // del vestuario local: salir al playón por esa misma puerta
  const L = LINKS;
  // al pisar los escalones de la punta de la Oeste se pasa al modo tribuna, en el mismo lugar
  if (inPlayon(p.x, p.z) && p.x > L.escN.x0 && p.x < L.fosoN.x1 && OESTE.upH(...uvOeste(p)) > .001) return enterFosoFromPlayon(...uvOeste(p));
  if (m.dz > 0 && p.z >= L.vest.zOut - .05 && p.x > L.vest.x0 && p.x < L.vest.x1) { p.set(L.vest.x, floorAt(L.vest.x, L.vest.zIn + .6) + 1.7, L.vest.zIn + .6); fp.yaw = Math.PI; camera.rotation.set(fp.pitch, fp.yaw, 0); }
  else if (m.dz < 0 && underground(p.x, p.z) && p.z <= L.vest.zIn + .05 && p.x > L.vest.x0 && p.x < L.vest.x1) { p.set(L.vest.x, 1.7, L.vest.zOut - .6); fp.yaw = 0; camera.rotation.set(fp.pitch, fp.yaw, 0); }
  p.y = lerp(p.y, floorAt(p.x, p.z) + 1.7, 1 - Math.exp(-dt * 14));
  badge('field');
}
const uvOeste = p => { const l = OESTE.group.worldToLocal(V(p.x, 0, p.z)); return [l.x, l.z]; };
// El pasillo del foso de la Oeste se recorre en modo tribuna; el playón, en modo campo.
// El paso entre los dos conserva el lugar, la dirección de la vista y sube de altura de a poco.
function enterFosoFromPlayon(u = -OESTE.L / 2 + .7, v = 1.5) {
  const st = OESTE, w = st.group.localToWorld(V(u, 0, v));
  tween = null; cur = st; mode = 'stand'; controls.enabled = false;
  Object.assign(fp, { row: -1, lat: clamp(u / (st.L - 1.2) + .5, 0, 1), seated: false, y: st.upH(u, v) + 1.6 });
  camera.position.x = w.x; camera.position.z = w.z;
  camera.rotation.set(fp.pitch, fp.yaw, 0); ui();
}
function goPlayon(p = V(-70, 1.7, -30), yaw = -Math.PI / 2, dur = 1600) {
  if (mode === 'overview') saveOverview();
  const pitch0 = fp.pitch;
  cur = null; controls.enabled = false;
  Object.assign(fp, { yaw, pitch: -.04, y: 1.7 });
  if (!dur) { tween = null; mode = 'field'; fp.pitch = pitch0; camera.position.copy(p); camera.rotation.set(fp.pitch, fp.yaw, 0); ui(); return; }
  mode = 'moving';
  flyTo(p, ypQuat(fp.yaw, fp.pitch), dur, () => { mode = 'field'; camera.rotation.set(fp.pitch, fp.yaw, 0); ui(); }, 66);
  ui('field');
}
function moveStand(dt) {
  const st = cur, m = walk(dt);
  if (m) {
    fp.seated = false;
    const loc = st.group.worldToLocal(camera.position.clone().add(V(m.dx, 0, m.dz)));
    // Por la punta norte del pasillo del foso se baja caminando al playón: por los escalones de adelante
    // o, desde el descanso de la escalera norte, por la escalerita de atrás. Al llegar al piso se sigue en el playón.
    const outside = st.edgeStairs && loc.z < st.v0 && loc.x < -st.L / 2 + .6;
    if (outside && st.upH(loc.x, loc.z) <= .001) {
      const w = st.group.localToWorld(V(loc.x, 0, loc.z));
      return goPlayon(V(w.x, camera.position.y, w.z), fp.yaw, 0);
    }
    loc.x = clamp(loc.x, outside ? st.outMin : -st.L / 2 + .6, st.L / 2 - .6);
    loc.z = clamp(loc.z, .7, outside ? st.v0 - .15 : st.vEnd - .25);
    let row = clamp(Math.floor((loc.z - st.v0) / st.tread), -1, st.rows - 1);
    if (st.skip && row >= 0 && st.skip(loc.x, row)) return;   // no atravesar el palco
    if (st.vip && row >= 0 && row <= st.vip.r1) {              // ni el blindex del VIP
      const px = st.group.worldToLocal(camera.position.clone()).x;
      if ([st.vip.u0, st.vip.u1].some(b => (px < b) !== (loc.x < b))) return;
    }
    // con la tribuna elevada, del pasillo a la primera fila solo se sube por las escaleritas
    const onStair = st.lift && (st.aisles || []).some(au => Math.abs(loc.x - au) < .65) && loc.x >= -st.L / 2 + .6;
    if (st.lift && !onStair && (fp.row < 0) !== (row < 0) && fp.row !== undefined) return;
    fp.row = row; fp.lat = clamp(loc.x / (st.L - 1.2) + .5, 0, 1);
    const ground = row < 0 && st.lift ? st.upH(loc.x, loc.z) : st.stepH(row);
    const w = st.group.localToWorld(V(loc.x, 0, loc.z));
    camera.position.x = w.x; camera.position.z = w.z;
    fp.y = ground + 1.6;
    { $('rowR').value = Math.max(1, row + 1); $('latR').value = Math.round(fp.lat * 1000); $('rowInfo').textContent = row < 0 ? 'Pasillo' : `${st.kind === 'platea' ? 'Fila' : 'Escalón'} ${row + 1}/${st.rows}`; drawMini(); badge('stand'); }
  }
  camera.position.y = lerp(camera.position.y, fp.y, 1 - Math.exp(-dt * 14));
}
function orbitKeys(dt) {
  const a = (keys.ArrowLeft || keys.KeyA ? 1 : 0) - (keys.ArrowRight || keys.KeyD ? 1 : 0);
  const p = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
  if (!a && !p) return;
  const off = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(off);
  s.theta += a * 1.1 * dt; s.phi = clamp(s.phi - p * .8 * dt, .2, controls.maxPolarAngle);
  off.setFromSpherical(s); camera.position.copy(controls.target).add(off);
}

// ---------- Etiquetas ----------
const pv = new THREE.Vector3();
function updateLabels() {
  const vis = showLabels && mode === 'overview';
  const w = viewer.clientWidth, h = viewer.clientHeight;
  stands.forEach(st => {
    pv.copy(st.labelPos).project(camera);
    const on = vis && pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05;
    st.labelEl.style.display = on ? '' : 'none';
    if (on) st.labelEl.style.transform = `translate(${(pv.x * .5 + .5) * w}px, ${(-pv.y * .5 + .5) * h}px) translate(-50%,-100%)`;
    st.labelEl.style.left = st.labelEl.style.top = '0';
  });
}

// ---------- Bucle ----------
function resize() {
  const w = viewer.clientWidth, h = viewer.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewer); resize();

const clock = new THREE.Clock();
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function loop() {
  const dt = Math.min(clock.getDelta(), .05);
  if (timeAnim) {
    const t = Math.min(1, (performance.now() - timeAnim.t0) / 1400);
    let d = timeAnim.to - timeAnim.from; if (Math.abs(d) > 720) d -= Math.sign(d) * 1440;
    setTime((timeAnim.from + d * ease(t) + 1440) % 1440);
    if (t >= 1) timeAnim = null;
  }
  if (tween) {
    const t = Math.min(1, (performance.now() - tween.t0) / tween.dur), k = ease(t);
    camera.position.lerpVectors(tween.p0, tween.p1, k);
    // arco suave para que la cámara no atraviese las tribunas
    camera.position.y += Math.sin(Math.PI * k) * Math.min(40, tween.p0.distanceTo(tween.p1) * .25);
    camera.quaternion.slerpQuaternions(tween.q0, tween.q1, k);
    camera.fov = lerp(tween.f0, tween.f1, k); camera.updateProjectionMatrix();
    if (t >= 1) { const d = tween.done; tween = null; d && d(); ui(); }
  } else if (mode === 'overview') { orbitKeys(dt); controls.update(); }
  else if (mode === 'field') moveField(dt);
  else if (mode === 'stand') moveStand(dt);
  sky.position.copy(camera.position);
  if (ESTE.flag) waveFlag(ESTE.flag, clock.elapsedTime);
  // Precisión de profundidad: con el plano cercano en 0,1 y lejano en 7000 m, las capas casi pegadas
  // (pisos, líneas, muros, vidrios) titilaban de lejos. Cuanto más alto está la cámara, más lejos va el plano cercano.
  const nearWanted = clamp(camera.position.y * .04, .1, 4);
  if (Math.abs(nearWanted - camera.near) > .02) { camera.near = nearWanted; camera.updateProjectionMatrix(); }
  updateLabels();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// Arranque: hora local de Mendoza y vuelo de entrada
const now = new Date();
const mdz = new Date(now.toLocaleString('en-US', { timeZone: 'America/Argentina/Mendoza' }));
setTime(mdz.getHours() * 60 + mdz.getMinutes());
camera.position.set(260, 190, 320); camera.lookAt(0, 0, 0); camera.fov = 45; camera.updateProjectionMatrix();
document.fonts?.ready.then(() => {});
requestAnimationFrame(() => { $('loading').classList.add('off'); goOverview(2600); });
loop();
