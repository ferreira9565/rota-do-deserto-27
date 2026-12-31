import * as THREE from 'three';
import { hashCell, makeRng } from '../core/rng';
import { N_SURF, S } from '../data/surfaces';
import type { Palette } from './palette';
import { CHUNK, type Terrain } from './terrain';

const CELL = 32;

interface Kind { mesh: THREE.InstancedMesh; radius: number; cap: number }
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

/** Tufo de lâminas triangulares. */
function tuft(blades: number, h: number, spread: number, width: number, seed: number): THREE.BufferGeometry {
  const rng = makeRng(seed), pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 6.283 + rng() * 0.5, r = 0.04 + rng() * spread * 0.4, lean = spread * (0.5 + rng() * 0.8);
    const hh = h * (0.6 + rng() * 0.5), ca = Math.cos(a), sa = Math.sin(a);
    pos.push(ca * r - sa * width, 0, sa * r + ca * width, ca * r + sa * width, 0, sa * r - ca * width, ca * (r + lean), hh, sa * (r + lean));
    for (let k = 0; k < 3; k++) nor.push(ca * 0.35, 0.94, sa * 0.35);
    col.push(0.45, 0.42, 0.4, 0.45, 0.42, 0.4, 1, 1, 1);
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

  constructor(private terrain: Terrain, pal: Palette) {
    this.grass = new THREE.Color(pal.grass);
    this.bush = new THREE.Color(pal.bush);
    this.stone = new THREE.Color(pal.stone);
    const veg = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const rock = new THREE.MeshLambertMaterial({ flatShading: true });
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, cap: number, radius: number, cast: boolean): Kind => {
      const mesh = new THREE.InstancedMesh(g, m, cap);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      mesh.frustumCulled = false;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.count = 0;
      this.group.add(mesh);
      return { mesh, radius, cap };
    };
    this.kinds = [
      mk(tuft(16, 0.62, 0.42, 0.03, 3), veg, 5000, 190, false), // erva-camelo
      mk(tuft(26, 0.95, 0.75, 0.07, 8), veg, 1600, 330, true), // arbusto
      mk(jitterRock(4, 0), rock, 6000, 130, false), // pedras soltas
      mk(jitterRock(9, 1), rock, 1600, 420, true), // penedos com colisão
      mk(new THREE.CylinderGeometry(0.1, 0.17, 1, 5).translate(0, 0.5, 0), rock, 2600, 300, true), // troncos
      mk(jitterRock(21, 1), rock, 2600, 330, true), // copas
    ];
  }

  update(x: number, z: number) {
    const ccx = Math.floor(x / CELL), ccz = Math.floor(z / CELL), key = `${ccx},${ccz}`;
    if (key === this.last) return;
    this.last = key;
    const counts = this.kinds.map(() => 0);
    const R = Math.ceil(420 / CELL);
    for (let dx = -R; dx <= R; dx++)
      for (let dz = -R; dz <= R; dz++) {
        const d = Math.hypot(dx, dz) * CELL;
        if (d > 420) continue;
        const k = `${ccx + dx},${ccz + dz}`;
        let cell = this.cells.get(k);
        if (!cell) this.cells.set(k, (cell = this.fill(ccx + dx, ccz + dz)));
        for (let q = 0; q < this.kinds.length; q++) {
          const kind = this.kinds[q], n = cell.m[q].length / 16;
          if (d > kind.radius || counts[q] + n > kind.cap) continue;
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
    if (this.cells.size > 1500)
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
    for (let i = 0; i < 46; i++) {
      const x = (cx + rng()) * CELL, z = (cz + rng()) * CELL;
      const a = rng(), b = rng(), rot = rng() * 6.283;
      if (t.trackMark(x, z) > 0.05) continue;
      t.weights(x, z, ws);
      const v = 0.8 + b * 0.35;
      const sandy = ws[S.duna] + ws[S.areiaMole], firm = ws[S.areiaDura], grav = ws[S.gravilha], stone = ws[S.pedra];
      if (a < grav * 0.17 + firm * 0.3 + sandy * 0.02 + stone * 0.05) {
        const s = 0.6 + b * 0.8;
        put(0, x, t.height(x, z) - 0.03, z, s, s * (0.8 + rng() * 0.4), rot, this.grass.r * v, this.grass.g * v, this.grass.b * v);
      } else if (a < grav * 0.205 + firm * 0.33 + stone * 0.06) {
        const s = 0.7 + b * 0.9;
        put(1, x, t.height(x, z) - 0.05, z, s, s, rot, this.bush.r * v, this.bush.g * v, this.bush.b * v);
      } else if (a > 1 - (grav * 0.4 + stone * 0.8 + firm * 0.05)) {
        const s = 0.07 + b * b * 0.24;
        put(2, x, t.height(x, z) + s * 0.15, z, s, s * 0.75, rot, this.stone.r * v, this.stone.g * v, this.stone.b * v, rng() * 0.6);
      }
    }
    // cada célula desenha a sua parte dos penedos do bloco de física
    const bx = Math.floor((cx * CELL) / CHUNK), bz = Math.floor((cz * CELL) / CHUNK);
    for (const b of t.boulders(bx, bz)) {
      if (Math.floor(b.x / CELL) !== cx || Math.floor(b.z / CELL) !== cz) continue;
      const v = 0.85 + (b.rot / 6.283) * 0.3;
      put(3, b.x, b.y, b.z, b.r, b.r, b.rot, this.stone.r * v, this.stone.g * v, this.stone.b * v, b.rot);
    }
    for (const b of t.trees(bx, bz)) {
      if (Math.floor(b.x / CELL) !== cx || Math.floor(b.z / CELL) !== cz) continue;
      const y = t.height(b.x, b.z), v = 0.75 + (b.rot / 6.283) * 0.5, w = 1.1 + b.h * 0.26;
      put(4, b.x, y - 0.2, b.z, 1, b.h * 0.62, b.rot, 0.16, 0.1, 0.06);
      put(5, b.x, y + b.h * 0.8, b.z, w, w * 0.78, b.rot, this.bush.r * v, this.bush.g * v, this.bush.b * v);
    }
    return { m: m.map((a) => new Float32Array(a)), c: c.map((a) => new Float32Array(a)) };
  }
}
