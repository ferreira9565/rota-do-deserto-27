import * as THREE from 'three';
import type { Terrain } from './terrain';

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
  const a = new THREE.InstancedMesh(pole, new THREE.MeshLambertMaterial({ color: '#f3ead6' }), spots.length);
  const b = new THREE.InstancedMesh(flag, new THREE.MeshLambertMaterial({ color: '#d8401f', side: THREE.DoubleSide }), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z, r], i) => {
    m.makeRotationY(-r).setPosition(x, t.height(x, z) - 0.05, z);
    a.setMatrixAt(i, m);
    b.setMatrixAt(i, m);
  });
  a.castShadow = b.castShadow = true;
  a.frustumCulled = b.frustumCulled = false;
  g.add(a, b);

  const p = tr.pointAt(0), arch = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({ color: '#d8401f' }), cream = new THREE.MeshLambertMaterial({ color: '#f3ead6' });
  for (const k of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6, 0.9), red);
    leg.position.set(k * 7.2, 2.6, 0);
    leg.castShadow = true;
    arch.add(leg);
  }
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 112;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f3ead6';
  x.fillRect(0, 0, 1024, 112);
  x.fillStyle = '#1b1712';
  x.font = '900 72px "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('ROTA DO DESERTO 27', 512, 60);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshLambertMaterial({ map: tex });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(15.3, 1.6, 0.9), [cream, cream, red, red, face, face]);
  beam.position.y = 6.2;
  beam.castShadow = true;
  arch.add(beam);
  arch.position.set(p.x, t.height(p.x, p.z), p.z);
  arch.rotation.y = Math.atan2(-p.dx, -p.dz);
  g.add(arch);
  return g;
}
