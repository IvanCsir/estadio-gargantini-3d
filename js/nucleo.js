import * as THREE from 'three';

const $ = id => document.getElementById(id);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let seed = 1925; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- Renderer / escena ----------
const canvas = $('c'), viewer = $('viewer');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe3f3, 520, 1000);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 7000);
camera.rotation.order = 'YXZ';

// Norte = -z, Este = +x. La cancha está girada ~9° respecto del norte (dato de OpenStreetMap).
const TILT = 0.164;

export { $, TILT, camera, canvas, clamp, lerp, renderer, rnd, scene, smooth, viewer };
