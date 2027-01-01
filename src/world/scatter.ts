import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { hashCell, makeRng } from '../core/rng';
import { N_SURF, S } from '../data/surfaces';
import type { Assets } from '../gfx/assets';
import { T, type N } from '../gfx/tsl';
import type { Palette } from './palette';
import { CHUNK, type Terrain } from './terrain';

const CELL = 32;

interface Kind { mesh: THREE.InstancedMesh; radius: number; cap: number; from: number }
interface CellData { m: Float32Array[]; c: Float32Array[] }

function jitterRock(seed: number, detail: number): THREE.BufferGeometry {
  const rng = makeRng(seed);
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(k)) seen.set(k, 0.84 + rng() * 0.26);
    const f = seen.get(k)!;
    p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}

/** Tufo de lâminas curvas, escuras no pé e claras na ponta, algumas já caídas. */
function tuft(blades: number, h: number, spread: number, width: number, seed: number, seg = 3): THREE.BufferGeometry {
  const rng = makeRng(seed), pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 40.2 + rng() * 0.9, r = rng() ** 0.7 * spread * 0.3, lean = spread * (0.25 + rng() ** 1.5 * 1.15);
    const hh = h * (0.5 + rng() * 0.6) * (1 - lean * 0.25), ca = Math.cos(a), sa = Math.sin(a), t = 0.78 + rng() * 0.44, old = rng() < 0.3 ? 0.55 : 1, tw = (rng() - 0.5) * 1.4;
    const ring = (k: number) => {
      const f = k / seg, d = r + lean * f ** 1.8, y = hh * (1 - (1 - f) ** 1.5) - lean * 0.35 * f ** 3, w = width * (1 - f ** 2.2) * (1 - 0.25 * (1 - f));
      const cb = Math.cos(a + tw * f), sb = Math.sin(a + tw * f);
      return [[ca * d - sb * w, y, sa * d + cb * w], [ca * d + sb * w, y, sa * d - cb * w]];
    };
    for (let k = 0; k < seg; k++) {
      const [A, B] = ring(k), [C, D] = ring(k + 1), tip = k === seg - 1;
      const sh = (q: number) => (0.32 + 0.85 * (q / seg)) * t * old;
      const put = (P: number[], q: number) => {
        pos.push(...P);
        nor.push(ca * 0.45, 0.89, sa * 0.45);
        col.push(sh(q), sh(q) * (old < 1 ? 0.9 : 1), sh(q) * (old < 1 ? 0.75 : 0.94));
      };
      put(A, k); put(B, k); put(C, k + 1);
      if (!tip) { put(C, k + 1); put(B, k); put(D, k + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Malha de um modelo importado, com a escala do nó já aplicada (as posições vêm compactadas). */
function baked(a: Assets, name: string): { g: THREE.BufferGeometry; m: THREE.MeshStandardMaterial } {
  let o: THREE.Mesh | undefined;
  a.props.scene.updateMatrixWorld(true);
  a.props.scene.traverse((q) => {
    if ((q as THREE.Mesh).isMesh && (q.name === name || q.parent?.name === name)) o = q as THREE.Mesh;
  });
  if (!o) throw new Error(`Falta ${name} no cenário`);
  const src = o.geometry, g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const at = src.attributes[k], n = at.itemSize, d = new Float32Array(at.count * n);
    for (let i = 0; i < at.count; i++) for (let j = 0; j < n; j++) d[i * n + j] = at.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(d, n));
  }
  g.setIndex(src.index);
  return { g: g.applyMatrix4(o.matrixWorld), m: o.material as THREE.MeshStandardMaterial };
}

/** Copa feita de vários tufos, com a parte de baixo na sombra. */
function canopy(blobs: number, detail: number, seed: number): THREE.BufferGeometry {
  const rng = makeRng(seed), pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let b = 0; b < blobs; b++) {
    const a = (b / Math.max(1, blobs - 1)) * 6.283, first = b === 0, r = blobs === 1 ? 1 : first ? 0.68 : 0.42 + rng() * 0.16, d = first ? 0 : 0.56;
    const cx = Math.cos(a) * d, cy = first ? 0.18 : -0.08 + rng() * 0.2, cz = Math.sin(a) * d;
    const g = jitterRock(seed + b * 7, detail), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * r + cx, y = p.getY(i) * r * 0.86 + cy, z = p.getZ(i) * r + cz, l = Math.hypot(x, y + 0.3, z) || 1;
      pos.push(x, y, z);
      // normais misturadas com as da copa inteira: volume suave
      const n = [p.getX(i) * 0.65 + (x / l) * 0.35, p.getY(i) * 0.65 + ((y + 0.3) / l) * 0.35, p.getZ(i) * 0.65 + (z / l) * 0.35], m = Math.hypot(n[0], n[1], n[2]);
      nor.push(n[0] / m, n[1] / m, n[2] / m);
      const k = (0.5 + 0.55 * Math.min(1, Math.max(0, (y + 0.6) / 1.25))) * (0.88 + rng() * 0.24);
      col.push(k, k, k * 0.92);
    }
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Vegetação, pedras soltas e penedos em instâncias, por células em volta da câmara. */
export class Scatter {
  readonly group = new THREE.Group();
  private kinds: Kind[];
  private cells = new Map<string, CellData>();
  private last = '';
  private grass: THREE.Color;
  private bush: THREE.Color;
  private stone: THREE.Color;
  private ws = new Float32Array(N_SURF);

  constructor(private terrain: Terrain, pal: Palette, assets: Assets, quality: number) {
    this.grass = new THREE.Color(pal.grass);
    this.bush = new THREE.Color(pal.bush);
    this.stone = new THREE.Color(pal.stone);
    // as fotografias já trazem a cor da rocha: a região só lhe muda o tom
    const ref = new THREE.Color('#8f7862');
    this.rockTint = new THREE.Color(this.stone.r / ref.r, this.stone.g / ref.g, this.stone.b / ref.b).lerp(new THREE.Color(1, 1, 1), 0.3);
    const veg = new MeshStandardNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    const leaf = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
    this.sway(veg, 0.16);
    this.sway(leaf, 0.03);
    const rock = new MeshStandardNodeMaterial({ flatShading: true, roughness: 0.95, metalness: 0 });
    const photo = (n: string) => {
      const { g, m } = baked(assets, n);
      const c = new MeshStandardNodeMaterial({ map: m.map, normalMap: m.normalMap, roughness: 0.88, metalness: 0, side: m.side, alphaTest: m.alphaTest });
      if (n.startsWith('arbusto')) {
        // matos secos: menos verde, mais palha
        const t = T.texture(m.map!), l = T.luminance(t.rgb);
        c.colorNode = T.vec4(T.mix(T.vec3(l), t.rgb, 0.35).mul(T.vec3(1.25, 1.12, 0.86)), t.a);
        this.sway(c, 0.05);
      }
      return [g, c] as const;
    };
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, cap: number, radius: number, cast: boolean, from = -1): Kind => {
      const mesh = new THREE.InstancedMesh(g, m, cap);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      mesh.frustumCulled = false;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.count = 0;
      this.group.add(mesh);
      return { mesh, radius, cap, from };
    };
    const near = quality === 0 ? 0 : 1;
    this.kinds = [
      mk(tuft(64, 0.62, 0.5, 0.0085, 3), veg, 900, 62, near > 0), // erva-camelo ao perto
      mk(tuft(20, 0.62, 0.5, 0.02, 3, 2), veg, 5000, 210, false, 62),
      mk(...photo('arbusto_0'), 120, 40, true), // matos
      mk(...photo('arbusto_1'), 260, 110, true, 40),
      mk(...photo('ramos_0'), 160, 70, true), // ramos secos
      mk(new THREE.CylinderGeometry(0.1, 0.17, 1, 5).translate(0, 0.5, 0), rock, 2600, 300, true), // troncos
      mk(canopy(6, 1, 21), leaf, 700, 100, true), // copas ao perto
      mk(canopy(1, 1, 21), leaf, 2600, 330, true, 100), // e ao longe
      mk(...photo('arbusto_2'), 1500, 330, false, 110),
    ];
    this.firstStone = this.kinds.length;
    for (let i = 0; i < 5; i++) this.kinds.push(mk(...photo(`pedra${i}_0`), 420, 36, near > 0), mk(...photo(`pedra${i}_1`), 1500, 120, false, 36));
    this.firstRock = this.kinds.length;
    for (let i = 0; i < 3; i++) this.kinds.push(mk(...photo(`penedo${i}_0`), 90, 64, true), mk(...photo(`penedo${i}_1`), 900, 520, true, 64));
  }

  private firstStone = 0;
  private firstRock = 0;
  private rockTint: THREE.Color;
  readonly uT: N = T.uniform(0);
  /** Balanço ao vento: mais nas pontas. */
  private sway(m: MeshStandardNodeMaterial, k: number) {
    const p: N = T.positionLocal, ph = p.x.mul(0.35).add(p.z.mul(0.27));
    const w = T.sin(this.uT.mul(2.1).add(ph)).add(T.sin(this.uT.mul(5.3).add(ph.mul(2))).mul(0.5)).mul(k).mul(T.positionGeometry.y.max(0));
    m.positionNode = p.add(T.vec3(w, 0, w.mul(0.5)));
  }

  update(x: number, z: number) {
    const ccx = Math.floor(x / CELL), ccz = Math.floor(z / CELL), key = `${ccx},${ccz}`;
    if (key === this.last) return;
    this.last = key;
    const counts = this.kinds.map(() => 0);
    const R = Math.ceil(520 / CELL);
    for (let dx = -R; dx <= R; dx++)
      for (let dz = -R; dz <= R; dz++) {
        const d = Math.hypot(dx, dz) * CELL;
        if (d > 520) continue;
        const k = `${ccx + dx},${ccz + dz}`;
        let cell = this.cells.get(k);
        if (!cell) this.cells.set(k, (cell = this.fill(ccx + dx, ccz + dz)));
        for (let q = 0; q < this.kinds.length; q++) {
          const kind = this.kinds[q], n = cell.m[q].length / 16;
          if (d > kind.radius || d <= kind.from || counts[q] + n > kind.cap) continue;
          kind.mesh.instanceMatrix.array.set(cell.m[q], counts[q] * 16);
          kind.mesh.instanceColor!.array.set(cell.c[q], counts[q] * 3);
          counts[q] += n;
        }
      }
    this.kinds.forEach((k, q) => {
      k.mesh.count = counts[q];
      k.mesh.instanceMatrix.needsUpdate = true;
      k.mesh.instanceColor!.needsUpdate = true;
    });
    if (this.cells.size > 2200)
      for (const k of this.cells.keys()) {
        const [a, b] = k.split(',').map(Number);
        if (Math.hypot(a - ccx, b - ccz) > R + 3) this.cells.delete(k);
      }
  }

  private fill(cx: number, cz: number): CellData {
    const rng = makeRng(hashCell(this.terrain.seed + 1, cx, cz));
    const m: number[][] = this.kinds.map(() => []), c: number[][] = this.kinds.map(() => []);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    const put = (k: number, x: number, y: number, z: number, sx: number, sy: number, rot: number, r: number, g: number, b: number, tilt = 0) => {
      M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, rot, tilt * 0.6)), Sc.set(sx, sy, sx));
      m[k].push(...M.elements);
      c[k].push(r, g, b);
    };
    const t = this.terrain, ws = this.ws;
    const RT = this.rockTint;
    const stone1 = (x: number, z: number, s: number, rot: number, v: number) => {
      const k = this.firstStone + Math.floor(rng() * 5) * 2, y = t.height(x, z) - s * 0.05, til = (rng() - 0.5) * 0.5, sy = s * (0.7 + rng() * 0.4);
      for (const q of [k, k + 1]) put(q, x, y, z, s, sy, rot, RT.r * v, RT.g * v, RT.b * v, til);
    };
    for (let i = 0; i < 58; i++) {
      const x = (cx + rng()) * CELL, z = (cz + rng()) * CELL;
      const a = rng(), b = rng(), rot = rng() * 6.283;
      if (t.trackMark(x, z) > 0.05) continue;
      t.weights(x, z, ws);
      const v = 0.8 + b * 0.35;
      const sandy = ws[S.duna] + ws[S.areiaMole], firm = ws[S.areiaDura], grav = ws[S.gravilha], stone = ws[S.pedra];
      if (a < grav * 0.17 + firm * 0.3 + sandy * 0.02 + stone * 0.05) {
        const s = 0.6 + b * 0.8, y = t.height(x, z) - 0.03, sy = s * (0.8 + rng() * 0.4);
        for (const q of [0, 1]) put(q, x, y, z, s, sy, rot, this.grass.r * v, this.grass.g * v, this.grass.b * v);
      } else if (a < grav * 0.205 + firm * 0.33 + stone * 0.06) {
        const s = 0.8 + b * 1, y = t.height(x, z) - 0.04, w = v * 1.05;
        for (const q of [2, 3, 8]) put(q, x, y, z, s, s, rot, w, w, w);
      } else if (a < grav * 0.215 + firm * 0.34) put(4, x, t.height(x, z) - 0.02, z, 0.7 + b, 0.7 + b, rot, 1, 0.97, 0.92);
      else if (a > 1 - (grav * 0.4 + stone * 0.8 + firm * 0.05)) stone1(x, z, 0.09 + b * b * 0.26, rot, v);
    }
    // pedras em manchas: dezenas juntas e depois chão limpo
    for (let g = 0; g < 7; g++) {
      const gx = (cx + rng()) * CELL, gz = (cz + rng()) * CELL, n = 4 + rng() * 15, r = 1.5 + rng() * 4.5;
      t.weights(gx, gz, ws);
      const many = n * Math.min(1, ws[S.gravilha] * 0.9 + ws[S.pedra] * 1.3 + ws[S.areiaDura] * 0.12);
      for (let i = 0; i < many; i++) {
        const a = rng() * 6.283, d = r * Math.sqrt(rng()), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d, b = rng(), mark = t.trackMark(x, z);
        const s = 0.025 + b ** 3 * 0.16;
        if (mark > 0.4 && s > 0.05) continue;
        stone1(x, z, s, rng() * 6.283, 0.8 + rng() * 0.35);
      }
    }
    // cada célula desenha a sua parte dos penedos do bloco de física
    const bx = Math.floor((cx * CELL) / CHUNK), bz = Math.floor((cz * CELL) / CHUNK);
    for (const b of t.boulders(bx, bz)) {
      if (Math.floor(b.x / CELL) !== cx || Math.floor(b.z / CELL) !== cz) continue;
      const v = 0.85 + (b.rot / 6.283) * 0.3;
      const k = this.firstRock + (Math.floor(b.rot * 97) % 3) * 2;
      for (const q of [k, k + 1]) put(q, b.x, b.y - b.r * 0.1, b.z, b.r * 1.12, b.r * 1.15, b.rot, RT.r * v, RT.g * v, RT.b * v);
    }
    for (const b of t.trees(bx, bz)) {
      if (Math.floor(b.x / CELL) !== cx || Math.floor(b.z / CELL) !== cz) continue;
      const y = t.height(b.x, b.z), v = 0.75 + (b.rot / 6.283) * 0.5, w = 1.1 + b.h * 0.26;
      put(5, b.x, y - 0.2, b.z, 1, b.h * 0.62, b.rot, 0.16, 0.1, 0.06);
      put(6, b.x, y + b.h * 0.8, b.z, w, w * 0.82, b.rot, this.bush.r * v * 1.35, this.bush.g * v * 1.12, this.bush.b * v * 1.5);
      put(7, b.x, y + b.h * 0.8, b.z, w, w * 0.78, b.rot, this.bush.r * v * 1.28, this.bush.g * v * 1.06, this.bush.b * v * 1.4);
    }
    return { m: m.map((a) => new Float32Array(a)), c: c.map((a) => new Float32Array(a)) };
  }
}
