import * as THREE from 'three';
import { clamp01, smoothstep } from '../core/math';
import { Noise2 } from '../core/noise';
import { N_SURF, S } from '../data/surfaces';
import type { Palette } from './palette';
import { CHUNK, CHUNK_CELLS, heightGrid, type Lane, type Terrain } from './terrain';
import { FAR } from './sky';
import { groundMaterial, type GroundRegion } from './terrainMaterial';
import { NearGround } from './nearGround';
import type { Assets } from '../gfx/assets';
import { T } from '../gfx/tsl';

const LEVELS = 7; // de 64 m a 4096 m
const ROOT = CHUNK << (LEVELS - 1);
const VIEW = FAR;

interface Node { mesh: THREE.Mesh; used: number }

/** Terreno em quadtree: células de 2 m ao pé do carro, até 128 m no horizonte, a 6 km. */
export class TerrainView {
  readonly group = new THREE.Group();
  private nodes = new Map<string, Node>();
  private queue: { key: string; lvl: number; cx: number; cz: number; pri: number }[] = [];
  private queued = new Set<string>();
  private frame = 0;
  readonly uT = T.uniform(0);
  readonly uCloud = T.uniform(0);
  readonly near: NearGround;
  private mat: THREE.Material;
  private ws = new Float32Array(N_SURF);
  private tmp = new THREE.Color();
  private index: THREE.BufferAttribute;
  private cols: THREE.Color[];
  private alt: THREE.Color[];
  private markCol: THREE.Color;
  private slopeCol: THREE.Color;
  private tint: Noise2;

  constructor(private terrain: Terrain, pal: Palette, assets: Assets, quality: number, sea?: number) {
    const region: GroundRegion = { strata: pal.strata, tint: pal.layerTint, sea };
    this.cols = pal.ground.map((c) => new THREE.Color(c));
    this.alt = pal.groundAlt.map((c) => new THREE.Color(c));
    this.markCol = new THREE.Color(pal.mark).multiplyScalar(1.12);
    this.slopeCol = new THREE.Color(pal.slope);
    this.tint = new Noise2(terrain.seed + 11);
    this.index = new THREE.BufferAttribute(buildIndex(), 1);
    const t = terrain, cellN = new THREE.Vector3();
    this.near = new NearGround((x, z, o) => {
      const e = CHUNK / CHUNK_CELLS;
      o.h = t.height(x, z);
      cellN.set(t.height(x - e, z) - t.height(x + e, z), 2 * e, t.height(x, z - e) - t.height(x, z + e)).normalize();
      o.n.copy(cellN);
      o.lee = this.paint(x, z, cellN.y, o.c, o.mix);
      this.lane(x, z, o.lane);
    }, assets, quality, this.uT, this.uCloud, region);
    this.group.add(this.near.mesh);
    this.mat = groundMaterial(assets, { color: T.attribute('color', 'vec3'), mix: T.attribute('aMix', 'vec4'), normal: T.normalLocal, lee: T.attribute('aLee', 'float'), lane: T.attribute('aLane', 'vec3') }, quality, this.uT, this.uCloud, region, this.near.zone);
  }

  /** `budget` = blocos a gerar neste fotograma. */
  update(cam: THREE.Vector3, budget = 1) {
    this.frame++;
    this.queue.length = 0;
    this.queued.clear();
    for (const n of this.nodes.values()) n.mesh.visible = false;
    const top = LEVELS - 1;
    for (let cx = Math.floor((cam.x - VIEW) / ROOT); cx <= Math.floor((cam.x + VIEW) / ROOT); cx++)
      for (let cz = Math.floor((cam.z - VIEW) / ROOT); cz <= Math.floor((cam.z + VIEW) / ROOT); cz++) {
        if (this.dist(cam, top, cx, cz) < VIEW) this.visit(cam, top, cx, cz);
      }
    this.queue.sort((a, b) => b.lvl - a.lvl || a.pri - b.pri);
    for (let i = 0; i < Math.min(budget, this.queue.length); i++) {
      const q = this.queue[i];
      const mesh = this.build(q.lvl, q.cx, q.cz);
      mesh.visible = false;
      this.group.add(mesh);
      this.nodes.set(q.key, { mesh, used: this.frame });
    }
    if (this.frame % 120 === 0)
      for (const [k, n] of this.nodes)
        if (this.frame - n.used > 400) {
          this.group.remove(n.mesh);
          n.mesh.geometry.dispose();
          this.nodes.delete(k);
        }
  }

