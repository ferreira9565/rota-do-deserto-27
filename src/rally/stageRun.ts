import type { Waypoint, Zone } from '../nav/notes';
import type { Track } from '../world/track';

/** Penalizações em segundos, à escala do jogo. */
export const PENALTY = { waypoint: 60, recover: 30, recoverBike: 45 } as const;

export function speedingPenalty(excessKmh: number): number {
  if (excessKmh <= 3) return 0; // tolerância do velocímetro
  return excessKmh <= 12 ? 10 : excessKmh <= 30 ? 30 : 60;
}

export interface Penalty { motivo: string; segundos: number }
export type RunEvent =
  | { tipo: 'waypoint'; n: number; total: number }
  | { tipo: 'falhado'; n: number }
  | { tipo: 'zona'; nome: string; limite: number }
  | { tipo: 'fimZona'; excesso: number; segundos: number }
  | { tipo: 'chegada' };

export interface RunCourse { track: Track; waypoints: Waypoint[]; zones: Zone[] }

/** Cronómetro, waypoints e penalizações de uma especial. Lógica pura. */
export class StageRun {
  time = 0;
  finished = false;
  readonly penalties: Penalty[] = [];
  readonly state: ('porValidar' | 'validado' | 'falhado')[];
  zone: Zone | null = null;
  private maxExcess = 0;

  constructor(private readonly course: RunCourse) {
    this.state = course.waypoints.map(() => 'porValidar');
  }

  /** Índice do próximo waypoint por validar. */
  get next(): number {
    let i = this.state.length;
    while (i > 0 && this.state[i - 1] === 'porValidar') i--;
    return i;
  }

  get penaltyTotal() {
    return this.penalties.reduce((a, p) => a + p.segundos, 0);
  }

  get total() {
    return this.time + this.penaltyTotal;
  }

  penalize(motivo: string, segundos: number) {
    this.penalties.push({ motivo, segundos });
  }

  update(x: number, z: number, speedKmh: number, dt: number): RunEvent[] {
    const out: RunEvent[] = [];
    if (this.finished) return out;
    this.time += dt;
    const { waypoints: W, zones, track } = this.course;
    for (let i = this.next; i < W.length; i++) {
      if (Math.hypot(W[i].x - x, W[i].z - z) > W[i].r) continue;
      for (let k = this.next; k < i; k++) {
        this.state[k] = 'falhado';
        this.penalize(`Waypoint ${k + 1} falhado`, PENALTY.waypoint);
        out.push({ tipo: 'falhado', n: k + 1 });
      }
      this.state[i] = 'validado';
      if (i === W.length - 1) {
        this.closeZone(out);
        this.finished = true;
        out.push({ tipo: 'chegada' });
      } else out.push({ tipo: 'waypoint', n: i + 1, total: W.length });
      break;
    }
    if (this.finished) return out;
    // a zona cobre também quem contorna a aldeia de perto
    let inside: Zone | null = null;
    for (const q of zones) {
      const m = track.pointAt((q.from + q.to) / 2);
      if (Math.hypot(m.x - x, m.z - z) > (q.to - q.from) / 2 + 80) continue;
      for (let s = q.from; s <= q.to && !inside; s += 6) {
        const p = track.pointAt(s), rx = x - p.x, rz = z - p.z;
        const along = rx * p.dx + rz * p.dz;
        if (Math.abs(along) <= 3.5 && Math.hypot(rx, rz) < 80) inside = q;
      }
    }
    if (inside && inside !== this.zone) {
      this.closeZone(out);
      this.zone = inside;
      this.maxExcess = 0;
      out.push({ tipo: 'zona', nome: inside.nome, limite: inside.limit });
    } else if (!inside) this.closeZone(out);
    if (this.zone) this.maxExcess = Math.max(this.maxExcess, speedKmh - this.zone.limit);
    return out;
  }

  private closeZone(out: RunEvent[]) {
    if (!this.zone) return;
    const segundos = speedingPenalty(this.maxExcess);
    if (segundos) this.penalize(`Excesso de velocidade em ${this.zone.nome}`, segundos);
    out.push({ tipo: 'fimZona', excesso: Math.max(0, Math.round(this.maxExcess)), segundos });
    this.zone = null;
  }
}
