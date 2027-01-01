import { clamp, clamp01, lerp, smoothstep } from '../core/math';
import { Noise2 } from '../core/noise';
import { hashCell, makeRng, type Rng } from '../core/rng';
import { BIOMES, trackLength, type Biome, type StageData, type StageGen } from '../data/stages';
import { N_SURF, S, type Weights } from '../data/surfaces';
import { angleDiff, bearing, HAZARD_SPEED, type Hazard, type Level, type Note, type Waypoint, type Zone } from '../nav/notes';
import { duneField } from './dunes';
import { CHUNK, laneOf, type Boulder, type House, type Lane, type Palm, type Terrain, type Tree } from './terrain';
import { Track, type Nearest } from './track';

const FLAT = 22;
/** Raios mínimos do perfil da pista (m): o carro fica sem peso a v² = 9,81 × raio, ou seja 138 km/h em pista e 123 km/h na passagem das dunas. */
/** Passagem nas dunas (m, para cada lado da linha): até onde é batida e onde acaba. */
const PASS = [9, 44];
const CREST = { pista: 150, duna: 120, cova: 60 };
/** Nível do mar no mundo do jogo. */
export const SEA = -14;
type P2 = [number, number];
interface Junction { x: number; z: number; t: number; s: number; branches: Track[] }

/** Mundo de uma especial: percurso, relevo, perigos e notas, tudo a partir da seed. */
export class StageTerrain implements Terrain {
  readonly seed: number;
  readonly track: Track;
  readonly hazards: Hazard[] = [];
  readonly zones: Zone[] = [];
  readonly waypoints: Waypoint[] = [];
  readonly notes: Note[] = [];
  readonly houses: House[] = [];
  readonly palms: Palm[] = [];
  private readonly gen: StageGen;
  private n: Noise2;
  private near: Nearest = { dist: 0, s: 0, side: 0 };
  private nearB: Nearest = { dist: 0, s: 0, side: 0 };
  private d = { h: 0, crest: 0, lee: 0 };
  private bw = Object.fromEntries(BIOMES.map((b) => [b, 0])) as Record<Biome, number>;
  /** Afastamento lateral à linha de base, calculado por progress(). */
  private lateral = 0;
  private readonly half: number;
  private readonly marca: number;
  private readonly walls: boolean;
  private readonly limits: { ate: number; tipo: Biome }[];
  private mesaAt: { x: number; z: number } | null = null;
  private junctions: Junction[] = [];
  private branches: Track[] = [];
  private radius = 1200;
  private readonly arc = 5.2;
  private readonly a0: number;
  private hazardAt = new Map<number, Hazard[]>();

  constructor(readonly stage: StageData) {
    const g = stage.gen;
    if (!g) throw new Error(`${stage.nome} ainda não tem percurso`);
    this.gen = g;
    this.seed = g.seed;
    this.n = new Noise2(g.seed);
    this.half = g.largura ?? 4.5;
    this.marca = g.marca ?? 1;
    this.walls = g.biomas.some((b) => b.tipo === 'desfiladeiro');
    // em circuito, o vazio entre a chegada e a partida volta ao primeiro bioma
    const gap = (Math.PI * 2 - this.arc) / 2 / this.arc;
    this.limits = g.forma === 'circuito' ? [...g.biomas.slice(0, -1), { ate: 1 + gap * 0.6, tipo: g.biomas[g.biomas.length - 1].tipo }, { ate: 9, tipo: g.biomas[0].tipo }] : g.biomas;
    this.a0 = ((g.rumo - 90) * Math.PI) / 180;
    this.track = this.layout(trackLength(stage));
    this.makeShore();
    if (g.mesa !== undefined) {
      const b = this.basePoint(g.mesa);
      this.mesaAt = { x: b.x + b.nx * 390, z: b.z + b.nz * 390 };
    }
    this.makeZones();
    this.makeHazards();
    this.makeProfile();
    this.makeCrests();
    this.makeNotes();
    this.makeVillages();
  }

  // ---------------------------------------------------------------- percurso

  /** Curva de base: circuito em arco largo ou linha. */
  private basePoint(t: number): { x: number; z: number; nx: number; nz: number } {
    if (this.gen.forma === 'circuito') {
      const a = this.a0 + t * this.arc;
      const c = Math.sin(a), s = -Math.cos(a);
      return { x: c * this.radius, z: s * this.radius, nx: c, nz: s };
    }
    const a = (this.gen.rumo * Math.PI) / 180, L = this.radius * this.arc;
    return { x: Math.sin(a) * L * t, z: -Math.cos(a) * L * t, nx: Math.cos(a), nz: Math.sin(a) };
  }

