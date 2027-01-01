import * as THREE from 'three';
import type { StageTerrain } from './stageTerrain';
import { arch, labelTexture } from './stakes';

/** Aldeias, palmeiras, pórticos e sinais de zona controlada. */
export function stageLandmarks(t: StageTerrain): THREE.Group {
  const g = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, set: (i: number) => THREE.Color | void) => {
    if (n === 0) return;
    const o = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) {
      const c = set(i);
      o.setMatrixAt(i, m);
      if (c) o.setColorAt(i, c);
    }
    o.castShadow = o.receiveShadow = true;
    o.computeBoundingSphere();
    g.add(o);
  };
  const H = t.houses, base = H.map((h) => t.height(h.x, h.z));
  const wall = new THREE.MeshStandardMaterial({ color: '#ffffff' });
  // casas caiadas no Algarve, taipa em Marrocos
  const white = t.stage.gen!.regiao === 'algarve';
  const [dark, light] = white ? ['#e6e0d2', '#f7f3e8'] : ['#b97f55', '#d6a77b'];
  const adobe = (k: number) => new THREE.Color(dark).lerp(new THREE.Color(light), k);
  inst(new THREE.BoxGeometry(1, 1, 1), wall, H.length, (i) => {
    const h = H[i];
    m.compose(new THREE.Vector3(h.x, base[i] + h.h / 2 - 1, h.z), q.setFromAxisAngle(Y, h.rot), new THREE.Vector3(h.w, h.h + 2, h.d));
    return adobe(h.tint);
  });
  // platibanda e porta
  inst(new THREE.BoxGeometry(1, 1, 1), wall, H.length, (i) => {
    const h = H[i];
    m.compose(new THREE.Vector3(h.x, base[i] + h.h + 0.12, h.z), q.setFromAxisAngle(Y, h.rot), new THREE.Vector3(h.w + 0.3, 0.3, h.d + 0.3));
    return white ? new THREE.Color('#b5573a') : adobe(h.tint).multiplyScalar(0.82);
  });
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#3f5a5e' }), H.length, (i) => {
    const h = H[i], p = t.track, k = p.nearest(h.x, h.z, { dist: 0, s: 0, side: 0 });
    const sgn = k.dist < Infinity ? k.side : 1; // porta virada à rua
    q.setFromAxisAngle(Y, h.rot);
    const o = new THREE.Vector3((-sgn * h.w) / 2, 0.75, (h.tint - 0.5) * h.d * 0.5).applyQuaternion(q);
    m.compose(new THREE.Vector3(h.x + o.x, base[i] + o.y, h.z + o.z), q, new THREE.Vector3(0.12, 2, 1));
  });
  // palmeiras
  const P = t.palms;
  const trunk = new THREE.CylinderGeometry(0.15, 0.24, 1, 6).translate(0, 0.5, 0);
  inst(trunk, new THREE.MeshStandardMaterial({ color: '#80603f' }), P.length, (i) => {
    const p = P[i];
    m.compose(new THREE.Vector3(p.x, t.height(p.x, p.z) - 0.3, p.z), q.setFromAxisAngle(Y, p.rot), new THREE.Vector3(1, p.h, 1));
  });
  inst(frondGeometry(), new THREE.MeshStandardMaterial({ color: '#5a7033', side: THREE.DoubleSide }), P.length, (i) => {
    const p = P[i], s = 0.8 + p.h * 0.05;
    m.compose(new THREE.Vector3(p.x, t.height(p.x, p.z) - 0.35 + p.h, p.z), q.setFromAxisAngle(Y, p.rot), new THREE.Vector3(s, s, s));
  });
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

function frondGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283, up = i % 2 ? 0.9 : 0.35, c = Math.cos(a), s = Math.sin(a), w = 0.3;
    // três pontos ao longo da folha, a cair na ponta
    const p = [[0, 0], [1.3, up], [2.6, up - 0.9]];
    for (let k = 0; k < 2; k++) {
      const [r0, y0] = p[k], [r1, y1] = p[k + 1], w0 = k ? w : 0.08, w1 = k ? 0.02 : w;
      const A = [c * r0 - s * w0, y0, s * r0 + c * w0], B = [c * r0 + s * w0, y0, s * r0 - c * w0];
      const C = [c * r1 - s * w1, y1, s * r1 + c * w1], D = [c * r1 + s * w1, y1, s * r1 - c * w1];
      pos.push(...A, ...B, ...C, ...C, ...B, ...D);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
