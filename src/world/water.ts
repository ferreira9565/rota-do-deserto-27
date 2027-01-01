import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { T, type N } from '../gfx/tsl';
import { SEA, type StageTerrain } from './stageTerrain';

/** Mar e passagens de água de uma etapa: ondas em normais, reflexo do céu da própria cena. */
export class Water {
  readonly group = new THREE.Group();
  private uT: N = T.uniform(0);

  constructor(t: StageTerrain) {
    const sea = t.sea;
    if (sea) {
      const g = new THREE.PlaneGeometry(14000, sea.length + 9000, 1, 1).rotateX(-Math.PI / 2);
      const o = new THREE.Mesh(g, this.material(new THREE.Color('#0d3a4a'), 1));
      // alarga só para o largo, sem mexer na linha de costa
      const out = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), sea.yaw), mid = t.track.pointAt(t.track.length / 2);
      const k = Math.sign((sea.x - mid.x) * out.x + (sea.z - mid.z) * out.z) * 5500;
      o.position.set(sea.x + out.x * k, SEA, sea.z + out.z * k);
      o.rotation.y = sea.yaw;
      this.group.add(o);
    }
    const wet = t.hazards.filter((h) => h.kind === 'agua');
    if (!wet.length) return;
    const m = this.material(new THREE.Color('#3b4a3d'), 0.86);
    for (const h of wet) {
      const p = t.track.pointAt(h.s);
      // nível pela cota mais baixa do leito, para a água não subir às margens
      let low = Infinity;
      for (let a = -7; a <= 7; a += 1.75) for (let b = -4; b <= 4; b += 2) low = Math.min(low, t.height(p.x + p.dx * a - p.dz * b, p.z + p.dz * a + p.dx * b));
      const o = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(17, 1, 12 + h.level * 2), m);
      o.position.set(p.x, low + 0.2 + h.level * 0.06, p.z);
      o.rotation.y = Math.atan2(-p.dx, -p.dz);
      this.group.add(o);
    }
  }

  private material(color: THREE.Color, opacity: number) {
    const soft = opacity < 1, m = new MeshStandardNodeMaterial({ roughness: 0.12, metalness: 0, transparent: soft });
    const P: N = T.positionWorld, d = T.cameraPosition.sub(P).length(), x = P.x, z = P.z, t = this.uT;
    const crest = T.sin(x.mul(0.9).add(t.mul(1.3))).mul(T.sin(z.mul(0.7).sub(t))).add(T.sin(x.mul(0.23).sub(z.mul(0.31)).add(t.mul(0.8))));
    const near = T.smoothstep(500, 60, d);
    m.colorNode = T.vec3(color.r, color.g, color.b).add(T.smoothstep(1.25, 1.8, crest).mul(soft ? 0.03 : 0.25).mul(near));
    const k = T.smoothstep(900, 20, d).mul(soft ? 0.05 : 0.11).add(0.01);
    const sx = T.cos(x.mul(1.7).add(t.mul(1.6))).mul(0.6).add(T.cos(x.mul(0.5).sub(z.mul(0.8)).add(t))).add(T.cos(z.mul(3.9).add(x.mul(2.7)).add(t.mul(2.2))).mul(0.5));
    const sz = T.cos(z.mul(1.3).sub(t.mul(1.2))).mul(0.7).add(T.cos(z.mul(0.45).add(x.mul(0.6)).add(t.mul(0.7)))).add(T.cos(x.mul(4.3).sub(z.mul(2.9)).add(t.mul(1.9))).mul(0.5));
    m.normalNode = T.normalize(T.cameraViewMatrix.mul(T.vec4(sx.mul(k), 1, sz.mul(k), 0)).xyz);
    m.roughnessNode = T.mix(T.float(0.1), T.float(0.32), T.smoothstep(40, 1500, d));
    if (soft) m.opacityNode = T.smoothstep(1, 0.62, T.length(T.uv().sub(0.5)).mul(2)).mul(opacity);
    return m;
  }

  update(dt: number) {
    this.uT.value += dt;
  }
}
