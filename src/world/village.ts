import * as THREE from 'three';
import { MeshPhysicalNodeMaterial } from 'three/webgpu';
import { makeRng } from '../core/rng';
import type { Assets } from '../gfx/assets';
import { noiseTexture } from '../gfx/noise';
import { T, type N } from '../gfx/tsl';
import type { StageTerrain } from './stageTerrain';
import type { House } from './terrain';

type V3 = [number, number, number];
/** Tipos de superfície: reboco, telha, madeira ou metal pintado, vidro escuro. */
const enum K { Wall, Tile, Paint, Glass }
interface Opening { x: number; y: number; w: number; h: number; door?: boolean; color: THREE.Color; frame?: THREE.Color }

/** Junta faces de casas inteiras numa só malha, com cor, tipo e altura acima do chão. */
class Builder {
  pos: number[] = []; nor: number[] = []; col: number[] = []; kind: number[] = []; high: number[] = []; idx: number[] = [];
  private m = new THREE.Matrix4();
  private ground = 0;
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();

  at(m: THREE.Matrix4, ground: number) {
    this.m.copy(m);
    this.ground = ground;
  }
  /** Quadrilátero visto de fora no sentido contrário ao dos ponteiros. */
  quad(p: V3[], c: THREE.Color, k: K) {
    const s = this.pos.length / 3;
    this.n.crossVectors(this.a.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]), this.b.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2])).normalize().transformDirection(this.m);
    for (const q of p) {
      this.v.set(...q).applyMatrix4(this.m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.nor.push(this.n.x, this.n.y, this.n.z);
      this.col.push(c.r, c.g, c.b);
      this.kind.push(k);
      this.high.push(this.v.y - this.ground);
    }
    this.idx.push(s, s + 1, s + 2);
    if (p.length > 3) this.idx.push(s, s + 2, s + 3);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: THREE.Color, k: K, skip = '') {
    const q = (n: string, p: V3[]) => skip.includes(n) || this.quad(p, c, k);
    q('e', [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]);
    q('o', [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
    q('s', [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    q('n', [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]);
    q('c', [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]);
    q('b', [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
  }
  /** Parede com vãos recuados. `f` leva (ao longo, altura, para dentro) ao espaço da casa. */
  wall(f: (u: number, y: number, d: number) => V3, L: number, y0: number, y1: number, list: Opening[], c: THREE.Color, deep = 0.2) {
    const quad = (u0: number, v0: number, u1: number, v1: number, d = 0, col = c, k = K.Wall) => u1 > u0 && v1 > v0 && this.quad([f(u0, v0, d), f(u1, v0, d), f(u1, v1, d), f(u0, v1, d)], col, k);
    let u = -L / 2;
    for (const o of [...list].sort((p, q) => p.x - q.x)) {
      const a = o.x - o.w / 2, b = o.x + o.w / 2, t = o.y + o.h;
      if (a < u + 0.1 || b > L / 2 - 0.1 || t > y1 - 0.1) continue;
      quad(u, y0, a, y1);
      quad(a, y0, b, o.y);
      quad(a, t, b, y1);
      const e = c.clone().multiplyScalar(0.8);
      this.quad([f(a, o.y, 0), f(a, o.y, deep), f(a, t, deep), f(a, t, 0)], e, K.Wall);
      this.quad([f(b, o.y, deep), f(b, o.y, 0), f(b, t, 0), f(b, t, deep)], e, K.Wall);
      this.quad([f(a, t, deep), f(b, t, deep), f(b, t, 0), f(a, t, 0)], e.clone().multiplyScalar(0.7), K.Wall);
      this.quad([f(a, o.y, 0), f(b, o.y, 0), f(b, o.y, deep), f(a, o.y, deep)], c, K.Wall);
      if (o.door) {
        quad(a, o.y, b, t, deep, o.color, K.Paint);
        quad(o.x - 0.012, o.y, o.x + 0.012, t, deep - 0.01, o.color.clone().multiplyScalar(0.35), K.Paint);
      } else {
        quad(a, o.y, b, t, deep, new THREE.Color('#1a2023'), K.Glass);
        for (const [p, q, r, s] of [[a, o.y, b, o.y + 0.05], [a, t - 0.05, b, t], [a, o.y, a + 0.05, t], [b - 0.05, o.y, b, t], [o.x - 0.025, o.y, o.x + 0.025, t]]) quad(p, q, r, s, deep - 0.03, o.color, K.Paint);
      }
      if (o.frame) for (const [p, q, r, s] of [[a - 0.14, t, b + 0.14, t + 0.14], [a - 0.14, o.door ? o.y : o.y - 0.14, a, t], [b, o.door ? o.y : o.y - 0.14, b + 0.14, t], ...(o.door ? [] : [[a, o.y - 0.14, b, o.y]])]) quad(p, q, r, s, -0.025, o.frame);
      u = b;
    }
    quad(u, y0, L / 2, y1);
  }
}

/** As quatro paredes de um bloco, pela ordem frente, trás, direita, esquerda. */
function walls(b: Builder, w: number, d: number, y0: number, y1: number, sets: Opening[][], c: THREE.Color, batter = 0) {
  const X = w / 2, Z = d / 2, H = y1 - y0, k = (y: number) => 1 - (batter * (y - y0)) / H;
  // a frente fica do lado -x: é o lado virado à rua
  b.wall((u, y, i) => [(-X + i) * k(y), y, u * k(y)], d, y0, y1, sets[0], c);
  b.wall((u, y, i) => [(X - i) * k(y), y, -u * k(y)], d, y0, y1, sets[1], c);
  b.wall((u, y, i) => [u * k(y), y, (Z - i) * k(y)], w, y0, y1, sets[2], c);
  b.wall((u, y, i) => [-u * k(y), y, (-Z + i) * k(y)], w, y0, y1, sets[3], c);
}

const pick = <V>(r: () => number, l: readonly V[]): V => l[Math.floor(r() * l.length)];
const C = (c: string) => new THREE.Color(c);

/** Casa algarvia: cal, soco e molduras de cor, telha ou açoteia com platibanda, chaminé. */
function algarve(b: Builder, h: House, r: () => number) {
  const { w, d } = h, H = h.h, wall = C('#eaf2f2').multiplyScalar(0.9 + h.tint * 0.1), band = C(pick(r, ['#4d79a8', '#c79a3b', '#8f9499', '#a8553a', '#5b7d5c'])), wood = C(pick(r, ['#3f5f46', '#5c3a26', '#2f5470', '#7a2f26']));
  const two = H > 5, rows = two ? 2 : 1, sets: Opening[][] = [0, 1, 2, 3].map((s) => {
    const L = s < 2 ? d : w, n = Math.max(1, Math.floor(L / 2.7)), o: Opening[] = [];
    for (let f = 0; f < rows; f++)
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * (L / n) + (r() - 0.5) * 0.3, door = s === 0 && f === 0 && i === Math.floor(n / 2);
        if (!door && r() < (s === 0 ? 0.08 : 0.4)) continue;
        o.push(door ? { x, y: 0.12, w: 1.05, h: 2.1, door: true, color: wood, frame: band } : { x, y: 1.0 + f * 2.9, w: 0.95, h: 1.15, color: C('#e9e4d8'), frame: band });
      }
    return o;
  });
  // um só piso de vãos por parede: o segundo piso é outra faixa
  const mid = two ? 2.95 : H;
  walls(b, w, d, -1.2, mid, sets.map((s) => s.filter((o) => o.y < 2.5)), wall);
  if (two) walls(b, w, d, mid, H, sets.map((s) => s.filter((o) => o.y > 2.5)), wall);
  const X = w / 2 + 0.03, Z = d / 2 + 0.03;
  for (const [x0, z0, x1, z1, s] of [[-X, -Z, -X, Z, 'o'], [X, -Z, X, Z, 'e'], [-X, Z, X, Z, 's'], [-X, -Z, X, -Z, 'n']] as const)
    if (s !== 'o') b.box(x0, -1, z0, x1, 0.55, z1, band, K.Wall, 'eonsbc'.replace(s, ''));
  const tile = C(pick(r, ['#b5603c', '#a9573a', '#bd7048']));
  if (r() < 0.68) {
    // telhado de duas águas, cumeeira ao longo do lado maior
    const alongZ = d > w, a = (alongZ ? d : w) / 2 + 0.25, e = (alongZ ? w : d) / 2 + 0.38, top = H + e * 0.42, y = H - 0.12, P = (p: number, yy: number, q: number): V3 => (alongZ ? [q, yy, -p] : [p, yy, q]);
    b.quad([P(-a, y, e), P(a, y, e), P(a, top, 0), P(-a, top, 0)], tile, K.Tile);
    b.quad([P(a, y, -e), P(-a, y, -e), P(-a, top, 0), P(a, top, 0)], tile, K.Tile);
    b.quad([P(-a, y - 0.1, e), P(a, y - 0.1, e), P(a, y, e), P(-a, y, e)], tile, K.Tile);
    b.quad([P(a, y - 0.1, -e), P(-a, y - 0.1, -e), P(-a, y, -e), P(a, y, -e)], tile, K.Tile);
    b.quad([P(-a, y - 0.1, -e), P(a, y - 0.1, -e), P(a, y - 0.1, e), P(-a, y - 0.1, e)], wall, K.Wall);
    const g = a - 0.25;
    b.quad([P(g, H - 0.1, e - 0.38), P(g, H - 0.1, -e + 0.38), P(g, top - 0.16, 0)], wall, K.Wall);
    b.quad([P(-g, H - 0.1, -e + 0.38), P(-g, H - 0.1, e - 0.38), P(-g, top - 0.16, 0)], wall, K.Wall);
  } else parapet(b, w, d, H, 0.55, 0.22, band.clone().lerp(wall, 0.35), C('#c9b295'));
  // chaminé rendilhada
  const cx = w * 0.24, cz = d * (r() - 0.5) * 0.5, ct = H + 1.5;
  b.box(cx - 0.3, H - 0.3, cz - 0.3, cx + 0.3, ct, cz + 0.3, wall, K.Wall, 'b');
  for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) b.box(cx + i * 0.17 - 0.03, ct - 0.45, cz + s * 0.3 - 0.01, cx + i * 0.17 + 0.03, ct - 0.1, cz + s * 0.3 + 0.01, C('#2a2624'), K.Paint);
  b.box(cx - 0.37, ct, cz - 0.37, cx + 0.37, ct + 0.1, cz + 0.37, wall, K.Wall);
  b.box(cx - 0.18, ct + 0.1, cz - 0.18, cx + 0.18, ct + 0.3, cz + 0.18, wall, K.Wall, 'b');
}

function parapet(b: Builder, w: number, d: number, H: number, up: number, t: number, c: THREE.Color, floor: THREE.Color, k = 1) {
  const X = (w / 2) * k, Z = (d / 2) * k;
  b.quad([[-X, H - 0.02, Z], [X, H - 0.02, Z], [X, H - 0.02, -Z], [-X, H - 0.02, -Z]], floor, K.Wall);
  b.box(-X, H, -Z, -X + t, H + up, Z, c, K.Wall, 'b');
  b.box(X - t, H, -Z, X, H + up, Z, c, K.Wall, 'b');
  b.box(-X + t, H, -Z, X - t, H + up, -Z + t, c, K.Wall, 'beo');
  b.box(-X + t, H, Z - t, X - t, H + up, Z, c, K.Wall, 'beo');
}

/** Cimo de parede de barro, gasto pela chuva: aos troços, com a altura a variar. */
function worn(b: Builder, x0: number, z0: number, x1: number, z1: number, H: number, up: number, t: number, c: THREE.Color, r: () => number) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0, n = Math.max(3, Math.round(L / 0.55)), hs: number[] = [];
  for (let i = 0; i <= n; i++) hs.push(H + up + (r() - 0.5) * 0.09 - (r() < 0.12 ? 0.1 : 0));
  const P = (i: number, y: number, d: number): V3 => (alongX ? [x0 + (L * i) / n, y, z0 + d] : [x0 + d, y, z0 + (L * i) / n]);
  for (let i = 0; i < n; i++) {
    const [p, q] = [hs[i], hs[i + 1]], f = (l: V3[]) => b.quad(alongX ? l : [...l].reverse(), c, K.Wall);
    f([P(i, H, t), P(i + 1, H, t), P(i + 1, q - 0.03, t), P(i, p - 0.03, t)]);
    f([P(i + 1, H, 0), P(i, H, 0), P(i, p - 0.03, 0), P(i + 1, q - 0.03, 0)]);
    // o lombo é arredondado: duas águas baixas
    f([P(i, p - 0.03, t), P(i + 1, q - 0.03, t), P(i + 1, q + 0.03, t / 2), P(i, p + 0.03, t / 2)]);
    f([P(i, p + 0.03, t / 2), P(i + 1, q + 0.03, t / 2), P(i + 1, q - 0.03, 0), P(i, p - 0.03, 0)]);
  }
}

/** Casa de taipa: paredes a estreitar, vãos pequenos com grade, vigas à vista, merlões nos cantos. */
function taipa(b: Builder, h: House, r: () => number, red: number) {
  const { w, d, h: H } = h, wall = C('#a37c5e').lerp(C('#c9a684'), h.tint).lerp(C('#a4563c'), red), rim = wall.clone().multiplyScalar(0.9).lerp(C('#e6cfae'), r() < 0.3 ? 0.55 : 0);
  const metal = C(pick(r, ['#3c6b72', '#2f5d8a', '#4f7a4a', '#7c3a2a', '#8a7a5a'])), frame = r() < 0.45 ? C(pick(r, ['#efe3cb', '#4f86a8', '#d9c08a'])) : undefined, bt = 0.05, two = H > 5;
  const sets = (f: number) => [0, 1, 2, 3].map((s) => {
    const L = s < 2 ? d : w, n = Math.max(1, Math.floor(L / 3)), o: Opening[] = [];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * (L / n) + (r() - 0.5) * 0.5, door = s === 0 && f === 0 && i === Math.floor(h.tint * n);
      if (door) o.push({ x, y: 0.1, w: 1.25, h: 2.15, door: true, color: metal, frame });
      else if (r() < (s === 0 ? 0.8 : 0.4)) o.push({ x, y: 1.25 + f * 3.1, w: 0.6, h: 0.8, color: metal, frame });
    }
    return o;
  });
  const mid = two ? 3.2 : H;
  walls(b, w, d, -1.2, mid, sets(0), wall, two ? 0 : bt);
  if (two) walls(b, w, d, mid, H, sets(1), wall, bt);
  const k = 1 - bt;
  const X = (w / 2) * k, Z = (d / 2) * k;
  b.quad([[-X, H - 0.02, Z], [X, H - 0.02, Z], [X, H - 0.02, -Z], [-X, H - 0.02, -Z]], wall.clone().multiplyScalar(0.92), K.Wall);
  for (const z of [-Z, Z - 0.28]) worn(b, -X, z, X, z, H, 0.42, 0.28, rim, r);
  for (const x of [-X, X - 0.28]) worn(b, x, -Z, x, Z, H, 0.42, 0.28, rim, r);
  // no terraço: casota da escada, e roupa ou esteiras a secar
  if (r() < 0.45) {
    const sx = X * 0.35, sz = (r() < 0.5 ? -1 : 1) * (Z - 1.35);
    b.box(sx - 1.1, H - 0.1, sz - 1, sx + 1.1, H + 1.95, sz + 1, wall, K.Wall, 'bc');
    b.quad([[sx - 1.2, H + 1.9, sz + 1.1], [sx + 1.2, H + 2.06, sz + 1.1], [sx + 1.2, H + 2.06, sz - 1.1], [sx - 1.2, H + 1.9, sz - 1.1]], rim, K.Wall);
    b.box(sx - 1.13, H + 0.02, sz - 0.4, sx - 1.09, H + 1.7, sz + 0.4, metal, K.Paint, 'eb');
  }
  if (r() < 0.35) {
    const z = Z * (r() - 0.5), cloth = C(pick(r, ['#8c3b2c', '#d9cdb4', '#3f5f7a', '#b0803a']));
    b.box(-X + 0.02, H + 0.05, z - 0.9, -X - 0.05, H + 0.5, z + 0.9, cloth, K.Paint, 'b');
    b.box(-X - 0.05, H - 0.85, z - 0.9, -X - 0.02, H + 0.5, z + 0.9, cloth, K.Paint, 'b');
  }
  // goteiras de madeira, com a água da chuva a escorrer pela parede
  for (let i = 0; i < 2; i++) {
    const x = (r() - 0.5) * w * 0.7, s = i ? 1 : -1;
    b.box(x - 0.07, H + 0.02, s > 0 ? Z - 0.1 : -Z - 0.5, x + 0.07, H + 0.14, s > 0 ? Z + 0.5 : -Z + 0.1, C('#5d4430'), K.Paint);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const px = x * (X - 0.22), pz = z * (Z - 0.22);
    b.box(px - 0.24, H + 0.4, pz - 0.24, px + 0.24, H + 0.72, pz + 0.24, rim, K.Wall, 'b');
    b.box(px - 0.13, H + 0.72, pz - 0.13, px + 0.13, H + 0.95, pz + 0.13, rim, K.Wall, 'b');
  }
  const wood = C('#5d4430');
  for (let i = 0, n = Math.floor(d / 0.95); i < n; i++) {
    const z = (i - (n - 1) / 2) * 0.95;
    b.box(-X - 0.32, H - 0.34, z - 0.07, -X + 0.1, H - 0.2, z + 0.07, wood, K.Paint, 'e');
  }
  if (r() < 0.4) {
    // antena parabólica
    const x = X * 0.4, z = Z * (r() - 0.5), y = H + 1.05, n = 10, white = C('#d6d6d0');
    b.box(x - 0.03, H, z - 0.03, x + 0.03, y, z + 0.03, C('#8a8a86'), K.Paint, 'b');
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, e = ((i + 1) / n) * 6.283, R = 0.45, p = (q: number): V3 => [x - 0.16 + Math.sin(q) * R * 0.35, y + Math.sin(q) * R, z + Math.cos(q) * R];
      b.quad([[x + 0.05, y, z], p(a), p(e)], white, K.Paint);
      b.quad([[x + 0.06, y, z], p(e), p(a)], white, K.Paint);
    }
  }
}

