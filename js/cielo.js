import * as THREE from 'three';
import { rnd, scene } from './nucleo.js';

// ---------- Cielo, estrellas, luces ----------
const skyU = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, glow: { value: 1 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform vec3 top,bottom,sunCol,sunDir; uniform float glow; varying vec3 vP;
  void main(){ vec3 d = normalize(vP); float h = clamp(d.y,0.,1.);
    vec3 c = mix(bottom, top, pow(h,.5));
    float s = max(dot(d, normalize(sunDir)),0.);
    c += sunCol*(pow(s,900.)*3. + pow(s,10.)*.3*glow);
    if(d.y<0.) c = bottom;
    gl_FragColor = vec4(c,1.);
    #include <colorspace_fragment>
  }`
}));
sky.renderOrder = -1;
scene.add(sky);
{
  const p = [];
  for (let i = 0; i < 1800; i++) {
    const u = rnd() * Math.PI * 2, y = 0.06 + rnd() * 0.94, r = Math.sqrt(1 - y * y);
    p.push(Math.cos(u) * r * 4800, y * 4800, Math.sin(u) * r * 4800);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  var stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  sky.add(stars);
}
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x55603f, 1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 700 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

export { hemi, sky, skyU, stars, sun };
