import * as THREE from 'three';
import type { Terrain } from './terrain';
import { STATIONS, type TestTrack } from './testTrack';

/** Balizas do circuito de treino e pórtico de partida. O rali propriamente dito não as terá. */
export function trainingMarkers(t: Terrain): THREE.Group {
  const g = new THREE.Group(), tr = t.track;
  const pole = new THREE.CylinderGeometry(0.035, 0.045, 1.7, 5).translate(0, 0.85, 0);
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.7, 0, 0, 1.22, 0, 0.62, 1.46, 0], 3));
  flag.computeVertexNormals();
  const spots: [number, number, number][] = [];
  const gap = 58;
  for (let s = gap; s < tr.length - 20; s += gap) {
    const p = tr.pointAt(s);
    for (const k of [-1, 1]) spots.push([p.x - p.dz * 6.6 * k, p.z + p.dx * 6.6 * k, Math.atan2(-p.dz * k, p.dx * k)]);
  }
  const a = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: '#f3ead6' }), spots.length);
  const b = new THREE.InstancedMesh(flag, new THREE.MeshStandardMaterial({ color: '#d8401f', side: THREE.DoubleSide }), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z, r], i) => {
    m.makeRotationY(-r).setPosition(x, t.height(x, z) - 0.05, z);
    a.setMatrixAt(i, m);
    b.setMatrixAt(i, m);
  });
  a.castShadow = b.castShadow = true;
  a.frustumCulled = b.frustumCulled = false;
  g.add(a, b);

  g.add(arch(t, 0, 'ROTA DO DESERTO 27'));
  return g;
}

export function labelTexture(text: string, bg: string, fg: string, w: number, h: number, size: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.fillStyle = fg;
  x.font = `900 ${size}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + size * 0.05);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Pórtico sobre a pista. */
export function arch(t: Terrain, s: number, text: string): THREE.Group {
  const p = t.track.pointAt(s), a = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#d8401f' }), cream = new THREE.MeshStandardMaterial({ color: '#f3ead6' });
  for (const k of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7.5, 0.9), red);
    leg.position.set(k * 7.2, 2.2, 0);
    leg.castShadow = true;
    a.add(leg);
  }
  const face = new THREE.MeshStandardMaterial({ map: labelTexture(text, '#f3ead6', '#1b1712', 1024, 112, 72) });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(15.3, 1.6, 0.9), [cream, cream, red, red, face, face]);
  beam.position.y = 6.2;
  beam.castShadow = true;
  a.add(beam);
  a.position.set(p.x, t.height(p.x, p.z), p.z);
  a.rotation.y = Math.atan2(-p.dx, -p.dz);
  return a;
}

/** Placas com o nome de cada ensaio da pista de testes. */
export function stationBoards(t: TestTrack): THREE.Group {
  const g = new THREE.Group();
  for (const s of Object.values(STATIONS)) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), new THREE.MeshStandardMaterial({ map: labelTexture(s.nome, '#f3ead6', '#33322f', 640, 128, 62), side: THREE.DoubleSide }));
    const x = s.x + 7, z = s.z - 14;
    m.position.set(x, t.height(x, z) + 1.9, z);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}