/** Torre sineira (Algarve) ou minarete. */
function tower(b: Builder, h: House, white: boolean, red: number) {
  const { w, h: H } = h, wall = white ? C('#eaf2f2') : C('#b58c6b').lerp(C('#a4563c'), red), band = white ? C('#c79a3b') : C('#ead9ba'), dark = C('#211c19'), S = w / 2;
  const slot = (y: number, s: number): Opening => ({ x: 0, y, w: s, h: white ? 1.7 : 0.9, color: C('#3f5a5e'), frame: band });
  walls(b, w, w, -1.2, H * 0.55, [[{ x: 0, y: 0.1, w: 1, h: 2.1, door: true, color: C('#5c3a26'), frame: band }], [], [], []], wall);
  walls(b, w, w, H * 0.55, H, [0, 1, 2, 3].map(() => [slot(H * 0.62, white ? 1.1 : 0.55)]), wall);
  for (const y of [H * 0.55, H]) b.box(-S - 0.12, y - 0.12, -S - 0.12, S + 0.12, y + 0.14, S + 0.12, band, K.Wall);
  if (white) {
    for (const [p, q] of [[[-S, S], [S, S]], [[S, S], [S, -S]], [[S, -S], [-S, -S]], [[-S, -S], [-S, S]]]) b.quad([[p[0], H + 0.14, p[1]], [q[0], H + 0.14, q[1]], [0, H + 2.3, 0]], wall, K.Wall);
    b.box(-0.03, H + 2.2, -0.03, 0.03, H + 3.1, 0.03, dark, K.Paint);
    b.box(-0.03, H + 2.7, -0.26, 0.03, H + 2.76, 0.26, dark, K.Paint);
  } else {
    parapet(b, w, w, H + 0.14, 0.5, 0.25, wall, wall);
    const s = S * 0.42;
    b.box(-s, H, -s, s, H + 2.2, s, wall, K.Wall, 'b');
    for (const [p, q] of [[[-s, s], [s, s]], [[s, s], [s, -s]], [[s, -s], [-s, -s]], [[-s, -s], [-s, s]]]) b.quad([[p[0], H + 2.2, p[1]], [q[0], H + 2.2, q[1]], [0, H + 3.2, 0]], band, K.Wall);
    b.box(-0.03, H + 3.1, -0.03, 0.03, H + 4, 0.03, C('#b08d3a'), K.Paint);
  }
}

