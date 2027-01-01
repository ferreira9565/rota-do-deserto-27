import { clamp01, lerp, smoothstep } from '../core/math';
import { Noise2 } from '../core/noise';
import { makeRng, hashCell } from '../core/rng';
import { N_SURF, S, type Weights } from '../data/surfaces';
import { duneField } from './dunes';
import { CHUNK, laneOf, type Boulder, type Lane, type Terrain } from './terrain';
import { Track, type Nearest } from './track';

const HALF = 5;

/** Terreno de treino: gravilha ao centro, planalto de pedra a oeste, dunas a leste. */
export class TrainingTerrain implements Terrain {
  readonly track: Track;
  readonly houses = [];
  readonly palms = [];
  private n: Noise2;
  private near: Nearest = { dist: 0, s: 0, side: 0 };
  private d = { h: 0, crest: 0, lee: 0 };
  private z2 = { rock: 0, dune: 0 };

  constructor(readonly seed = 2027) {
    this.n = new Noise2(seed);
    this.track = new Track(
      [
        [60, -470], [-140, -430], [-330, -520], [-520, -470], [-600, -330], [-740, -230],
        [-690, -60], [-560, 40], [-610, 220], [-480, 370], [-300, 330], [-120, 430],
        [90, 400], [260, 330], [420, 420], [600, 360], [700, 190], [620, 20],
        [730, -140], [660, -330], [470, -420], [270, -370],
      ],
      true,
    );
    const t = this.track;
    const raw = Array.from({ length: t.n }, (_, i) => this.base(t.x[i], t.z[i]));
    for (let i = 0; i < t.n; i++) {
      const dune = this.zones(t.x[i], t.z[i]).dune;
      const w = dune > 0.5 ? 2 : 4;
      let s = 0, c = 0;
      for (let k = -w; k <= w; k++) {
        const g = w + 1 - Math.abs(k);
        s += raw[(i + k + t.n) % t.n] * g;
        c += g;
      }
      // lombas na gravilha: convidam a saltar, mas só a quem vem depressa
      const u = (i * t.step) % 210;
      const hump = u < 34 ? Math.sin((u / 34) * Math.PI) ** 2 * 1.5 : 0;
      t.h[i] = s / c + hump * (1 - dune);
    }
  }

  private zones(x: number, z: number) {
    const w = this.n.get(x / 190 + 9, z / 190) * 70 + this.n.get(x / 60, z / 60 + 5) * 16;
    this.z2.rock = smoothstep(-190, -330, x + w);
    this.z2.dune = smoothstep(210, 380, x + w);
    return this.z2;
  }

  private base(x: number, z: number): number {
    const n = this.n;
    const { rock, dune } = this.zones(x, z);
    let h = n.fbm(x / 620, z / 620, 3) * 26;
    const grav = 1 - rock - dune;
    if (grav > 0) h += grav * (n.get(x / 95, z / 95) * 2.4 + n.get(x / 31, z / 31) * 0.45);
    if (rock > 0) {
      const r = 1 - Math.abs(n.get(x / 150, z / 150 + 3));
      const mesa = smoothstep(0.15, 0.42, n.get(x / 210 + 20, z / 210)) * 15;
      h += rock * (r * r * 9 + mesa + n.get(x / 26, z / 26) * 1.1 + n.get(x / 9, z / 9) * 0.28);
    }
    if (dune > 0) {
      duneField(n, x, z, 14, this.d);
      h += dune * this.d.h;
    }
    return h;
  }

  height(x: number, z: number): number {
    const h = this.base(x, z);
    const q = this.track.nearest(x, z, this.near);
    if (q.dist > 22) return h;
    const dune = this.z2.dune;
    const k = 1 - smoothstep(HALF, 22, q.dist);
    return lerp(h, this.track.heightAt(q.s), k * (1 - 0.45 * dune));
  }

  lane(x: number, z: number, out: Lane): Lane {
    return laneOf(this.track, this.track.nearest(x, z, this.near), out);
  }

  trackMark(x: number, z: number): number {
    const q = this.track.nearest(x, z, this.near);
    if (q.dist > 9) return 0;
    const edge = this.n.get(x / 7, z / 7) * 1.1;
    return (1 - smoothstep(HALF - 1.4, HALF + 1.2, q.dist + edge)) * (1 - this.zones(x, z).dune);
  }

  weights(x: number, z: number, out: Weights): Weights {
    for (let i = 0; i < N_SURF; i++) out[i] = 0;
    const { rock, dune } = this.zones(x, z);
    const mark = this.trackMark(x, z);
    const grav = clamp01(1 - rock - dune);
    const patch = smoothstep(0.12, 0.4, this.n.get(x / 48 + 70, z / 48));
    out[S.gravilha] = grav * (1 - patch * 0.8);
    out[S.areiaDura] = grav * patch * 0.8;
    const stony = rock * (1 - mark * 0.6);
    out[S.pedra] = stony;
    out[S.gravilha] += rock - stony;
    if (dune > 0) {
      duneField(this.n, x, z, 14, this.d);
      const up = smoothstep(0.1, 0.42, this.d.crest);
      const soft = up * Math.max(smoothstep(0.02, 0.3, this.n.get(x / 40 - 30, z / 40)) * 0.55, this.d.lee);
      out[S.areiaDura] += dune * (1 - up);
      out[S.areiaMole] = dune * soft;
      out[S.duna] = dune * (up - soft);
    }
    return out;
  }

  trees() {
    return [];
  }

  /** Penedos com colisão num bloco de CHUNK metros. */
  boulders(cx: number, cz: number): Boulder[] {
    const rng = makeRng(hashCell(this.seed + 5, cx, cz));
    const list: Boulder[] = [];
    for (let i = 0; i < 9; i++) {
      const x = (cx + rng()) * CHUNK, z = (cz + rng()) * CHUNK;
      const pick = rng(), size = rng(), rot = rng() * 6.283;
      const { rock, dune } = this.zones(x, z);
      if (pick > rock * 0.95 + (1 - dune - rock) * 0.12) continue;
      const r = 0.45 + size * size * 1.5;
      if (this.track.nearest(x, z, this.near).dist < HALF + 2.5 + r) continue;
      list.push({ x, y: this.height(x, z) - r * 0.3, z, r, rot });
    }
    return list;
  }
}
