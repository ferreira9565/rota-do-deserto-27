import * as THREE from 'three';
import type { Assets } from '../gfx/assets';
import { T, type N } from '../gfx/tsl';
import type { Sim } from '../physics/sim';
import type { Lane, Terrain } from './terrain';
import { groundMaterial, type GroundRegion, type NearZone } from './terrainMaterial';

/** Célula da malha da física (m), quadrados da malha próxima por célula e lado da zona. */
const CELL = 2, SUB = 16, CELLS = 16, SPAN = CELL * CELLS, V = CELLS + 1;
/** Marcas das rodas: 6,25 cm por ponto, no mesmo quadrado. */
const RES = 512, PX = SPAN / RES;
const half = THREE.DataUtils.toHalfFloat;
export type Corner = (x: number, z: number, out: { h: number; n: THREE.Vector3; c: THREE.Color; mix: THREE.Vector4; lee: number; lane: Lane }) => void;

/**
 * Chão em volta do carro com 12,5 cm de malha: assenta nos mesmos triângulos da física
 * e afunda de verdade onde as rodas passaram, com rebordo de areia dos dois lados.
 */
export class NearGround {
  readonly mesh: THREE.Mesh;
  readonly zone: NearZone;
  private tex: THREE.DataTexture[];
  private data = [0, 1, 2, 3].map(() => new Float32Array(V * V * 4));
  private marks = new Uint16Array(RES * RES * 2);
  private height = new Float32Array(RES * RES);
  private markTex: THREE.DataTexture;
  private org: N = T.uniform(new THREE.Vector2(1e9, 1e9));
  private last: { x: number; z: number; on: boolean }[] = [];
  private tmp = { h: 0, n: new THREE.Vector3(), c: new THREE.Color(), mix: new THREE.Vector4(), lee: 0, lane: { lat: 99, nx: 0, nz: 0 } as Lane };

  constructor(private corner: Corner, a: Assets, quality: number, uT: N, uCloud: N, region: GroundRegion) {
    this.tex = this.data.map((d) => {
      const t = new THREE.DataTexture(d, V, V, THREE.RGBAFormat, THREE.FloatType);
      t.needsUpdate = true;
      return t;
    });
    const mt = (this.markTex = new THREE.DataTexture(this.marks, RES, RES, THREE.RGFormat, THREE.HalfFloatType));
    mt.wrapS = mt.wrapT = THREE.RepeatWrapping;
    mt.minFilter = mt.magFilter = THREE.LinearFilter;
    mt.needsUpdate = true;
    this.zone = { center: this.org.add(SPAN / 2), half: SPAN / 2 - 0.02 };

    const n = CELLS * SUB, geo = new THREE.PlaneGeometry(SPAN, SPAN, n, n).rotateX(-Math.PI / 2).translate(SPAN / 2, 0, SPAN / 2);
    // vértice: interpola os três cantos do triângulo da física em que cai
    const local = T.positionGeometry.xz.div(CELL), ij = T.floor(local.min(CELLS - 0.001)), f = local.sub(ij), upper = f.x.add(f.y).greaterThan(1);
    const read = (k: number) => {
      const at = (x: number, y: number) => T.textureLoad(this.tex[k], T.ivec2(ij.add(T.vec2(x, y))));
      const b = at(1, 0), c = at(0, 1);
      return T.select(upper, at(1, 1).mul(f.x.add(f.y).sub(1)).add(b.mul(f.y.oneMinus())).add(c.mul(f.x.oneMinus())), at(0, 0).mul(f.x.add(f.y).oneMinus()).add(b.mul(f.x)).add(c.mul(f.y)));
    };
    const world = T.positionGeometry.xz.add(this.org), muv = (p: N) => p.div(SPAN);
    const edge = T.smoothstep(0, 1.2, T.min(T.min(T.positionGeometry.x, T.positionGeometry.z), T.min(T.positionGeometry.x.negate().add(SPAN), T.positionGeometry.z.negate().add(SPAN))));
    const A = read(0), mark = T.texture(mt, muv(world)).level(0).x.mul(edge);
    const P: N = T.positionWorld.xz, e = PX, h = (dx: number, dz: number) => T.texture(mt, muv(P.add(T.vec2(dx, dz)))).level(0).x;
    const mat = groundMaterial(a, {
      color: T.varying(read(1).xyz), mix: T.varying(read(2)), normal: T.varying(A.yzw), lee: T.varying(read(3).x), lane: T.varying(read(3).yzw),
      rut: { value: T.texture(mt, muv(P)).level(0).xy, slope: T.vec2(h(e, 0).sub(h(-e, 0)), h(0, e).sub(h(0, -e))).div(2 * e) },
    }, quality, uT, uCloud, region);
    mat.positionNode = T.vec3(world.x, A.x.add(mark), world.y);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
  }