  /** Fração do percurso correspondente a um ponto do mundo. */
  private progress(x: number, z: number): number {
    if (this.gen.forma === 'circuito') {
      let a = Math.atan2(x, -z) - this.a0;
      const gap = (Math.PI * 2 - this.arc) / 2;
      this.lateral = Math.hypot(x, z) - this.radius;
      a = ((((a + gap) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - gap;
      return a / this.arc;
    }
    const a = (this.gen.rumo * Math.PI) / 180;
    this.lateral = x * Math.cos(a) + z * Math.sin(a);
    return (x * Math.sin(a) - z * Math.cos(a)) / (this.radius * this.arc);
  }

  private biomeAt(t: number): Biome {
    return this.gen.biomas.find((b) => t < b.ate)?.tipo ?? this.gen.biomas[this.gen.biomas.length - 1].tipo;
  }

  /** Linha de água e pé da falésia, em afastamento lateral, de 10 em 10 m ao longo da costa. Acompanham a pista. */
  private shore: { water: Float32Array; cliff: Float32Array } | null = null;
  private line = { water: 0, cliff: 0 };

  private makeShore() {
    if (!this.gen.biomas.some((b) => b.tipo === 'costa')) return;
    const L = this.radius * this.arc, m = Math.ceil(L / 10) + 1, lo = new Float32Array(m).fill(Infinity), hi = new Float32Array(m).fill(-Infinity), t = this.track;
    for (let i = 0; i < t.n; i++) {
      const u = (this.progress(t.x[i], t.z[i]) * L) / 10;
      // a pista mais próxima da água num raio de 80 m manda; a média a seguir, mais curta, nunca a ultrapassa
      for (let k = Math.max(0, Math.ceil(u - 8)); k <= Math.min(m - 1, u + 8); k++) {
        lo[k] = Math.min(lo[k], this.lateral);
        hi[k] = Math.max(hi[k], this.lateral);
      }
    }
    const soften = (a: Float32Array, off: number) => a.map((_, k) => {
      let s = 0, w = 0;
      for (let j = Math.max(0, k - 7); j <= Math.min(m - 1, k + 7); j++) if (Number.isFinite(a[j])) { s += a[j]; w++; }
      return (w ? s / w : 0) + off;
    });
    this.shore = { water: soften(lo, -36), cliff: soften(hi, 40) };
  }

  /** Pé da falésia recortado: reentrâncias largas e barrancos estreitos. */
  private cliffAt(x: number, z: number, d: number) {
    return d + this.n.get(x / 70, z / 70 + 9) * 16 + Math.abs(this.n.get(x / 23, z / 23 + 31)) * 9 - 3;
  }

  private shoreAt(x: number, z: number): { water: number; cliff: number } {
    const a = (this.gen.rumo * Math.PI) / 180, S = this.shore!, m = S.water.length, u = clamp((x * Math.sin(a) - z * Math.cos(a)) / 10, 0, m - 1.001), i = Math.floor(u), f = u - i;
    this.line.water = lerp(S.water[i], S.water[i + 1], f);
    this.line.cliff = lerp(S.cliff[i], S.cliff[i + 1], f);
    return this.line;
  }

  private layout(target: number): Track {
    let track!: Track;
    this.radius = (target * 0.94) / this.arc;
    for (let it = 0; it < 7; it++) {
      const rng = makeRng(this.seed + 1);
      const count = Math.round(target / (this.gen.troco ?? 385));
      const pts: { p: P2; t: number }[] = [];
      let side = rng() < 0.5 ? -1 : 1;
      for (let i = 0; i <= count; i++) {
        const end = i === 0 || i === count;
        const t = clamp01((i + (end ? 0 : (rng() - 0.5) * 0.36)) / count);
        const erg = this.biomeAt(t) === 'erg';
        const cv = this.gen.curva ?? 140, off = cv * (0.4 + rng() * 0.6) * side * (erg ? 0.9 : 1);
        if (rng() < 0.78) side = -side;
        const b = this.basePoint(t), o = end ? 0 : off;
        pts.push({ p: [b.x + b.nx * o, b.z + b.nz * o], t });
      }
      const line: P2[] = [pts[0].p];
      this.junctions = [];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1].p, b = pts[i].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
        const at = (d: number, w = 0): P2 => [a[0] + ux * d - uz * w, a[1] + uz * d + ux * w];
        const erg = this.biomeAt((pts[i].t + pts[i - 1].t) / 2) === 'erg', CUT = Math.min(30, (this.gen.troco ?? 385) * 0.17);
        if (i > 1) line.push(at(CUT));
        const wob = erg ? 5 : Math.min(13, l * 0.05), inner = Math.max(1, Math.round((l - 2 * CUT) / 95));
        for (let k = 1; k <= inner; k++) line.push(at(CUT + ((l - 2 * CUT) * k) / (inner + 1), (rng() - 0.5) * 2 * wob));
        if (i < pts.length - 1) {
          line.push(at(l - CUT));
          const c = pts[i + 1].p, m = Math.hypot(c[0] - b[0], c[1] - b[1]);
          const q: P2 = [b[0] + ((c[0] - b[0]) / m) * CUT, b[1] + ((c[1] - b[1]) / m) * CUT], p = at(l - CUT);
          const j: P2 = [b[0] * 0.5 + (p[0] + q[0]) * 0.25, b[1] * 0.5 + (p[1] + q[1]) * 0.25];
          line.push(j);
          this.junctions.push({ x: j[0], z: j[1], t: pts[i].t, s: 0, branches: [] });
        } else line.push(b);
      }
      track = new Track(line, false, 4, this.walls ? 62 : this.gen.biomas.some((b) => b.tipo === 'erg') ? 48 : 26);
      if (Math.abs(track.length / target - 1) < 0.004) break;
      this.radius *= 1 + (target / track.length - 1) * 1.05;
    }
    const rng = makeRng(this.seed + 2);
    for (const j of this.junctions) {
      j.s = track.nearest(j.x, j.z, this.near).s;
      if (this.biomeAt(j.t) !== 'erg') this.addBranches(track, j, rng);
    }
    return track;
  }

  /** Pistas secundárias: quem não ler a tulipa segue por elas. */
  private addBranches(track: Track, j: Junction, rng: Rng) {
    const a = track.pointAt(j.s - 34), b = track.pointAt(j.s + 34);
    const inn = bearing(a.dx, a.dz), out = bearing(b.dx, b.dz);
    const want = [inn, inn + (angleDiff(out, inn) > 0 ? -58 : 58)];
    let made = 0;
    want.forEach((w, i) => {
      if (made > 0 && rng() < (this.gen.falsas ? 0.3 : 0.6)) return;
      if (Math.abs(angleDiff(w, out)) < 30 || (i === 1 && rng() < 0.35)) return;
      const len = this.gen.falsas ? 420 + rng() * 330 : 200 + rng() * 160, bend = (rng() - 0.5) * 0.7;
      const pts: P2[] = [];
      for (let k = 0; k <= 5; k++) {
        const h = (w * Math.PI) / 180 + bend * (k / 5), d = (len * k) / 5;
        pts.push([j.x + Math.sin(h) * d, j.z - Math.cos(h) * d]);
      }
      const br = new Track(pts, false, 4, 12);
      j.branches.push(br);
      this.branches.push(br);
      made++;
    });
  }

  private makeZones() {
    for (const v of this.gen.aldeias) {
      // no meio do troço direito mais próximo
      let best = this.track.length * v.t, bd = Infinity;
      for (let i = 1; i < this.junctions.length; i++) {
        const a = this.junctions[i - 1].s, b = this.junctions[i].s, m = (a + b) / 2;
        if (b - a > 300 && Math.abs(m - v.t * this.track.length) < bd) {
          bd = Math.abs(m - v.t * this.track.length);
          best = m;
        }
      }
      this.zones.push({ from: best - 95, to: best + 95, limit: 50, nome: v.nome });
    }
  }

  private makeHazards() {
    const rng = makeRng(this.seed + 3), L = this.track.length;
    const gapN = Math.min(85, (this.gen.troco ?? 385) * 0.36);
    const stops = [0, ...this.junctions.map((j) => j.s), L];
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1] + (i === 1 ? 160 : gapN), b = stops[i] - (i === stops.length - 1 ? 130 : gapN);
      const r = rng(), u = rng(), v = rng(), m = (a + b) / 2;
      if (b - a < 40 || this.zones.some((z) => m > z.from - 160 && m < z.to + 160)) continue;
      const s = lerp(a, b, u);
      const p = this.track.pointAt(s), biome = this.biomeAt(this.progress(p.x, p.z));
      if (biome === 'erg') continue;
      const wet = this.gen.agua && r < 0.5;
      const level = (v < 0.38 ? 1 : v < 0.76 ? 2 : 3) as Level;
      const soft = biome === 'vale' || biome === 'dunetas' || biome === 'desfiladeiro' || biome === 'costa';
      const kind = wet ? 'agua' : soft ? (r < 0.42 ? 'oued' : r < 0.72 ? 'vala' : 'lomba') : r < 0.38 ? 'pedras' : r < 0.74 ? 'vala' : 'lomba';
      this.addHazard({ s, kind, level });
    }
  }

  private addHazard(h: Hazard) {
    this.hazards.push(h);
    for (let k = Math.floor((h.s - 45) / 32); k <= Math.floor((h.s + 45) / 32); k++) {
      const l = this.hazardAt.get(k);
      if (l) l.push(h);
      else this.hazardAt.set(k, [h]);
    }
  }

  private makeProfile() {
    const t = this.track;
    const raw = Array.from({ length: t.n }, (_, i) => this.base(t.x[i], t.z[i]));
    for (let i = 0; i < t.n; i++) {
      const w = this.biomes(t.x[i], t.z[i]).erg > 0.5 ? 5 : 4;
      let s = 0, c = 0;
      for (let k = -w; k <= w; k++) {
        const g = w + 1 - Math.abs(k);
        s += raw[Math.min(t.n - 1, Math.max(0, i + k))] * g;
        c += g;
      }
      t.h[i] = s / c;
    }
    this.easeProfile();
    // nivela a partida e a chegada
    for (const [from, dir] of [[0, 1], [t.n - 1, -1]])
      for (let k = 8; k >= 0; k--) t.h[from + dir * k] = lerp(t.h[from + dir * 8], t.h[from + dir * k], (k / 8) * 0.6);
  }

  /**
   * Dá às cristas e às covas da pista o raio que a passagem de carros lhes dá: a velocidade de prova, as rodas não largam o chão.
   * Uma parábola rola por baixo do perfil e corta as cristas; outra rola por cima e enche as covas.
   */
  private easeProfile() {
    const t = this.track, h = t.h, n = t.n, d2 = t.step * t.step, W = 14;
    const erg = Float32Array.from({ length: n }, (_, i) => this.biomes(t.x[i], t.z[i]).erg);
    const roll = (src: Float32Array, sign: 1 | -1, radius: (i: number) => number) => {
      const near = new Float32Array(n), out = new Float32Array(n);
      for (const [from, to, k] of [[src, near, sign], [near, out, -sign]] as const)
        for (let i = 0; i < n; i++) {
          let best = Infinity;
          for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) best = Math.min(best, k * from[j] + ((j - i) ** 2 * d2) / (2 * radius(j)));
          to[i] = k * best;
        }
      return out;
    };
    h.set(roll(roll(h, 1, (i) => lerp(CREST.pista, CREST.duna, erg[i])), -1, () => CREST.cova));
  }

  /** Perigos que nascem do próprio relevo: cristas de duna ao longo da linha. */
  private makeCrests() {
    const L = this.track.length, st = 2, h = new Float32Array(Math.ceil(L / st) + 1);
    for (let i = 0; i < h.length; i++) {
      const p = this.track.pointAt(i * st);
      h[i] = this.height(p.x, p.z);
    }
    const found: { s: number; v: number }[] = [];
    for (let i = 20; i < h.length - 40; i++) {
      const p = this.track.pointAt(i * st);
      const bw = this.biomes(p.x, p.z);
      if (bw.erg + bw.dunetas < 0.5) continue;
      if ((h[i] - h[i - 3]) - (h[i + 3] - h[i]) < 0.18) continue; // só pontos convexos
      // uma crista cega também se avisa: não se vê o que está do outro lado
      const v = safeJump(h, i, st), blind = h[i] >= h[i - 1] && h[i] > h[i + 1] && h[i] - h[i - 15] > 2 && h[i] - h[i + 20] > 2;
      if (v < 31 || blind) found.push({ s: i * st, v });
    }
    found.sort((a, b) => a.v - b.v);
    const kept: Hazard[] = [];
    for (const f of found)
      if (kept.every((q) => Math.abs(q.s - f.s) > 60)) kept.push({ s: f.s, kind: 'duna', level: f.v < 14 ? 3 : f.v < 20 ? 2 : 1 });
    this.hazards.push(...kept);
    this.hazards.sort((a, b) => a.s - b.s);
  }

  private makeNotes() {
    const t = this.track, L = t.length, notes = this.notes;
    const p0 = t.pointAt(30);
    notes.push({ s: 0, kind: 'partida', cap: Math.round(bearing(p0.dx, p0.dz)) % 360, turn: 0, danger: 0, offroad: false, branches: [] });
    this.junctions.forEach((j, i) => {
      const erg = this.biomeAt(j.t) === 'erg';
      const a = t.pointAt(j.s - 36), b = t.pointAt(j.s + 36), nx = this.junctions[i + 1] ?? { ...t.pointAt(L), branches: [] };
      const inn = bearing(a.dx, a.dz), cap = bearing(nx.x - j.x, nx.z - j.z);
      const wp = erg || i % ((this.gen.troco ?? 385) < 180 ? 4 : 2) === 1;
      if (wp) this.waypoints.push({ s: j.s, x: j.x, z: j.z, r: erg ? 55 : 40 });
      notes.push({
        s: j.s, kind: erg ? 'rumo' : 'cruzamento', cap: Math.round(cap) % 360, turn: angleDiff(bearing(b.dx, b.dz), inn),
        danger: 0, offroad: erg, wp: wp ? this.waypoints.length : undefined, branches: j.branches,
      });
    });
    const end = t.pointAt(L);
    this.waypoints.push({ s: L, x: end.x, z: end.z, r: 14 });
    const capAt = (s: number) => {
      const p = t.pointAt(s + 12);
      return Math.round(bearing(p.dx, p.dz)) % 360;
    };
    for (const z of this.zones) {
      notes.push({ s: z.from, kind: 'dz', cap: capAt(z.from), turn: 0, danger: 0, offroad: false, limit: z.limit, branches: [] });
      notes.push({ s: z.to, kind: 'fz', cap: capAt(z.to), turn: 0, danger: 0, offroad: false, branches: [] });
    }
    notes.push({ s: L, kind: 'chegada', cap: capAt(L - 14), turn: 0, danger: 0, offroad: false, wp: this.waypoints.length, branches: [] });
    const near = Math.min(45, (this.gen.troco ?? 385) * 0.25);
    for (const h of this.hazards) {
      const close = notes.find((q) => Math.abs(q.s - h.s) < near);
      if (!close) {
        const p = t.pointAt(h.s);
        notes.push({ s: h.s, kind: 'perigo', cap: capAt(h.s), turn: 0, danger: h.level, hazard: h.kind, offroad: this.biomes(p.x, p.z).erg > 0.5, branches: [] });
      } else if (h.level > close.danger) {
        close.danger = h.level;
        close.hazard = h.kind;
      }
    }
    notes.sort((a, b) => a.s - b.s);
  }

  private makeVillages() {
    const rng = makeRng(this.seed + 4), t = this.track;
    for (const z of this.zones) {
      for (let s = z.from + 8; s < z.to; s += 13)
        for (const k of [-1, 1]) {
          const row = rng() < 0.55 ? 1 : 2;
          for (let q = 0; q < row; q++) {
            if (rng() < 0.22) continue;
            const p = t.pointAt(s + rng() * 5), off = (13 + q * 15 + rng() * 5) * k;
            const x = p.x - p.dz * off, zz = p.z + p.dx * off;
            this.houses.push({ x, z: zz, w: 6 + rng() * 4, d: 6 + rng() * 4, h: 2.8 + rng() * 1.4 + (rng() < 0.18 ? 3 : 0), rot: Math.atan2(-p.dx, -p.dz) + (rng() - 0.5) * 0.25, tint: rng() });
          }
        }
      // palmeiral só onde há oásis: nenhum no planalto do Rekkam, duas ou três no barrocal
      const palms = this.gen.regiao === 'rekkam' ? 0 : this.gen.regiao === 'algarve' ? 5 : 46;
      for (let i = 0; i < palms; i++) {
        const p = t.pointAt(lerp(z.from - 130, z.to + 130, rng())), off = (11 + rng() * 75) * (rng() < 0.5 ? -1 : 1);
        this.palms.push({ x: p.x - p.dz * off, z: p.z + p.dx * off, h: 5 + rng() * 5, rot: rng() * 6.28 });
      }
    }
    const free = (x: number, z: number) =>
      this.track.nearest(x, z, this.near).dist > 9 && this.branches.every((b) => b.nearest(x, z, this.nearB).dist > 8);
    const inHouse = (x: number, z: number) => this.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 8);
    // torre da igreja ou minarete, atrás das casas
    for (const z of this.zones) {
      const p = t.pointAt((z.from + z.to) / 2);
      for (const off of [44, -44, 56, -56]) {
        const x = p.x - p.dz * off, zz = p.z + p.dx * off;
        if (t.nearest(x, zz, this.near).dist < 24 || this.branches.some((b) => b.nearest(x, zz, this.nearB).dist < 12) || this.houses.some((h) => Math.hypot(h.x - x, h.z - zz) < 11)) continue;
        this.houses.push({ x, z: zz, w: 3.4, d: 3.4, h: 11.5, rot: Math.atan2(-p.dx, -p.dz), tint: 0.6, tower: true });
        break;
      }
    }
    this.palms.splice(0, Infinity, ...this.palms.filter((p) => free(p.x, p.z) && !inHouse(p.x, p.z)));
  }

  // ----------------------------------------------------------------- relevo

  private biomes(x: number, z: number) {
    const t = this.progress(x, z) + this.n.get(x / 170 + 4, z / 170) * 0.011 + this.n.get(x / 55, z / 55 + 8) * 0.003;
    const b = this.bw, L = this.limits, e = 0.012;
    for (const k of BIOMES) b[k] = 0;
    let left = 1;
    for (let i = 0; i < L.length; i++) {
      const k = i === L.length - 1 ? 1 : 1 - smoothstep(L[i].ate - e, L[i].ate + e, t);
      const w = left * k;
      b[L[i].tipo] += w;
      left -= w;
      if (left < 1e-4) break;
    }
    return b;
  }

  /** Bioma dominante num ponto (para o HUD e testes). */
  isErg(x: number, z: number) {
    return this.biomes(x, z).erg > 0.5;
  }

  private base(x: number, z: number): number {
    const n = this.n, bw = this.biomes(x, z), lat = this.lateral;
    const { vale, erg, reg, algarve, rekkam, planalto, dunetas, desfiladeiro, costa } = bw;
    let h = n.fbm(x / 700, z / 700, 3) * 24 * (1 - costa * 0.96);
    if (vale > 0) {
      // montículos presos pela erva-camelo
      const tuft = Math.max(0, n.get(x / 8.5, z / 8.5) - 0.12);
      h += vale * (n.get(x / 120, z / 120) * 2 + n.get(x / 34, z / 34) * 0.5 + tuft * 0.8);
    }
    if (reg > 0) {
      const r = 1 - Math.abs(n.get(x / 180, z / 180 + 3));
      h += reg * (r * r * 6 + n.get(x / 40, z / 40) * 0.6 + n.get(x / 11, z / 11) * 0.13);
    }
    if (erg > 0) {
      duneField(n, x, z, this.gen.dunas, this.d);
      h += erg * this.d.h;
    }
    if (algarve > 0) h += algarve * (n.get(x / 150, z / 150) * 9 + n.get(x / 52, z / 52) * 2.2 + n.get(x / 13, z / 13) * 0.16);
    if (rekkam > 0) {
      const r = 1 - Math.abs(n.get(x / 210, z / 210 + 3)), m = smoothstep(0.12, 0.34, n.get(x / 260 + 20, z / 260));
      h += rekkam * (r * r * 7 + m * 11 + n.get(x / 29, z / 29) * 0.7 + n.get(x / 9.5, z / 9.5) * 0.15);
    }
    if (planalto > 0) h += planalto * (n.get(x / 240, z / 240) * 3 + n.get(x / 60, z / 60) * 0.6 + n.get(x / 17, z / 17) * 0.12);
    if (dunetas > 0) {
      duneField(n, x * 1.9, z * 1.9, 4, this.d);
      h += dunetas * this.d.h;
    }
    if (desfiladeiro > 0) h += desfiladeiro * (n.get(x / 70, z / 70) * 1.4 + n.get(x / 24, z / 24) * 0.4);
    if (costa > 0) {
      // praia inclinada para o mar (à esquerda de quem sobe), falésia baixa do lado de terra
      const q = this.shoreAt(x, z), l = lat - q.water + n.get(x / 60, z / 60) * 7, up = this.cliffAt(x, z, lat - q.cliff);
      h += costa * (SEA + (l < 0 ? Math.max(l, -400) * 0.03 : 4.2 * (1 - Math.exp(-l / 52))) + smoothstep(0, 9, up) * (9 + n.get(x / 40, z / 40) * 2.5) + smoothstep(12, 21, up) * (8 + n.get(x / 55, z / 55 + 4) * 3) + smoothstep(0, 20, l) * n.get(x / 31, z / 31) * 0.35);
    }
    if (this.mesaAt) {
      const dx = x - this.mesaAt.x, dz = z - this.mesaAt.z, r = Math.hypot(dx, dz);
      if (r < 330) {
        const w = r + n.get(x / 40, z / 40) * 14, open = smoothstep(0.35, 0.8, Math.abs(Math.atan2(dz, dx) - 1.2));
        h += 44 * smoothstep(110, 135, w) * (1 - smoothstep(205, 245, w)) * open + 9 * (1 - smoothstep(210, 320, w));
      }
    }
    return h;
  }

  private hazardHeight(s: number): number {
    const list = this.hazardAt.get(Math.floor(s / 32));
    if (!list) return 0;
    let y = 0;
    for (const h of list) {
      const d = Math.abs(s - h.s), i = h.level - 1;
      if (h.kind === 'vala') {
        // entrada e saída esbatidas pelas rodas: afunda a suspensão, mas não faz de trampolim
        const w = [9, 10, 10.5][i];
        if (d < w) y -= [0.25, 0.42, 0.7][i] * Math.cos((d / w) * Math.PI * 0.5) ** 2;
        // no fundo, o rego da água: curto de mais para atirar o carro ao ar, mas bate no fim do curso
        if (d < 2.4) y -= [0, 0.14, 0.26][i] * (1 - (d / 2.4) ** 2) ** 2;
      } else if (h.kind === 'lomba') {
        // raio no cimo de 135, 80 e 45 m: só a de nível 3 levanta um carro em andamento normal
        const w = [20, 19, 17.5][i];
        if (d < w) y += [0.6, 0.92, 1.38][i] * Math.cos((d / w) * Math.PI * 0.5) ** 2;
      } else if (h.kind === 'oued' || h.kind === 'agua') {
        const wet = h.kind === 'agua', w = wet ? 18 + i * 3 : 22 + i * 3;
        y -= (wet ? [0.5, 0.75, 1.05] : [0.7, 1.05, 1.5])[i] * (1 - smoothstep(w - 15 + i, w, d));
      } else if (h.kind === 'pedras' && d < 26) y += this.n.get(s / 3.1, h.s) * (0.055 + i * 0.03) * (1 - smoothstep(18, 26, d));
    }
    return y;
  }

  height(x: number, z: number): number {
    let h = this.base(x, z);
    const erg = this.bw.erg, wall = this.bw.desfiladeiro;
    const q = this.track.nearest(x, z, this.near);
    if (wall > 0) h += wall * smoothstep(19, 52, q.dist + this.n.get(x / 23, z / 23) * 7) * (15 + this.n.get(x / 45, z / 45) * 5);
    // nas dunas não há pista marcada: a passagem batida é mais larga, para quem se desvia da linha
    const wide = lerp(FLAT, PASS[1], erg);
    if (q.dist > wide) return h;
    const k = 1 - smoothstep(lerp(this.half, PASS[0], erg), wide, q.dist);
    return lerp(h, this.track.heightAt(q.s), k * (1 - 0.06 * erg)) + this.hazardHeight(q.s) * k;
  }

  lane(x: number, z: number, out: Lane): Lane {
    const q = this.track.nearest(x, z, this.near);
    if (q.dist > 8)
      for (const b of this.branches) if (b.nearest(x, z, this.nearB).dist < 7) return laneOf(b, this.nearB, out);
    return laneOf(this.track, q, out);
  }

  trackMark(x: number, z: number): number {
    const q = this.track.nearest(x, z, this.near);
    const edge = this.n.get(x / 7, z / 7) * 1.1;
    const HALF = this.half;
    let m = q.dist < 9 ? 1 - smoothstep(HALF - 1.4, HALF + 1.2, q.dist + edge) : 0;
    if (m < 1)
      for (const b of this.branches) {
        const w = b.nearest(x, z, this.nearB);
        if (w.dist < 7) m = Math.max(m, (1 - smoothstep(HALF - 2, HALF + 0.6, w.dist + edge)) * (1 - smoothstep(0.65, 1, w.s / b.length)) * 0.9);
      }
    if (m <= 0) return 0;
    const b = this.biomes(x, z);
    return m * this.marca * (1 - b.erg) * (1 - b.dunetas * 0.55) * (1 - b.costa * 0.6);
  }

  weights(x: number, z: number, out: Weights): Weights {
    for (let i = 0; i < N_SURF; i++) out[i] = 0;
    const mark = this.trackMark(x, z), n = this.n;
    const { vale, erg, reg, algarve, rekkam, planalto, dunetas, desfiladeiro, costa } = this.biomes(x, z), lat = this.lateral;
    if (vale > 0) {
      const soft = smoothstep(0.2, 0.5, n.get(x / 44 + 50, z / 44)) * (1 - mark * 0.75);
      const grav = smoothstep(0.05, 0.4, n.get(x / 70, z / 70 + 31)) * (1 - soft) * 0.8;
      out[S.areiaMole] += vale * soft;
      out[S.gravilha] += vale * grav;
      out[S.areiaDura] += vale * (1 - soft - grav);
    }
    if (reg > 0) {
      const stone = smoothstep(-0.1, 0.35, n.get(x / 52, z / 52 + 12)) * (1 - mark * 0.7);
      out[S.pedra] += reg * stone;
      out[S.gravilha] += reg * (1 - stone);
    }
    if (erg > 0) {
      duneField(n, x, z, this.gen.dunas, this.d);
      const up = smoothstep(0.1, 0.42, this.d.crest);
      const soft = up * Math.max(smoothstep(0.05, 0.35, n.get(x / 40 - 30, z / 40)) * 0.55, this.d.lee);
      out[S.areiaDura] += erg * (1 - up);
      out[S.areiaMole] += erg * soft;
      out[S.duna] += erg * (up - soft);
    }
    if (algarve > 0) {
      const stone = smoothstep(0.2, 0.55, n.get(x / 38, z / 38 + 12)) * (1 - mark * 0.6);
      out[S.pedra] += algarve * stone;
      out[S.gravilha] += algarve * (1 - stone);
    }
    if (rekkam > 0) {
      const stone = smoothstep(-0.35, 0.2, n.get(x / 46, z / 46 + 12)) * (1 - mark * 0.6);
      out[S.pedra] += rekkam * stone;
      out[S.gravilha] += rekkam * (1 - stone);
    }
    if (planalto > 0) {
      const sand = smoothstep(-0.05, 0.4, n.get(x / 90, z / 90 + 5));
      out[S.areiaDura] += planalto * sand;
      out[S.gravilha] += planalto * (1 - sand);
    }
    if (dunetas > 0) {
      duneField(n, x * 1.9, z * 1.9, 4, this.d);
      const up = smoothstep(0.12, 0.5, this.d.crest) * (1 - mark * 0.5);
      out[S.duna] += dunetas * up;
      out[S.areiaDura] += dunetas * (1 - up);
    }
    if (desfiladeiro > 0) {
      const soft = smoothstep(0, 0.4, n.get(x / 36, z / 36 + 3)) * 0.7;
      out[S.areiaMole] += desfiladeiro * soft;
      out[S.areiaDura] += desfiladeiro * (1 - soft);
    }
    if (costa > 0) {
      // junto à água a areia é firme; mais acima, mole
      const q = this.shoreAt(x, z), l = lat - q.water, up = this.cliffAt(x, z, lat - q.cliff), wall = smoothstep(-1, 3, up), wet = 1 - smoothstep(-8, 9, l), firm = 1 - smoothstep(45, 95, l + n.get(x / 40, z / 40) * 25);
      out[S.agua] += costa * wet;
      out[S.pedra] += costa * wall * 0.7;
      out[S.gravilha] += costa * wall * 0.3;
      out[S.areiaDura] += costa * (1 - wall) * (1 - wet) * (0.35 + 0.65 * firm);
      out[S.areiaMole] += costa * (1 - wall) * (1 - wet) * 0.65 * (1 - firm);
    }
    const q = this.track.nearest(x, z, this.near);
    if (q.dist < FLAT) {
      const list = this.hazardAt.get(Math.floor(q.s / 32));
      if (list)
        for (const h of list) {
          if (h.kind !== 'oued' && h.kind !== 'pedras' && h.kind !== 'agua') continue;
          const w = h.kind === 'oued' ? 15 + h.level * 3 : h.kind === 'agua' ? 7 + h.level * 3 : 24;
          const k = (1 - smoothstep(w - 4, w, Math.abs(q.s - h.s))) * (1 - smoothstep(14, FLAT, q.dist)) * 0.9;
          for (let i = 0; i < N_SURF; i++) out[i] *= 1 - k;
          out[h.kind === 'oued' ? S.areiaMole : h.kind === 'agua' ? S.agua : S.pedra] += k;
        }
    }
    return out;
  }

  boulders(cx: number, cz: number): Boulder[] {
    const rng = makeRng(hashCell(this.seed + 5, cx, cz)), list: Boulder[] = [];
    for (let i = 0; i < 7; i++) {
      const x = (cx + rng()) * CHUNK, z = (cz + rng()) * CHUNK, pick = rng(), size = rng(), rot = rng() * 6.283;
      const b = this.biomes(x, z);
      if (pick > b.reg * 0.6 + b.vale * 0.06 + b.rekkam * 0.95 + b.algarve * 0.45 + b.planalto * 0.12 + b.desfiladeiro * 0.1) continue;
      const r = 0.4 + size * size * 1.4;
      // a faixa onde se anda mesmo fica limpa: um penedo redondo faz de rampa
      if (this.track.nearest(x, z, this.near).dist < this.half + 11 + r) continue;
      if (this.branches.some((b) => b.nearest(x, z, this.nearB).dist < this.half + r)) continue;
      if (this.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 8 + r)) continue;
      list.push({ x, y: this.height(x, z) - r * 0.3, z, r, rot });
    }
    this.outcrop(cx, cz, list);
    return list;
  }

  /** Afloramentos: penedos grandes encostados uns aos outros, como nas hamadas e nos pés dos jebéis. Nunca junto à pista. */
  private outcrop(cx: number, cz: number, list: Boulder[]) {
    const rng = makeRng(hashCell(this.seed + 31, cx, cz)), x0 = (cx + 0.2 + rng() * 0.6) * CHUNK, z0 = (cz + 0.2 + rng() * 0.6) * CHUNK, b = this.biomes(x0, z0);
    if (rng() > b.reg * 0.34 + b.vale * 0.07 + b.rekkam * 0.3 + b.planalto * 0.08 + b.desfiladeiro * 0.35 + b.algarve * 0.12) return;
    const a = rng() * 6.283, ca = Math.cos(a), sa = Math.sin(a), n = 5 + Math.floor(rng() * 9), big = (1.7 + rng() * 2.6) * (b.algarve > 0.5 ? 0.55 : 1);
    for (let i = 0; i < n; i++) {
      // os maiores ao meio, ao comprido da bancada
      const u = (rng() + rng() - 1) * 11, v = (rng() - 0.5) * 7, r = Math.max(0.7, big * (1.05 - Math.abs(u) / 16) * (0.6 + rng() * 0.55)), x = x0 + u * ca - v * sa, z = z0 + u * sa + v * ca, rot = rng() * 6.283;
      if (this.track.nearest(x, z, this.near).dist < this.half + 9 + r) continue;
      if (this.branches.some((q) => q.nearest(x, z, this.nearB).dist < this.half + 2 + r)) continue;
      if (this.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 12 + r)) continue;
      list.push({ x, y: this.height(x, z) - r * 0.28, z, r, rot });
    }
  }

  trees(cx: number, cz: number): Tree[] {
    if (!this.gen.biomas.some((b) => b.tipo === 'algarve')) return this.sparseTrees(cx, cz);
    const rng = makeRng(hashCell(this.seed + 6, cx, cz)), list: Tree[] = [];
    for (let i = 0; i < 40; i++) {
      const x = (cx + rng()) * CHUNK, z = (cz + rng()) * CHUNK, pick = rng(), h = 2.6 + rng() * 2.6, rot = rng() * 6.283;
      const q = this.track.nearest(x, z, this.near);
      // mais denso à beira do caminho
      if (pick > this.biomes(x, z).algarve * ((q.dist < 24 ? 0.85 : 0.36) + this.n.get(x / 90, z / 90) * 0.7)) continue;
      if (q.dist < this.half + 2.2 || (q.dist < 60 && (q.s < 24 || q.s > this.track.length - 24) && q.dist < 13)) continue;
      if (this.branches.some((b) => b.nearest(x, z, this.nearB).dist < this.half + 1.5)) continue;
      if (this.houses.some((o) => Math.hypot(o.x - x, o.z - z) < 8)) continue;
      list.push({ x, z, h, rot, kind: 'sobreiro' });
    }
    return list;
  }

  /** Acácias isoladas no deserto e palmeiral de Marraquexe, sempre afastados da pista. */
  private sparseTrees(cx: number, cz: number): Tree[] {
    const r = this.gen.regiao, palms = r === 'marraquexe', list: Tree[] = [];
    if (r === 'rekkam') return list;
    const rng = makeRng(hashCell(this.seed + 8, cx, cz));
    for (let i = 0; i < (palms ? 16 : 4); i++) {
      const x = (cx + rng()) * CHUNK, z = (cz + rng()) * CHUNK, pick = rng(), h = palms ? 5 + rng() * 5 : 2.8 + rng() * 2.4, rot = rng() * 6.283;
      const b = this.biomes(x, z), grove = this.n.get(x / 130 + 9, z / 130);
      if (pick > (palms ? 0.1 + grove * 0.9 : (b.vale * 0.16 + b.reg * 0.035 + b.planalto * 0.04 + b.desfiladeiro * 0.03) * (1 + grove * 1.4))) continue;
      if (this.track.nearest(x, z, this.near).dist < this.half + (palms ? 7 : 10)) continue;
      if (this.branches.some((b) => b.nearest(x, z, this.nearB).dist < this.half + 3)) continue;
      if (this.houses.some((o) => Math.hypot(o.x - x, o.z - z) < 8)) continue;
      list.push({ x, z, h, rot, kind: palms ? 'palmeira' : 'acacia' });
    }
    return list;
  }

  /** Presença da costa num ponto, 0 a 1 (neblina do mar). */
  coast(x: number, z: number): number {
    return this.biomes(x, z).costa;
  }

  /** Retângulo do mar, se a etapa passa na costa. */
  get sea(): { x: number; z: number; yaw: number; length: number } | null {
    const i = this.gen.biomas.findIndex((b) => b.tipo === 'costa');
    if (i < 0) return null;
    const a = this.gen.biomas[i - 1]?.ate ?? 0, b = this.gen.biomas[i].ate, p = this.basePoint((a + b) / 2);
    return { x: p.x - p.nx * 1620, z: p.z - p.nz * 1620, yaw: (-this.gen.rumo * Math.PI) / 180, length: (b - a) * this.radius * this.arc + 500 };
  }

  /** Velocidade prudente em m/s num ponto da pista, segundo o roadbook. */
  safeSpeed(s: number): number {
    let v = Infinity;
    for (const z of this.zones) if (s > z.from - 6 && s < z.to + 2) v = Math.min(v, (z.limit - 4) / 3.6);
    for (const h of this.hazards) {
      const w = h.kind === 'oued' || h.kind === 'pedras' ? 24 : h.kind === 'agua' ? 18 : 9;
      if (Math.abs(s - h.s) < w) v = Math.min(v, ((h.kind === 'vala' ? 0.85 : 1) * HAZARD_SPEED[h.kind][h.level - 1]) / 3.6);
    }
    return v;
  }
}

/** Maior velocidade (m/s) a que o salto na amostra `i` aterra a menos de 4,8 m/s contra o solo. */
export function safeJump(h: Float32Array, i: number, st: number): number {
  const slope = Math.atan2(h[i] - h[i - 2], 2 * st);
  for (let v = 8; v < 34; v += 1) {
    const vx = v * Math.cos(slope);
    let vy = v * Math.sin(slope), y = h[i], x = 0;
    const dt = 0.03;
    for (let k = 0; k < 120; k++) {
      x += vx * dt;
      vy -= 9.81 * dt;
      y += vy * dt;
      const u = i + x / st, j = Math.floor(u);
      if (j >= h.length - 2) return 34;
      const g = h[j] + (h[j + 1] - h[j]) * (u - j);
      if (y > g) continue;
      const a = Math.atan2(h[j + 1] - h[j - 1], 2 * st);
      if (vx * Math.sin(a) - vy * Math.cos(a) > 4.8) return v - 1;
      break;
    }
  }
  return 34;
}
