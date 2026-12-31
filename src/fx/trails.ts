import * as THREE from 'three';
import type { VehicleSim } from '../vehicle/vehicleSim';

const SEG = 1400;
const GAP = 0.45;

/** Marca escura no chão, com opacidade por vértice. */
export function trailMaterial(): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: '#3a2415',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aA; varying float vA;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vA;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = vA * (1.0 - smoothstep(60.0, 260.0, vFogDepth));');
  };
  return mat;
}

/** Rastos dos pneus: uma fita por roda, em memória circular (cerca de 600 m cada). */
export class Trails {
  readonly group = new THREE.Group();
  private ribbons: { pos: Float32Array; alpha: Float32Array; geo: THREE.BufferGeometry; head: number; lx: number; lz: number; on: boolean }[] = [];

  constructor(wheels: number, private width: number) {
    const mat = trailMaterial();
    const idx: number[] = [];
    for (let i = 0; i < SEG; i++) {
      const a = i * 4;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    for (let k = 0; k < wheels; k++) {
      const pos = new Float32Array(SEG * 12), alpha = new Float32Array(SEG * 4);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('aA', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = 1;
      this.group.add(m);
      this.ribbons.push({ pos, alpha, geo, head: 0, lx: 0, lz: 0, on: false });
    }
  }

  update(sim: VehicleSim) {
    const wheels = sim.spec.bike ? [sim.wheels[0], sim.wheels[2]] : sim.wheels;
    wheels.forEach((w, k) => {
      const r = this.ribbons[k], c = w.contact;
      if (!w.grounded) {
        r.on = false;
        return;
      }
      if (!r.on) {
        r.lx = c.x;
        r.lz = c.z;
        r.on = true;
        this.corner(r, r.head, 2, c.x, c.y, c.z, 0, 0, 0);
        return;
      }
      const dx = c.x - r.lx, dz = c.z - r.lz, d = Math.hypot(dx, dz);
      if (d < GAP) return;
      r.on = d < 4;
      const px = (-dz / d) * this.width * 0.5, pz = (dx / d) * this.width * 0.5;
      const y = c.y + 0.025;
      const a = r.on ? Math.min(0.62, 0.12 + w.dust * 0.12 + w.soft * 0.3 + Math.abs(w.slip) * 0.03) : 0;
      const i = r.head, prev = (i + SEG - 1) % SEG;
      // o início deste troço é o fim do anterior, se for contínuo
      const same = Math.hypot(r.pos[prev * 12 + 6] - r.lx, r.pos[prev * 12 + 8] - r.lz) < this.width * 1.6;
      if (same) {
        for (let q = 0; q < 6; q++) r.pos[i * 12 + q] = r.pos[prev * 12 + 6 + q];
        r.alpha[i * 4] = r.alpha[i * 4 + 1] = r.alpha[prev * 4 + 2];
      } else this.corner(r, i, 0, r.lx, y, r.lz, px, pz, 0);
      this.corner(r, i, 2, c.x, y, c.z, px, pz, a);
      r.head = (i + 1) % SEG;
      r.lx = c.x;
      r.lz = c.z;
      r.geo.attributes.position.needsUpdate = true;
      r.geo.attributes.aA.needsUpdate = true;
    });
  }

  private corner(r: { pos: Float32Array; alpha: Float32Array }, seg: number, v: number, x: number, y: number, z: number, px: number, pz: number, a: number) {
    r.pos.set([x + px, y, z + pz, x - px, y, z - pz], seg * 12 + v * 3);
    r.alpha[seg * 4 + v] = r.alpha[seg * 4 + v + 1] = a;
  }
}