  /** Recentra a zona no carro e apaga as marcas que ficaram para trás. */
  follow(x: number, z: number) {
    const ox = Math.round(x / CELL) * CELL - SPAN / 2, oz = Math.round(z / CELL) * CELL - SPAN / 2, o = this.org.value as THREE.Vector2;
    if (ox === o.x && oz === o.y) return;
    const k = this.tmp, [A, B, C, D] = this.data;
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) {
        this.corner(ox + i * CELL, oz + j * CELL, k);
        const q = (j * V + i) * 4;
        A[q] = k.h; A[q + 1] = k.n.x; A[q + 2] = k.n.y; A[q + 3] = k.n.z;
        B[q] = k.c.r; B[q + 1] = k.c.g; B[q + 2] = k.c.b;
        C[q] = k.mix.x; C[q + 1] = k.mix.y; C[q + 2] = k.mix.z; C[q + 3] = k.mix.w;
        D[q] = k.lee; D[q + 1] = k.lane.lat; D[q + 2] = k.lane.nx; D[q + 3] = k.lane.nz;
      }
    for (const t of this.tex) t.needsUpdate = true;
    // textura circular: limpa só as faixas que entram
    const dx = Math.round((ox - o.x) / PX), dz = Math.round((oz - o.y) / PX), M = RES - 1;
    if (Math.abs(dx) >= RES || Math.abs(dz) >= RES) {
      this.marks.fill(0);
      this.height.fill(0);
    } else {
      const wipe = (i: number, j: number) => {
        const q = (j & M) * RES + (i & M);
        this.height[q] = this.marks[q * 2] = this.marks[q * 2 + 1] = 0;
      };
      const i0 = Math.round(ox / PX), j0 = Math.round(oz / PX);
      for (let a = 0; a < Math.abs(dx); a++) for (let j = 0; j < RES; j++) wipe(dx > 0 ? i0 + RES - 1 - a : i0 + a, j);
      for (let a = 0; a < Math.abs(dz); a++) for (let i = 0; i < RES; i++) wipe(i, dz > 0 ? j0 + RES - 1 - a : j0 + a);
    }
    this.markTex.needsUpdate = true;
    o.set(ox, oz);
  }

  /** Grava a passagem de cada roda: sulco, rebordo e relevo do piso. */
  press(sim: Sim) {
    const wheels = sim.spec.bike ? [sim.wheels[0], sim.wheels[2]] : sim.wheels, w = sim.spec.wheelWidth / 2;
    let any = false;
    wheels.forEach((o, i) => {
      const c = o.contact, l = (this.last[i] ??= { x: 0, z: 0, on: false });
      if (!o.grounded) {
        l.on = false;
        return;
      }
      const dx = c.x - l.x, dz = c.z - l.z, d = Math.hypot(dx, dz);
      if (l.on && d < 0.05) return;
      if (l.on && d < 3) {
        const sink = Math.max((o as { sink?: number }).sink ?? o.soft * 0.05, 0.004 + Math.abs(o.slip) * 0.003);
        this.stroke(l.x, l.z, dx / d, dz / d, d, w, Math.min(0.26, sink), 0.35 + Math.min(0.65, o.soft * 0.6 + Math.abs(o.slip) * 0.08 + o.dust * 0.15));
        any = true;
      }
      l.x = c.x;
      l.z = c.z;
      l.on = true;
    });
    if (any) this.markTex.needsUpdate = true;
  }

  private stroke(x: number, z: number, ux: number, uz: number, len: number, w: number, deep: number, fresh: number) {
    const reach = w + 0.05 + Math.min(0.24, deep * 2.2), M = RES - 1, o = this.org.value as THREE.Vector2, pad = reach + PX;
    const x1 = x + ux * len, z1 = z + uz * len;
    for (let j = Math.floor((Math.min(z, z1) - pad) / PX); j <= (Math.max(z, z1) + pad) / PX; j++)
      for (let i = Math.floor((Math.min(x, x1) - pad) / PX); i <= (Math.max(x, x1) + pad) / PX; i++) {
        const px = (i + 0.5) * PX, pz = (j + 0.5) * PX;
        if (px < o.x || pz < o.y || px > o.x + SPAN || pz > o.y + SPAN) continue;
        const a = (px - x) * ux + (pz - z) * uz, s = Math.abs((pz - z) * ux - (px - x) * uz);
        if (a < -PX || a > len + PX || s > reach) continue;
        const q = (j & M) * RES + (i & M), was = this.height[q];
        let h: number, f: number;
        if (s < w) {
          // tacos do pneu marcados no fundo do sulco
          const lug = Math.sin((px * ux + pz * uz) * 24 + (s / w) * 2.4) > 0.25 ? 0.16 : 0;
          h = Math.min(was, -deep * (1 - lug) * Math.min(1, (w - s) / (w * 0.22) + 0.35));
          f = fresh;
        } else {
          const t = (s - w) / (reach - w), rag = 0.75 + 0.5 * Math.abs(Math.sin(px * 31.7 + pz * 17.3) * Math.sin(px * 9.1 - pz * 23.9));
          if (was < -0.01) continue;
          h = Math.max(was, deep * 0.42 * rag * Math.sin(Math.min(1, t * 1.5 + 0.12) * Math.PI * 0.5) * (1 - t) * 1.6);
          f = fresh * 0.5 * (1 - t);
        }
        this.height[q] = h;
        this.marks[q * 2] = half(h);
        if (f > THREE.DataUtils.fromHalfFloat(this.marks[q * 2 + 1])) this.marks[q * 2 + 1] = half(f);
      }
  }

  dispose() {
    for (const t of this.tex) t.dispose();
    this.markTex.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
export type { Terrain };
