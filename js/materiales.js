import * as THREE from 'three';

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
const M = {
  concrete: std(0xbdb8ad), concreteDark: std(0x8f8b83), white: std(0xf2f3f4, { roughness: .7 }),
  blue: std(0x1d4ea8, { roughness: .6 }), navy: std(0x0f2552, { roughness: .6 }),
  metal: std(0xa3abb5, { metalness: .5, roughness: .45 }), dark: std(0x1c2027, { roughness: .6 }),
  trunk: std(0x5a4636), leaf: std(0xffffff, { flatShading: true }),
  glass: std(0x29425f, { metalness: .6, roughness: .12 }),
  roof: std(0xe7e9ec, { metalness: .3, roughness: .5 }),
};

export { M, canvasTex, std };
