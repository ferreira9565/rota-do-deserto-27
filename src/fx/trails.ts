import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { noiseTexture } from '../gfx/noise';
import { T } from '../gfx/tsl';
import type { Sim } from '../physics/sim';

const SEG = 1400;
const GAP = 0.45;

/** Marca no chão para lá do relevo fino: fundo escuro, rebordos claros. `fade` = metros em que o relevo toma conta. */
export function trailMaterial(fade = 0): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 1, metalness: 0 });
  const a = T.attribute('aA', 'vec2'), side = a.y, d = T.positionView.z.negate(), e = T.abs(side);
  const n = T.texture(noiseTexture(), T.positionWorld.xz.mul(0.35)).x;
  const inside = T.smoothstep(0.72, 0.56, e);
  m.colorNode = T.mix(T.vec3(0.5, 0.38, 0.26), T.vec3(0.1, 0.065, 0.04), inside);
  // as paredes do sulco apanham o sol de lados opostos
  const t = T.dFdx(T.positionWorld).mul(T.dFdx(side)).add(T.dFdy(T.positionWorld).mul(T.dFdy(side)));
  const across = T.normalize(T.vec3(t.x, 0, t.z).add(T.vec3(1e-5, 0, 0)));
  const bend = T.smoothstep(0.35, 0.6, e).mul(T.smoothstep(0.85, 0.65, e)).mul(T.sign(side)).mul(-0.9);
  m.normalNode = T.normalize(T.cameraViewMatrix.mul(T.vec4(T.vec3(0, 1, 0).add(across.mul(bend)), 0)).xyz);
  let o = a.x.mul(T.smoothstep(1, 0.8, e)).mul(n.mul(0.7).add(0.55)).mul(T.smoothstep(900, 150, d)).mul(T.mix(T.float(0.5), T.float(1), inside));
  if (fade > 0) o = o.mul(T.smoothstep(fade * 0.72, fade, T.length(T.positionWorld.xz.sub(T.cameraPosition.xz))));
  m.opacityNode = o;
  return m;
}

/** Rastos dos pneus: uma fita por roda, em memória circular (cerca de 600 m cada). */
export class Trails {
  readonly group = new THREE.Group();
  private ribbons: { pos: Float32Array; alpha: Float32Array; geo: THREE.BufferGeometry; head: number; lx: number; lz: number; on: boolean }[] = [];

  constructor(wheels: number, private width: number) {
    const mat = trailMaterial(16);
    const idx: number[] = [];
    for (let i = 0; i < SEG; i++) {
      const a = i * 4;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    for (let k = 0; k < wheels; k++) {
      const pos = new Float32Array(SEG * 12), alpha = new Float32Array(SEG * 8);
      for (let i = 0; i < SEG * 4; i++) alpha[i * 2 + 1] = i & 1 ? -1 : 1;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('aA', new THREE.BufferAttribute(alpha, 2).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(SEG * 12).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.renderOrder = 1;
      this.group.add(m);
      this.ribbons.push({ pos, alpha, geo, head: 0, lx: 0, lz: 0, on: false });
    }
  }

  update(sim: Sim) {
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
      // a fita inclui o rebordo de areia de cada lado
      const px = (-dz / d) * this.width * 0.85, pz = (dx / d) * this.width * 0.85;
      const y = c.y + 0.03;
      const a = r.on ? Math.min(0.8, 0.14 + w.dust * 0.16 + w.soft * 0.4 + Math.abs(w.slip) * 0.03) : 0;
      const i = r.head, prev = (i + SEG - 1) % SEG;
      // o início deste troço é o fim do anterior, se for contínuo
      const same = Math.hypot(r.pos[prev * 12 + 6] - r.lx, r.pos[prev * 12 + 8] - r.lz) < this.width * 2;
      if (same) {
        for (let q = 0; q < 6; q++) r.pos[i * 12 + q] = r.pos[prev * 12 + 6 + q];
        r.alpha[i * 8] = r.alpha[i * 8 + 2] = r.alpha[prev * 8 + 4];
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
    r.alpha[seg * 8 + v * 2] = r.alpha[seg * 8 + v * 2 + 2] = a;
  }
}
