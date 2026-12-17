import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, std } from './materiales.js';
import { box } from './entorno.js';
import { V, buildStand, signTex } from './tribunas.js';

const SUR = buildStand({
  id: 'sur', name: 'Popular Sur «Don Salvador Iúdica»', sub: 'Cabecera sur · la más grande', short: 'IÚDICA', banner: null,
  // OSM: x -36 … 44 (80 m, corrida 4 m al este) y 18 m de profundidad: la más grande, con 29 escalones
  kind: 'popular', origin: V(4, 0, 54.6), dir: V(0, 0, 1), L: 80.5, rows: 29, tread: .6, riser: .4, base: .9, wall: 1.1,
  // Gradas pintadas de azul oscuro con el escudo grande en blanco (aro doble con el monograma CSIR),
  // alambrado con postes azules adelante, paravalanchas cortos escalonados y paredón arriba, como en las fotos
  bodyMat: std(0x223265, { roughness: .88 }), emblem: { rx: 6.6, ry: 14.3, text: 'CSIR', cy: 14.5 }, fenceH: 4.4, fenceCell: .4,
  fencePostMat: std(0x2f4f9a, { roughness: .5, metalness: .3 }),
  barriers: { every: 4, seg: 4, gap: 3.5, mat: std(0x7486b3, { roughness: .5, metalness: .35 }) },
  mapCol: ['#2a3e78', '#31478a'], def: [10, .5],
  aisles: [-28, 28], railRows: 0,
  aisleMat: std(0x223265, { roughness: .88 }),   // las escaleras también van pintadas de azul
  // Por detrás no es maciza: se ve la estructura de hormigón gris sin pintar, con sus columnas y vigas
  openBack: { mat: std(0x9c9b96, { roughness: .92 }), every: 6.7, cols: [.4, .7, 1] },
  extra(st, g) {
    // Paredón al fondo, arriba de la última grada, con columnas de luz encima
    box(st.L, 1.4, .3, st.bodyMat, 0, st.top + .7, st.vEnd + .15, g);
    const lp = [];
    for (const u of [-30, -10, 10, 30]) {
      lp.push(new THREE.CylinderGeometry(.06, .08, 4, 8).translate(u, st.top + 1.4 + 2, st.vEnd + .15));
      lp.push(new THREE.BoxGeometry(1.6, .06, .06).translate(u, st.top + 5.3, st.vEnd + .15));
    }
    g.add(new THREE.Mesh(mergeGeometries(lp), M.metal));
    // Cartelito sobre el borde superior
    const s = new THREE.Mesh(new THREE.PlaneGeometry(4.6, .9), new THREE.MeshStandardMaterial({ map: signTex('DON SALVADOR IÚDICA', 512, 100, '#1f2b4b', '#fff', 50) }));
    s.rotation.y = Math.PI; s.position.set(-24, st.top + .7, st.vEnd + .33); g.add(s);
  },
});
