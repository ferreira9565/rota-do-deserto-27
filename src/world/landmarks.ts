import * as THREE from 'three';
import type { Assets } from '../gfx/assets';
import type { StageTerrain } from './stageTerrain';
import { arch, labelTexture } from './stakes';
import { village } from './village';

/** Aldeias, pórticos e sinais de zona controlada. */
export function stageLandmarks(t: StageTerrain, assets: Assets): THREE.Group {
  const g = new THREE.Group();
  const homes = village(t, assets);
  if (homes) g.add(homes);
  // sinais de zona
  for (const z of t.zones)
    for (const [s, txt, bg] of [[z.from, String(z.limit), '#fffaf0'], [z.to, 'FIM', '#fffaf0']] as const) {
      const p = t.track.pointAt(s);
      for (const k of [-1, 1]) {
        const x = p.x - p.dz * 6.4 * k, zz = p.z + p.dx * 6.4 * k, y = t.height(x, zz);
        const sign = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: '#d8d2c4' }));
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#cf2f12' }));
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.48, 20), new THREE.MeshStandardMaterial({ map: labelTexture(txt, bg, '#16130f', 256, 256, txt.length > 2 ? 100 : 150) }));
        ring.position.y = face.position.y = 2.7;
        face.position.z = 0.04;
        sign.add(post, ring, face);
        sign.position.set(x, y, zz);
        sign.rotation.y = Math.atan2(-p.dx, -p.dz);
        g.add(sign);
      }
    }
  const L = t.track.length;
  g.add(arch(t, 16, 'PARTIDA'), arch(t, L - 1, 'CHEGADA'));
  return g;
}