  get pending() {
    return this.queue.length;
  }

  /** Gera tudo o que falta (usar no carregamento). */
  prime(cam: THREE.Vector3) {
    for (let i = 0; i < 40; i++) {
      this.update(cam, 1000);
      if (this.pending === 0) return;
    }
  }

  private dist(cam: THREE.Vector3, lvl: number, cx: number, cz: number) {
    const s = CHUNK << lvl;
    const dx = Math.max(cx * s - cam.x, 0, cam.x - (cx + 1) * s);
    const dz = Math.max(cz * s - cam.z, 0, cam.z - (cz + 1) * s);
    return Math.hypot(dx, dz);
  }

  private request(cam: THREE.Vector3, lvl: number, cx: number, cz: number): Node | undefined {
    const key = `${lvl}:${cx}:${cz}`;
    const n = this.nodes.get(key);
    if (n) n.used = this.frame;
    else if (!this.queued.has(key)) {
      this.queued.add(key);
      this.queue.push({ key, lvl, cx, cz, pri: this.dist(cam, lvl, cx, cz) });
    }
    return n;
  }

  private visit(cam: THREE.Vector3, lvl: number, cx: number, cz: number) {
    const own = this.request(cam, lvl, cx, cz);
    if (!own) return; // o pai continua a cobrir esta zona até existir
    if (lvl > 0 && this.dist(cam, lvl, cx, cz) < (CHUNK << lvl) * 0.95) {
      let ready = true;
      for (let i = 0; i < 4; i++)
        if (!this.request(cam, lvl - 1, cx * 2 + (i & 1), cz * 2 + (i >> 1))) ready = false;
      if (ready) {
        for (let i = 0; i < 4; i++) this.visit(cam, lvl - 1, cx * 2 + (i & 1), cz * 2 + (i >> 1));
        return;
      }
    }
    own.mesh.visible = true;
  }

  private lane(x: number, z: number, out: Lane): Lane {
    return this.terrain.lane?.(x, z, out) ?? Object.assign(out, { lat: 99, nx: 0, nz: 0 });
  }

  /** Cor da região e pesos das camadas num ponto; devolve a face de escorregamento. */
  private paint(x: number, z: number, ny: number, c: THREE.Color, mix: THREE.Vector4): number {
    const ws = this.terrain.weights(x, z, this.ws), tmp = this.tmp, mark = this.terrain.trackMark(x, z);
    const t = clamp01(0.5 + this.tint.get(x / 83, z / 83) * 0.7 + this.tint.get(x / 23, z / 23) * 0.35);
    c.setRGB(0, 0, 0);
    for (let k = 0; k < N_SURF; k++) {
      if (ws[k] === 0) continue;
      tmp.copy(this.cols[k]).lerp(this.alt[k], t);
      c.r += tmp.r * ws[k];
      c.g += tmp.g * ws[k];
      c.b += tmp.b * ws[k];
    }
    const loose = ws[S.areiaMole] + ws[S.duna];
    c.lerp(this.slopeCol, smoothstep(0.93, 0.78, ny) * (1 - loose - ws[S.areiaDura] * 0.75) * 0.75);
    c.lerp(this.markCol, mark * 0.9);
    mix.set(loose, ws[S.areiaDura], ws[S.pedra], mark);
    return smoothstep(0.9, 0.84, ny) * ws[S.duna] - ws[S.agua];
  }

  dispose() {
    for (const n of this.nodes.values()) n.mesh.geometry.dispose();
    this.mat.dispose();
    this.near.dispose();
  }

