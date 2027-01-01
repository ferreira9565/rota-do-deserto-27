import * as THREE from 'three';
import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { noiseTexture } from '../gfx/noise';
import { T, type N } from '../gfx/tsl';
import { SEA, type StageTerrain } from './stageTerrain';

/** Declive da praia: converte profundidade em distância à linha de água. */
const SLOPE = 0.022;
/** Distância entre ondas e faixa coberta pela malha com ondulação (m, para o largo). */
const WAVE = 38, NEAR = 400;

/** Oceano com rebentação e passagens de água de uma etapa. */
export class Water {
  readonly group = new THREE.Group();
  private uT: N = T.uniform(0);

  constructor(t: StageTerrain) {
    if (t.sea) this.ocean(t, t.sea);
    const wet = t.hazards.filter((h) => h.kind === 'agua');
    if (!wet.length) return;
    const m = this.stream();
    for (const h of wet) {
      const p = t.track.pointAt(h.s);
      // nível pela cota mais baixa do leito, para a água não subir às margens
      let low = Infinity;
      for (let a = -7; a <= 7; a += 1.75) for (let b = -4; b <= 4; b += 2) low = Math.min(low, t.height(p.x + p.dx * a - p.dz * b, p.z + p.dz * a + p.dx * b));
      const o = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).scale(24, 1, 12 + h.level * 2), m);
      o.position.set(p.x, low + 0.2 + h.level * 0.06, p.z);
      o.rotation.y = Math.atan2(-p.dx, -p.dz);
      o.receiveShadow = true;
      this.group.add(o);
    }
  }

  private ocean(t: StageTerrain, sea: NonNullable<StageTerrain['sea']>) {
    const mat = this.surf(), cos = Math.cos(sea.yaw), sin = Math.sin(sea.yaw), len = sea.length + 700;
    // eixo local x = afastamento lateral (terra para o lado positivo), z = ao longo da costa
    const at = (x: number, z: number): [number, number] => [sea.x + x * cos + z * sin, sea.z - x * sin + z * cos];
    const nx = 134, nz = Math.ceil(len / 12), x1 = 1620 - 62, pos = new Float32Array((nx + 1) * (nz + 1) * 3), shore = new Float32Array((nx + 1) * (nz + 1)), along = new Float32Array(shore.length), idx: number[] = [];
    for (let j = 0; j <= nz; j++) {
      const z = (j / nz - 0.5) * len;
      for (let i = 0; i <= nx; i++) {
        const q = j * (nx + 1) + i, x = x1 - (i / nx) * NEAR, [wx, wz] = at(x, z);
        pos.set([wx, SEA, wz], q * 3);
        // alisada ao longo da costa, para as ondas não copiarem cada irregularidade da areia
        let h = 0;
        for (const d of [-30, -12, 0, 12, 30]) { const [a, b] = at(x, z + d); h += t.height(a, b) / 5; }
        shore[q] = Math.min((SEA - h) / SLOPE, 1000);
        along[q] = z;
        if (i < nx && j < nz) idx.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('aShore', new THREE.BufferAttribute(shore, 1));
    g.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
    g.setIndex(idx);
    const near = new THREE.Mesh(g, mat);
    near.frustumCulled = false;
    near.receiveShadow = true;
    // mar alto: um plano, com a mesma cor e sem ondulação própria
    const W = 9000, far = new THREE.PlaneGeometry(W, sea.length + 12000, 1, 1).rotateX(-Math.PI / 2), c = far.attributes.position.count, [fx, fz] = at(x1 - NEAR - W / 2, 0);
    far.setAttribute('aShore', new THREE.BufferAttribute(new Float32Array(c).fill(1000), 1));
    far.setAttribute('aAlong', new THREE.BufferAttribute(new Float32Array(c).map((_, i) => far.attributes.position.getZ(i)), 1));
    const o = new THREE.Mesh(far, mat);
    o.position.set(fx, SEA, fz);
    o.rotation.y = sea.yaw;
    this.uOut.value.set(-cos, sin);
    this.group.add(near, o);
  }

  /** Direção para o largo. */
  private uOut: N = T.uniform(new THREE.Vector2(1, 0));

  /** Altura da onda e fase num ponto: cristas que avançam para terra, crescem e rebentam. */
  private wave(s: N, a: N) {
    const n = noiseTexture(), w = T.texture(n, T.vec2(a.mul(0.0011), 0.13)).level(0), set = T.texture(n, T.vec2(a.mul(0.0006).add(this.uT.mul(0.004)), 0.57)).level(0).y;
    const ph = T.fract(s.div(WAVE).add(this.uT.mul(0.125)).add(w.x.sub(0.5).mul(1.5)));
    const size = T.smoothstep(0, 42, s).mul(T.mix(T.float(0.2), T.float(1), T.smoothstep(NEAR - 90, 110, s))).mul(T.smoothstep(NEAR - 20, NEAR - 120, s)).mul(set.mul(1.3).add(0.35));
    // frente mais empinada do que as costas
    const crest = T.smoothstep(0.24, 0.47, ph).mul(T.smoothstep(0.98, 0.47, ph)).pow(1.5);
    const swash = T.sin(this.uT.mul(0.78).add(a.mul(0.013))).mul(0.13).mul(T.smoothstep(70, 5, s));
    return { y: crest.mul(size).mul(0.95).add(swash), ph, size };
  }

  private surf() {
    const m = new MeshStandardNodeMaterial({ metalness: 0 }), noise = noiseTexture(), s: N = T.attribute('aShore', 'float'), a: N = T.attribute('aAlong', 'float');
    m.positionNode = T.positionLocal.add(T.vec3(0, this.wave(s, a).y, 0));
    const all: N = T.Fn(() => {
      const P = T.positionWorld, d = T.cameraPosition.sub(P).length(), t = this.uT, w = this.wave(s, a), up = this.wave(s.add(0.8), a).y.sub(this.wave(s.sub(0.8), a).y).div(1.6);
      const n1 = T.texture(noise, P.xz.mul(0.045).add(t.mul(0.021))), n2 = T.texture(noise, P.zx.mul(0.17).sub(t.mul(0.034))), n3 = T.texture(noise, P.xz.mul(0.0085).add(t.mul(0.004)));
      const fine = T.smoothstep(700, 30, d).mul(0.75).add(0.25);
      const slope = this.uOut.mul(up).add(n1.xy.sub(0.5).mul(0.5).add(n2.zw.sub(0.5).mul(0.3)).add(n3.xy.sub(0.5).mul(0.35)).mul(fine).mul(0.62));
      // espuma: crista a rebentar, rasto rendilhado atrás dela e orla que lambe a areia
      const n4 = T.texture(noise, P.xz.mul(0.71).add(t.mul(0.05))), lace = T.smoothstep(0.4, 0.62, n1.x.mul(0.36).add(n2.y.mul(0.34)).add(n4.z.mul(0.3))), brk = T.smoothstep(118, 72, s).mul(T.smoothstep(-6, 12, s));
      const front = T.smoothstep(0.36, 0.45, w.ph).mul(T.smoothstep(0.62, 0.48, w.ph)), trail = T.smoothstep(0.42, 0.52, w.ph).mul(T.smoothstep(1, 0.55, w.ph));
      const edge = T.smoothstep(13, 2, s.add(n1.z.sub(0.5).mul(9)));
      const caps = T.smoothstep(0.7, 0.78, n3.z.mul(0.55).add(n1.w.mul(0.45))).mul(T.smoothstep(60, 200, s)).mul(0.5);
      const foam = front.mul(lace.mul(0.45).add(0.6)).mul(brk).mul(T.smoothstep(0.25, 0.6, w.size)).add(trail.mul(lace).mul(brk).mul(0.75)).add(edge.mul(lace.mul(0.7).add(0.3)).mul(0.85)).add(caps).clamp(0, 1).toVar();
      const deep = T.vec3(0.012, 0.046, 0.066), mid = T.vec3(0.045, 0.125, 0.125), sand = T.vec3(0.24, 0.215, 0.155);
      const col = T.mix(T.mix(sand, mid, T.smoothstep(4, 60, s)), deep, T.smoothstep(70, 330, s)).add(T.vec3(0.03, 0.085, 0.07).mul(w.y.max(0)).mul(T.smoothstep(NEAR, 100, s)));
      return T.mat3(T.vec3(slope.x.negate(), 1, slope.y.negate()).normalize(), T.mix(col, T.vec3(0.8, 0.82, 0.82), foam), T.vec3(T.mix(T.mix(T.float(0.1), T.float(0.34), T.smoothstep(40, 1500, d)), 0.85, foam), 0, 0));
    })().toVar('mar');
    m.normalNode = T.normalize(T.cameraViewMatrix.mul(T.vec4(all.element(0), 0)).xyz);
    m.colorNode = all.element(1);
    m.roughnessNode = all.element(2).x;
    return m;
  }

  /** Ribeiro barrento: reflete o céu, deixa ver o fundo na orla. */
  private stream() {
    const m = new MeshPhysicalNodeMaterial({ metalness: 0, roughness: 0.12, specularIntensity: 0.48, transparent: true, depthWrite: false }), noise = noiseTexture(), P: N = T.positionWorld, t = this.uT;
    const n1 = T.texture(noise, P.xz.mul(0.11).add(T.vec2(t.mul(0.03), 0))), n2 = T.texture(noise, P.zx.mul(0.37).sub(T.vec2(0, t.mul(0.05))));
    const slope = n1.xy.sub(0.5).mul(0.16).add(n2.zw.sub(0.5).mul(0.1));
    m.colorNode = T.mix(T.vec3(0.19, 0.105, 0.05), T.vec3(0.12, 0.07, 0.036), n1.z);
    m.normalNode = T.normalize(T.cameraViewMatrix.mul(T.vec4(slope.x, 1, slope.y, 0)).xyz);
    m.opacityNode = T.smoothstep(1, 0.8, T.length(T.uv().sub(0.5)).mul(2)).mul(0.9);
    return m;
  }

  update(dt: number) {
    this.uT.value += dt;
  }
}
