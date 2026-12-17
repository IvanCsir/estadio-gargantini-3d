import * as THREE from 'three';
import { $, TILT, renderer, scene, smooth } from './nucleo.js';
import { hemi, skyU, stars, sun } from './cielo.js';
import { adMats } from './cancha.js';
import { V } from './tribunas.js';
import { lampMat, spots } from './paisaje.js';

// ---------- Hora del día ----------
const cDay = [new THREE.Color(0x3f82d4), new THREE.Color(0xcfe4f4)];
const cGold = [new THREE.Color(0x4f66a6), new THREE.Color(0xf2a96c)];
const cNight = [new THREE.Color(0x050b1e), new THREE.Color(0x15213f)];
const tc = new THREE.Color(), bc = new THREE.Color();
function setTime(min) {
  const h = min / 60, SR = 6.2, SS = 20.8, dt = (h - SR) / (SS - SR);
  let el, az;
  if (dt >= 0 && dt <= 1) { el = Math.sin(dt * Math.PI) * 1.15; az = dt * Math.PI; }
  else { const d = dt < 0 ? -dt : dt - 1; el = -Math.min(.5, d * 2.2); az = dt < 0 ? 0 : Math.PI; }
  // de este (mañana) a oeste (tarde) pasando por el norte, como en el hemisferio sur
  const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), -Math.sin(az) * Math.cos(el)).applyAxisAngle(V(0, 1, 0), TILT);
  const day = smooth(-.1, .12, el), gold = 1 - smooth(.04, .42, el);
  tc.copy(cDay[0]).lerp(cGold[0], gold); bc.copy(cDay[1]).lerp(cGold[1], gold);
  tc.lerp(cNight[0], 1 - day); bc.lerp(cNight[1], 1 - day);
  skyU.top.value.copy(tc); skyU.bottom.value.copy(bc);
  skyU.sunDir.value.copy(dir);
  skyU.sunCol.value.set(0xfff2d8).lerp(new THREE.Color(0xff9a52), gold).multiplyScalar(smooth(-.06, .04, el));
  scene.fog.color.copy(bc);
  sun.position.copy(dir).multiplyScalar(320);
  sun.color.set(0xfff4e4).lerp(new THREE.Color(0xffa766), gold);
  sun.intensity = 3.1 * smooth(-.02, .1, el);
  sun.visible = sun.intensity > .01;
  hemi.intensity = .22 + 1.05 * day;
  hemi.color.copy(tc).lerp(new THREE.Color(0xffffff), .35);
  stars.material.opacity = 1 - smooth(-.25, -.02, el);
  const lights = 1 - smooth(.03, .2, el);
  spots.forEach(s => s.intensity = 1.7 * lights);
  lampMat.emissiveIntensity = 2.6 * lights;
  adMats.forEach(m => m.emissiveIntensity = .2 + .9 * (1 - day));
  renderer.toneMappingExposure = 1;
  const hh = String(Math.floor(min / 60)).padStart(2, '0'), mm = String(Math.round(min % 60)).padStart(2, '0');
  $('tTime').value = `${hh}:${mm}`; $('tRange').value = min;
}

export { setTime };