  private build(lvl: number, cx: number, cz: number): THREE.Mesh {
    const size = CHUNK << lvl, n = CHUNK_CELLS, step = size / n;
    const x0 = cx * size, z0 = cz * size, w = n + 3;
    const g = heightGrid(this.terrain, x0, z0, size, n);
    const v = n + 1, count = v * v + v * 4;
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
    const col = new Float32Array(count * 3), mix = new Float32Array(count * 4), lee = new Float32Array(count), lane = new Float32Array(count * 3), at: Lane = { lat: 99, nx: 0, nz: 0 };
    const c = new THREE.Color(), mx = new THREE.Vector4();
    let minY = Infinity, maxY = -Infinity;
    for (let j = 0; j < v; j++)
      for (let i = 0; i < v; i++) {
        const q = (j * v + i) * 3, a = (j + 1) * w + i + 1, h = g[a];
        minY = Math.min(minY, h);
        maxY = Math.max(maxY, h);
        const nx = g[a - 1] - g[a + 1], nz = g[a - w] - g[a + w], ny = 2 * step;
        const l = Math.hypot(nx, ny, nz);
        const x = x0 + i * step, z = z0 + j * step;
        pos[q] = i * step;
        pos[q + 1] = h;
        pos[q + 2] = j * step;
        nor[q] = nx / l;
        nor[q + 1] = ny / l;
        nor[q + 2] = nz / l;
        lee[q / 3] = this.paint(x, z, ny / l, c, mx);
        col[q] = c.r;
        col[q + 1] = c.g;
        col[q + 2] = c.b;
        mix.set([mx.x, mx.y, mx.z, mx.w], (q / 3) * 4);
        this.lane(x, z, at);
        lane[q] = at.lat;
        lane[q + 1] = at.nx;
        lane[q + 2] = at.nz;
      }
    // saia: tapa as fendas entre níveis de pormenor
    const drop = step * 1.6 + 0.5;
    for (let e = 0; e < 4; e++)
      for (let i = 0; i < v; i++) {
        const src = (e === 0 ? i : e === 1 ? n * v + i : e === 2 ? i * v : i * v + n) * 3;
        const dst = (v * v + e * v + i) * 3;
        for (let k = 0; k < 3; k++) {
          pos[dst + k] = pos[src + k];
          nor[dst + k] = nor[src + k];
          col[dst + k] = col[src + k];
          lane[dst + k] = lane[src + k];
        }
        for (let k = 0; k < 4; k++) mix[(dst / 3) * 4 + k] = mix[(src / 3) * 4 + k];
        lee[dst / 3] = lee[src / 3];
        pos[dst + 1] -= drop;
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aMix', new THREE.BufferAttribute(mix, 4));
    geo.setAttribute('aLee', new THREE.BufferAttribute(lee, 1));
    geo.setAttribute('aLane', new THREE.BufferAttribute(lane, 3));
    geo.setIndex(this.index);
    const mid = (minY - drop + maxY) / 2;
    geo.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(size / 2, mid, size / 2),
      Math.hypot(size / 2, size / 2, maxY - mid),
    );
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.position.set(x0, 0, z0);
    mesh.receiveShadow = true;
    mesh.castShadow = lvl <= 2;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }
}

function buildIndex(): Uint16Array {
  const n = CHUNK_CELLS, v = n + 1, out: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * v + i, b = a + 1, c = a + v, d = c + 1;
      out.push(a, c, b, b, c, d);
    }
  const edge = (e: number, i: number) => (e === 0 ? i : e === 1 ? n * v + i : e === 2 ? i * v : i * v + n);
  for (let e = 0; e < 4; e++)
    for (let i = 0; i < n; i++) {
      const a = edge(e, i), b = edge(e, i + 1), c = v * v + e * v + i, d = c + 1;
      if (e === 0 || e === 3) out.push(a, b, c, b, d, c);
      else out.push(a, c, b, b, c, d);
    }
  return new Uint16Array(out);
}
