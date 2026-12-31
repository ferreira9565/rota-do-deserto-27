import { makeRng } from './rng';

/** Ruído de gradiente 2D, resultado aproximadamente em [-1, 1]. */
export class Noise2 {
  private perm = new Uint8Array(512);
  private gx = new Float32Array(256);
  private gy = new Float32Array(256);

  constructor(seed: number) {
    const rng = makeRng(seed);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    for (let i = 0; i < 256; i++) {
      const a = (i / 256) * Math.PI * 2;
      this.gx[i] = Math.cos(a);
      this.gy[i] = Math.sin(a);
    }
  }

  get(x: number, y: number): number {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const X = xi & 255, Y = yi & 255;
    const { perm, gx, gy } = this;
    const a = perm[X + perm[Y]], b = perm[X + 1 + perm[Y]];
    const c = perm[X + perm[Y + 1]], d = perm[X + 1 + perm[Y + 1]];
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const n00 = gx[a] * fx + gy[a] * fy;
    const n10 = gx[b] * (fx - 1) + gy[b] * fy;
    const n01 = gx[c] * fx + gy[c] * (fy - 1);
    const n11 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    const n0 = n00 + (n10 - n00) * u;
    return (n0 + (n01 + (n11 - n01) * u - n0) * v) * 1.5;
  }

  fbm(x: number, y: number, octaves: number): number {
    let s = 0, a = 0.5, f = 1;
    for (let i = 0; i < octaves; i++) {
      s += a * this.get(x * f + i * 17.3, y * f - i * 9.1);
      a *= 0.5;
      f *= 2.03;
    }
    return s;
  }
}