/** Todas as casas de uma etapa numa só malha. */
export function village(t: StageTerrain, assets: Assets): THREE.Mesh | null {
  if (!t.houses.length) return null;
  const b = new Builder(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), region = t.stage.gen!.regiao, white = region === 'algarve', red = region === 'marraquexe' ? 0.8 : region === 'merzouga' ? 0.3 : 0;
  t.houses.forEach((h, i) => {
    const r = makeRng(t.seed * 31 + i), y = t.height(h.x, h.z), k = t.track.nearest(h.x, h.z, { dist: 0, s: 0, side: 0 });
    // a porta dá para a rua: roda meia volta quando a casa está do outro lado
    b.at(m.compose(new THREE.Vector3(h.x, y, h.z), q.setFromAxisAngle(Y, h.rot + (k.side > 0 ? 0 : Math.PI)), new THREE.Vector3(1, 1, 1)), y);
    if (h.tower) tower(b, h, white, red);
    else if (white) algarve(b, h, r);
    else taipa(b, h, r, red);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(b.kind, 1));
  g.setAttribute('aHigh', new THREE.Float32BufferAttribute(b.high, 1));
  g.setIndex(b.idx);
  g.computeBoundingSphere();
  const o = new THREE.Mesh(g, plaster(assets, white));
  o.castShadow = o.receiveShadow = true;
  return o;
}

/** Paredes e telhas fotografadas, com a cor da casa, manchas e terra salpicada junto ao chão. */
function plaster(a: Assets, white: boolean) {
  const m = new MeshPhysicalNodeMaterial({ metalness: 0, side: THREE.DoubleSide, specularIntensity: 0.5 }), noise = noiseTexture();
  const all: N = T.Fn(() => {
    const P = T.positionWorld, n = T.normalize(T.normalWorldGeometry).toVar(), k = T.attribute('aKind', 'float'), y = T.attribute('aHigh', 'float'), tint = T.vertexColor().rgb;
    const isWall = T.step(k, 0.5), isTile = T.step(0.5, k).mul(T.step(k, 1.5)), glass = T.step(2.5, k);
    // coordenada ao longo da parede
    const along = T.normalize(T.vec2(n.z, n.x.negate()).add(T.vec2(1e-4, 0))), flat = T.smoothstep(0.6, 0.8, n.y), u = T.mix(P.xz.dot(along), P.x, flat), v = T.mix(P.y, P.z, flat), uv = T.vec2(u, v);
    const big = T.texture(noise, uv.mul(0.05)), run = T.texture(noise, T.vec2(u.mul(0.35), v.mul(0.03)));
    // fotografias de parede a sério: no deserto, taipa com o reboco a cair e, às manchas, pedra à vista; no Algarve, cal
    const look = (l: number, at: N, s: number) => (a.walls ? ([0, 1] as const).map((i) => T.texture(a.walls![i], at.div(s)).depth(T.int(l)).toVar()) : [T.texture(a.groundColor, at.mul(0.42)).depth(T.int(2)), T.texture(a.groundRelief, at.mul(0.42)).depth(T.int(2))]) as [N, N];
    const [c0, r0] = look(white ? 2 : 0, uv, white ? 2.6 : 2.3), [c1, r1] = white ? [c0, r0] : look(1, uv.add(0.37), 2.5), old = white ? T.float(0) : T.smoothstep(0.47, 0.62, T.texture(noise, P.xz.mul(0.009)).x.mul(0.45).add(big.z.mul(0.3)).add(c0.w.mul(0.25)));
    const c = T.mix(c0, c1, old), r = T.mix(r0, r1, old), grain = T.mix(T.vec3(1), c.rgb.mul(4), white ? 0.34 : 0.85), dirt = T.smoothstep(white ? 0.9 : 0.6, 0, y.add(big.y.sub(0.5).mul(1.3))).mul(white ? 0.42 : 0.3);
    const wall = tint.mul(grain).mul(big.x.sub(0.5).mul(white ? 0.16 : 0.4).add(1)).mul(run.y.sub(0.5).mul(white ? 0.16 : 0.3).add(1)).toVar();
    if (!white) {
      // taipa: fiadas de 80 cm com a junta gasta, furos das traves do taipal e reboco caído às manchas
      const lift = v.div(0.82).add(big.x.sub(0.5).mul(0.5)), f = T.fract(lift), id = T.floor(lift), spot = T.texture(noise, uv.mul(0.16)), cell = u.div(1.9).add(T.hash(id.add(500)).mul(0.8));
      const joint = T.smoothstep(0.09, 0, T.min(f, f.oneMinus())).mul(T.smoothstep(0.36, 0.56, run.x)), hole = T.smoothstep(0.055, 0.035, T.vec2(T.fract(cell).sub(0.5).mul(1.9), f.sub(0.5).mul(0.82)).length()).mul(flat.oneMinus());
      const bare = T.smoothstep(0.56, 0.62, spot.z.mul(0.7).add(spot.y.mul(0.3))), straw = T.texture(noise, uv.mul(T.vec2(0.9, 2.4))).y.sub(0.5).mul(0.7);
      wall.mulAssign(joint.mul(0.18).oneMinus().mul(T.hash(id.add(300)).sub(0.5).mul(0.14).add(1)).mul(hole.mul(0.6).oneMinus()));
      wall.assign(T.mix(wall, wall.mul(T.vec3(0.8, 0.74, 0.68)).mul(straw.add(1)), bare.mul(0.8)));
    }
    wall.assign(T.mix(wall, wall.mul(T.vec3(0.62, 0.47, 0.36)), dirt));
    // telha de canudo, com os canais a descer a água do telhado
    const down = T.vec2(along.y, along.x.negate()), t0 = T.vec2(P.xz.dot(along), P.xz.dot(down).div(n.y.max(0.3))), [tc, tr] = look(3, t0, 2.5);
    const tile = tint.mul(tc.rgb.mul(4)).mul(big.x.sub(0.5).mul(0.5).add(1));
    const col = T.select(isTile.greaterThan(0.5), tile, T.select(isWall.greaterThan(0.5), wall, tint.mul(big.x.mul(0.3).add(0.85))));
    const s = T.vec3(along.x, 0, along.y);
    const bump = s.mul(r.x.mul(2).sub(1)).add(T.vec3(0, r.y.mul(2).sub(1), 0)).mul(isWall).mul(white ? 0.55 : 1.1).add(s.mul(tr.x.mul(2).sub(1)).add(T.vec3(down.x, 0, down.y).mul(tr.y.mul(2).sub(1))).mul(isTile).mul(1.1));
    const shut = T.select(isTile.greaterThan(0.5), tr.w, T.select(isWall.greaterThan(0.5), T.mix(T.float(1), r.w, white ? 0.5 : 0.9), T.float(1)));
    return T.mat3(T.normalize(n.add(bump)), col, T.vec3(T.mix(T.mix(T.float(0.92), T.float(0.55), T.step(1.5, k)), 0.12, glass), shut, 0));
  })().toVar('casa');
  m.normalNode = T.normalize(T.cameraViewMatrix.mul(T.vec4(all.element(0), 0)).xyz);
  m.colorNode = all.element(1);
  m.roughnessNode = all.element(2).x;
  m.aoNode = all.element(2).y;
  return m;
}
