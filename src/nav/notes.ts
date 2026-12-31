import type { Track } from '../world/track';

export type HazardKind = 'vala' | 'lomba' | 'oued' | 'pedras' | 'duna' | 'agua';
export type Level = 1 | 2 | 3;
export interface Hazard { s: number; kind: HazardKind; level: Level }
/** Zona de velocidade controlada. */
export interface Zone { from: number; to: number; limit: number; nome: string }
export interface Waypoint { s: number; x: number; z: number; r: number }

export type NoteKind = 'partida' | 'cruzamento' | 'rumo' | 'perigo' | 'dz' | 'fz' | 'chegada';
export interface Note {
  s: number;
  kind: NoteKind;
  /** Rumo a seguir depois da nota, em graus inteiros. */
  cap: number;
  /** Mudança de direção em graus: >0 direita. */
  turn: number;
  danger: 0 | Level;
  hazard?: HazardKind;
  offroad: boolean;
  limit?: number;
  /** Número do waypoint validado aqui (1..n). */
  wp?: number;
  branches: Track[];
}

/** Velocidade prudente (km/h) por nível de perigo. */
export const HAZARD_SPEED: Record<HazardKind, [number, number, number]> = {
  vala: [88, 60, 42],
  lomba: [92, 68, 52],
  oued: [84, 64, 48],
  pedras: [80, 62, 50],
  duna: [85, 62, 42],
  agua: [75, 58, 42],
};
export const HAZARD_NAME: Record<HazardKind, string> = {
  vala: 'Vala', lomba: 'Lomba', oued: 'Oued', pedras: 'Pedras', duna: 'Crista', agua: 'Água',
};

export const bearing = (dx: number, dz: number) => ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
/** Diferença angular em ]-180, 180]. */
export const angleDiff = (a: number, b: number) => ((a - b + 540) % 360) - 180;

export function turnText(turn: number): string {
  const a = Math.abs(turn);
  if (a < 12) return 'Em frente';
  const lado = turn > 0 ? 'direita' : 'esquerda';
  return a < 32 ? `Ligeira ${lado}` : a > 75 ? `${lado[0].toUpperCase()}${lado.slice(1)} fechada` : lado[0].toUpperCase() + lado.slice(1);
}

export function noteText(n: Note): string {
  const h = n.hazard ? HAZARD_NAME[n.hazard] : '';
  switch (n.kind) {
    case 'partida': return 'Partida';
    case 'chegada': return 'Chegada';
    case 'dz': return `Zona ${n.limit}`;
    case 'fz': return 'Fim de zona';
    case 'perigo': return h;
    default: return [n.offroad && Math.abs(n.turn) < 12 ? 'Fora de pista' : turnText(n.turn), h.toLowerCase()].filter(Boolean).join(', ');
  }
}

const DIGITS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
export const spokenCap = (cap: number) => String(cap).padStart(3, '0').split('').map((d) => DIGITS[+d]).join(' ');

/** Frase do copiloto; `dist` em metros até à nota. */
export function spokenNote(n: Note, dist: number): string {
  const d = Math.round(dist / 50) * 50;
  const em = d >= 50 ? `Em ${d}, ` : '';
  const danger = n.danger === 3 ? 'perigo três! ' : n.danger === 2 ? 'perigo dois, ' : n.danger === 1 ? 'atenção, ' : '';
  const t = noteText(n).toLowerCase();
  let out = em + danger + t;
  if (n.kind === 'dz') out = `${em}zona controlada, máximo ${n.limit}`;
  if (n.kind === 'cruzamento' || n.kind === 'rumo') out += `, rumo ${spokenCap(n.cap)}`;
  if (n.wp) out += ', waypoint';
  return out[0].toUpperCase() + out.slice(1) + '.';
}
