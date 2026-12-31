import { clamp01 } from '../core/math';

export interface Nearest { dist: number; s: number; side: number }

/** Linha central da pista, amostrada a passo constante, com procura rápida do ponto mais próximo. */
export class Track {
  readonly x: Float32Array;
  readonly z: Float32Array;
  /** Perfil de altura alisado, preenchido pelo terreno. */
  readonly h: Float32Array;
  readonly n: number;
  readonly length: number;
  readonly step: number;
  private grid = new Map<number, number[]>();
  private static CELL = 32;

  constructor(points: [number, number][], readonly closed: boolean, step = 4, readonly reach = 26) {
    // Catmull-Rom densa, depois reamostragem por comprimento de arco
    const P = points, m = P.length;
    const at = (i: number) => (closed ? P[((i % m) + m) % m] : P[Math.min(m - 1, Math.max(0, i))]);
    const dx: number[] = [], dz: number[] = [];
    const segs = closed ? m : m - 1;
    for (let i = 0; i < segs; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const k = Math.max(8, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.5));
      for (let j = 0; j < k; j++) {
        const t = j / k, t2 = t * t, t3 = t2 * t;
        const f = (q: 0 | 1) =>
          0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
        dx.push(f(0));
        dz.push(f(1));
      }
    }
    const end = closed ? P[0] : P[m - 1];
    dx.push(end[0]);
    dz.push(end[1]);
    const cum = [0];
    for (let i = 1; i < dx.length; i++) cum.push(cum[i - 1] + Math.hypot(dx[i] - dx[i - 1], dz[i] - dz[i - 1]));
    this.length = cum[cum.length - 1];
    const cells = Math.round(this.length / step);
    this.step = this.length / cells;
    this.n = closed ? cells : cells + 1;
    this.x = new Float32Array(this.n);
    this.z = new Float32Array(this.n);
    this.h = new Float32Array(this.n);
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const s = i * this.step;
      while (j < cum.length - 2 && cum[j + 1] < s) j++;
      const t = clamp01((s - cum[j]) / (cum[j + 1] - cum[j] || 1));
      this.x[i] = dx[j] + (dx[j + 1] - dx[j]) * t;
      this.z[i] = dz[j] + (dz[j + 1] - dz[j]) * t;
    }
    const C = Track.CELL, r = reach + this.step;
    for (let i = 0; i < this.n; i++) {
      for (let cx = Math.floor((this.x[i] - r) / C); cx <= Math.floor((this.x[i] + r) / C); cx++)
        for (let cz = Math.floor((this.z[i] - r) / C); cz <= Math.floor((this.z[i] + r) / C); cz++) {
          const key = this.key(cx, cz);
          const list = this.grid.get(key);
          if (list) list.push(i);
          else this.grid.set(key, [i]);
        }
    }
  }

  private key(cx: number, cz: number) {
    return (cx + 32768) * 65536 + (cz + 32768);
  }

  next(i: number) {
    return this.closed ? (i + 1) % this.n : Math.min(this.n - 1, i + 1);
  }

  /** Ponto mais próximo; dist = Infinity para lá de `reach`. */
  nearest(px: number, pz: number, out: Nearest): Nearest {
    const list = this.grid.get(this.key(Math.floor(px / Track.CELL), Math.floor(pz / Track.CELL)));
    out.dist = Infinity;
    if (!list) return out;
    let best = Infinity;
    for (let q = 0; q < list.length; q++) {
      const i = list[q], k = this.next(i);
      if (k === i) continue;
      const ax = this.x[i], az = this.z[i];
      const ex = this.x[k] - ax, ez = this.z[k] - az;
      const t = clamp01(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez));
      const rx = px - ax - ex * t, rz = pz - az - ez * t;
      const d2 = rx * rx + rz * rz;
      if (d2 < best) {
        best = d2;
        out.s = (i + t) * this.step;
        out.side = Math.sign(ex * rz - ez * rx);
      }
    }
    if (best < this.reach * this.reach) out.dist = Math.sqrt(best);
    return out;
  }

  private idx(s: number): [number, number, number] {
    let u = s / this.step;
    if (this.closed) u = ((u % this.n) + this.n) % this.n;
    else u = Math.min(this.n - 1.001, Math.max(0, u));
    const i = Math.min(this.n - 1, Math.floor(u));
    return [i, this.next(i), u - i];
  }

  pointAt(s: number): { x: number; z: number; dx: number; dz: number } {
    const [i, k, t] = this.idx(s);
    const ex = this.x[k] - this.x[i], ez = this.z[k] - this.z[i];
    const l = Math.hypot(ex, ez) || 1;
    return { x: this.x[i] + ex * t, z: this.z[i] + ez * t, dx: ex / l, dz: ez / l };
  }

  heightAt(s: number): number {
    const [i, k, t] = this.idx(s);
    return this.h[i] + (this.h[k] - this.h[i]) * t;
  }

  /** Curvatura média (1/m) numa janela à volta de s. */
  curvature(s: number, win = 14): number {
    const a = this.pointAt(s - win), b = this.pointAt(s + win);
    const cross = a.dx * b.dz - a.dz * b.dx;
    return Math.asin(Math.max(-1, Math.min(1, cross))) / (2 * win);
  }
}
