import * as THREE from 'three';
import { MeshPhysicalNodeMaterial } from 'three/webgpu';
import { clamp } from '../core/math';
import { Noise2 } from '../core/noise';
import { hashCell, makeRng } from '../core/rng';
import { N_SURF, S } from '../data/surfaces';
import { noiseTexture } from '../gfx/noise';
import { T, type N } from '../gfx/tsl';
import type { Palette } from './palette';
import type { Terrain } from './terrain';

const CELL = 16;
/** Alcance do prado ao perto e ao longe (m), por qualidade. */
const REACH = [[34, 0], [52, 110], [70, 170]] as const;
/** Tufos por m² onde a erva fecha o chão. */
const DENSE = [0.5, 0.8, 1.15];
/** Milésimos de segundo por fotograma para semear: dá para mais de 60 células por segundo sem se notar. */
const BUDGET = 1.5;

interface Cell { near: Float32Array; tint: Float32Array; far: number }

/** Molho de lâminas que cobre perto de um metro: pé escuro, ponta clara, umas de pé e outras deitadas pelo vento. */
function sheaf(blades: number, width: number, seg: number, seed: number): THREE.BufferGeometry {
  const rng = makeRng(seed), pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = rng() * 6.283, r = Math.sqrt(rng()) * 0.5, x0 = Math.cos(a) * r, z0 = Math.sin(a) * r, b = rng() * 6.283, lean = 0.12 + rng() ** 2 * 0.5, h = 0.55 + rng() * 0.6, t = 0.75 + rng() * 0.5;
    const dx = Math.cos(b) * lean + 0.12, dz = Math.sin(b) * lean + 0.05, l = Math.hypot(dx, dz), wx = (-dz / l) * width, wz = (dx / l) * width;
    const at = (k: number, s: number) => {
      const f = k / seg, w = s * (1 - f ** 1.6);
      return [x0 + dx * f ** 1.7 + wx * w, h * f * (1 - lean * 0.35 * f), z0 + dz * f ** 1.7 + wz * w];
    };
    const put = (k: number, s: number) => {
      pos.push(...at(k, s));
      nor.push(dx * 0.5, 1, dz * 0.5);
      const v = (0.2 + 0.95 * (k / seg) ** 0.8) * t;
      col.push(v, v * 0.97, v * 0.9);
    };
    for (let k = 0; k < seg; k++) {
      put(k, -1); put(k, 1); put(k + 1, k === seg - 1 ? 0 : -1);
      if (k < seg - 1) { put(k + 1, -1); put(k, 1); put(k + 1, 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Erva seca que fecha os campos até à berma. Semeia-se aos poucos em volta da câmara e só se desenha o que está à frente. */
export class Meadow {
  readonly group = new THREE.Group();
  readonly uT: N = T.uniform(0);
  private cells = new Map<string, Cell>();
  private near: THREE.InstancedMesh;
  private far: THREE.InstancedMesh | null = null;
  private ring: [number, number, number][] = [];
  private last = '';
  private patch: Noise2;
  private gold: THREE.Color;
  private ws = new Float32Array(N_SURF);
  private want: number;
  private reach: readonly [number, number];

  constructor(private terrain: Terrain, private pal: Palette, quality: number, sun: THREE.Vector3, back: number) {
    this.reach = REACH[quality];
    this.want = Math.round(DENSE[quality] * CELL * CELL);
    this.patch = new Noise2(terrain.seed + 77);
    this.gold = new THREE.Color(pal.meadowTint);
    const [r0, r1] = this.reach, R = Math.ceil(Math.max(r0, r1) / CELL) + 1;
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) if (Math.hypot(x, z) * CELL < Math.max(r0, r1) + CELL) this.ring.push([x, z, Math.hypot(x, z) * CELL]);
    this.ring.sort((a, b) => a[2] - b[2]);
    const make = (g: THREE.BufferGeometry, cap: number, lo: number, hi: number) => {
      const mesh = new THREE.InstancedMesh(g, this.material(lo, hi, sun, back), cap);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    this.near = make(sheaf(quality === 2 ? 26 : 18, 0.011, 2, 11), 9000, 0, r0);
    if (r1) this.far = make(sheaf(11, 0.034, 1, 12), 14000, r0, r1);
  }

  private material(lo: number, hi: number, sun: THREE.Vector3, back: number) {
    // quase sem reflexo: com o sol baixo, o brilho rasante deixava a palha branca
    const m = new MeshPhysicalNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, specularIntensity: 0.08 });
    const p: N = T.positionLocal, y: N = T.positionGeometry.y, d = p.xz.sub(T.cameraPosition.xz).length(), noise = noiseTexture();
    // rajadas que correm pelo campo
    const gust = T.texture(noise, p.xz.mul(0.011).sub(this.uT.mul(T.vec2(0.055, 0.02)))).level(0).x.sub(0.35);
    const sway = T.sin(this.uT.mul(3.1).add(p.x.mul(1.3)).add(p.z.mul(0.9))).mul(0.25).add(gust.mul(1.3)).mul(y).mul(y).mul(0.3);
    // nasce e desaparece pelo chão, sem saltos à vista
    const gone = T.smoothstep(hi - 2, hi * 0.8, d).oneMinus().add(lo ? T.smoothstep(lo * 0.98, lo * 0.84, d) : 0).clamp(0, 1);
    m.positionNode = p.add(T.vec3(sway, gone.mul(y).mul(-1.1), sway.mul(0.5)));
    m.normalNode = T.normalize(T.normalViewGeometry);
    // contra o sol, as pontas acendem-se
    const v = T.vertexColor().rgb, against = T.dot(T.normalize(T.positionWorld.sub(T.cameraPosition)), T.uniform(sun)).max(0).pow(2);
    m.emissiveNode = T.vec3(this.gold.r, this.gold.g, this.gold.b).mul(v.mul(v)).mul(T.vec3(1.15, 0.86, 0.42)).mul(against.mul(back));
    return m;
  }

  /** Quanto do chão a erva fecha neste ponto, 0 a 1. */
  private cover(x: number, z: number): number {
    const t = this.terrain, ws = t.weights(x, z, this.ws);
    if (ws[S.agua] > 0.02) return 0;
    const soil = ws[S.gravilha] + ws[S.areiaDura] * 0.9 + ws[S.pedra] * 0.45, n = this.patch.get(x * 0.017, z * 0.017) * 0.7 + this.patch.get(x * 0.071 + 9, z * 0.071) * 0.45;
    return clamp(soil * 1.1 - ws[S.duna] - ws[S.areiaMole], 0, 1) * clamp(this.pal.meadow * 1.7 - 0.55 + n * 1.1 + this.pal.meadow * 0.25, 0, 1);
  }

  private sow(cx: number, cz: number): Cell {
    const t = this.terrain, rng = makeRng(hashCell(t.seed + 5, cx, cz)), m: number[] = [], c: number[] = [], side = Math.ceil(Math.sqrt(this.want)), step = CELL / side;
    const { r, g, b } = this.gold;
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++) {
        const x = cx * CELL + (i + rng()) * step, z = cz * CELL + (j + rng()) * step, a = rng(), h = rng(), rot = rng() * 6.283, tone = rng();
        const k = this.cover(x, z);
        if (a > k) continue;
        const mark = t.trackMark(x, z);
        if (mark > 0.3 || a > k * (1 - mark * 3)) continue;
        const s = 0.85 + h * 0.5, sy = (0.22 + h * 0.36) * (0.65 + k * 0.5) * (1 - mark * 1.5), cs = Math.cos(rot) * s, sn = Math.sin(rot) * s;
        m.push(cs, 0, -sn, 0, 0, sy, 0, 0, sn, 0, cs, 0, x, t.height(x, z) - 0.03, z, 1);
        // palha, com molhos mais verdes e outros já queimados
        const v = 0.72 + tone * 0.5, green = this.patch.get(x * 0.03 + 50, z * 0.03) > 0.15 ? 0.14 : 0;
        c.push(r * v * (1 - green), g * v, b * v * (1 - green * 0.4));
      }
    // baralhados, para que os primeiros sirvam de amostra ao longe
    const n = m.length / 16;
    for (let i = n - 1; i > 0; i--) {
      const q = Math.floor(rng() * (i + 1));
      for (let k = 0; k < 16; k++) [m[i * 16 + k], m[q * 16 + k]] = [m[q * 16 + k], m[i * 16 + k]];
      for (let k = 0; k < 3; k++) [c[i * 3 + k], c[q * 3 + k]] = [c[q * 3 + k], c[i * 3 + k]];
    }
    return { near: new Float32Array(m), tint: new Float32Array(c), far: Math.ceil(n * 0.34) };
  }

  /** `all` semeia tudo de uma vez, para a partida. */
  update(cam: THREE.PerspectiveCamera, all = false) {
    const e = cam.matrixWorld.elements, x = e[12], z = e[14], cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), turn = Math.round(Math.atan2(-e[8], -e[10]) / 0.2);
    const t0 = performance.now();
    let sown = 0;
    for (const [dx, dz] of this.ring) {
      const k = `${cx + dx},${cz + dz}`;
      if (this.cells.has(k)) continue;
      if (sown && !all && performance.now() - t0 > BUDGET) break;
      this.cells.set(k, this.sow(cx + dx, cz + dz));
      sown++;
    }
    const key = `${cx},${cz},${turn}`;
    if (key === this.last && !sown) return;
    this.last = key;
    const fx = Math.sin(turn * 0.2), fz = Math.cos(turn * 0.2), open = Math.atan(Math.tan((cam.getEffectiveFOV() * Math.PI) / 360) * cam.aspect) + 0.25;
    const [r0] = this.reach;
    let n = 0, f = 0;
    for (const [dx, dz, d] of this.ring) {
      const c = this.cells.get(`${cx + dx},${cz + dz}`);
      if (!c || !c.near.length) continue;
      if (d > 30 && Math.acos(clamp(((dx * fx + dz * fz) * CELL) / d, -1, 1)) > open + 23 / d) continue;
      const count = c.near.length / 16;
      if (d < r0 + CELL && n + count <= 9000) {
        (this.near.instanceMatrix.array as Float32Array).set(c.near, n * 16);
        (this.near.instanceColor!.array as Float32Array).set(c.tint, n * 3);
        n += count;
      }
      if (this.far && d > r0 - CELL * 2 && f + c.far <= 14000) {
        (this.far.instanceMatrix.array as Float32Array).set(c.near.subarray(0, c.far * 16), f * 16);
        (this.far.instanceColor!.array as Float32Array).set(c.tint.subarray(0, c.far * 3), f * 3);
        f += c.far;
      }
    }
    for (const [mesh, count] of [[this.near, n], [this.far, f]] as const) {
      if (!mesh) continue;
      mesh.count = count;
      mesh.visible = count > 0;
      for (const at of [mesh.instanceMatrix, mesh.instanceColor!]) {
        at.clearUpdateRanges();
        at.addUpdateRange(0, count * at.itemSize);
        at.needsUpdate = true;
      }
    }
    if (this.cells.size > this.ring.length * 3)
      for (const k of this.cells.keys()) {
        const [a, b] = k.split(',').map(Number);
        if (Math.hypot(a - cx, b - cz) * CELL > Math.max(...this.reach) + CELL * 3) this.cells.delete(k);
      }
  }
}
