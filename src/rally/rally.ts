import { hashCell, makeRng } from '../core/rng';
import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { rivalsFor } from '../data/rivals';
import { STAGES, type Biome, type StageData } from '../data/stages';
import { vehicleById, type VehicleId } from '../data/vehicles';
import type { Part } from '../vehicle/damage';

export const PLAYER = 'jogador';
export interface Row { id: string; t: number; p: number; out?: boolean }
export interface StageResult { stage: string; rows: Row[] }
export type KitItem = Part | 'pneu';
export interface CarState { parts: Record<Part, number>; tyres: number[] }

export interface Rally {
  v: 1;
  cat: VehicleId;
  level: DifficultyId;
  seed: number;
  /** Índice em STAGES da jornada atual. */
  day: number;
  /** antes = por disputar; depois = resultado feito, no bivouac. */
  fase: 'antes' | 'depois' | 'fim';
  results: StageResult[];
  car: CarState;
  /** Minutos de assistência por gastar. */
  service: number;
  /** Peças levadas para a maratona. */
  kit: KitItem[];
}

export const newCar = (): CarState => ({ parts: { suspensao: 0, motor: 0, direcao: 0 }, tyres: [1, 1, 1, 1] });
export const KIT_SIZE = 3;

export function newRally(cat: VehicleId, level: DifficultyId, seed: number): Rally {
  return { v: 1, cat, level, seed, day: 0, fase: 'antes', results: [], car: newCar(), service: 0, kit: ['suspensao', 'direcao', 'pneu'] };
}

export const today = (r: Rally): StageData => STAGES[r.day];
export const isSpecial = (s: StageData) => s.especialKm > 0;
/** Refúgio entre as duas etapas maratona: sem assistência. */
export const isRefuge = (r: Rally) => r.fase === 'depois' && today(r).id === '8';

// ---------------------------------------------------------------- adversários

const TERRAIN: Record<Biome, [number, number, number]> = {
  // [dunas, pedra, pista]
  vale: [0.3, 0, 0.7], erg: [1, 0, 0], reg: [0, 0.7, 0.3], algarve: [0, 0.7, 0.3], rekkam: [0, 0.9, 0.1],
  planalto: [0, 0.1, 0.9], dunetas: [0.7, 0, 0.3], desfiladeiro: [0.6, 0.1, 0.3], costa: [0.5, 0, 0.5],
};

/** Tempos dos adversários numa especial; sempre iguais para a mesma seed. */
export function simulateRivals(stage: StageData, cat: VehicleId, level: DifficultyId, seed: number, order: string[] = [], out: ReadonlySet<string> = new Set()): Row[] {
  const g = stage.gen!, rng = makeRng(hashCell(seed, g.seed, 77));
  const mix = [0, 0, 0];
  let from = 0;
  for (const b of g.biomas) {
    TERRAIN[b.tipo].forEach((w, i) => (mix[i] += w * (b.ate - from)));
    from = b.ate;
  }
  const ref = (g.ref * vehicleById(cat).pace) / DIFFICULTIES[level].rivals;
  const rows: Row[] = [];
  for (const r of rivalsFor(cat)) {
    const u = Array.from({ length: 10 }, rng); // consumo fixo: um abandono não muda os tempos dos outros
    if (out.has(r.id)) continue;
    const apt = mix[0] * r.dunas + mix[1] * r.pedra + mix[2] * r.pista - 0.5;
    let f = 0.985 + (1 - r.skill) * 0.17 - apt * 0.055 - r.risco * 0.012 + (u[0] + u[1] + u[2] - 1.5) * 0.026;
    const pos = order.indexOf(r.id);
    if (pos >= 0 && pos < 3) f += [0.022, 0.012, 0.006][pos]; // abrir a pista custa tempo
    let t = ref * f, p = 0;
    const scale = Math.min(1, g.ref / 300);
    if (u[3] < 0.13 * (1.35 - r.nav) * (g.falsas ? 1.8 : 1)) t += (25 + u[4] * 85) * scale;
    if (u[5] < 0.1 + r.risco * 0.05) t += 12 + u[6] * 14;
    if (g.aldeias.length && u[7] < 0.05 + r.risco * 0.05) p += u[8] < 0.6 ? 10 : 30;
    const row: Row = { id: r.id, t: Math.round(t * 10) / 10, p };
    if (u[9] < (0.006 + r.risco * 0.016) * scale) row.out = true;
    rows.push(row);
  }
  return rows;
}

// ------------------------------------------------------------- classificações

export const rowTotal = (r: Row) => r.t + r.p;
export function stageRanking(res: StageResult): Row[] {
  return [...res.rows].sort((a, b) => Number(!!a.out) - Number(!!b.out) || rowTotal(a) - rowTotal(b));
}

export function general(results: StageResult[]): Row[] {
  const sum = new Map<string, Row>();
  for (const s of results)
    for (const r of s.rows) {
      const q = sum.get(r.id) ?? { id: r.id, t: 0, p: 0 };
      q.t += r.t;
      q.p += r.p;
      if (r.out) q.out = true;
      sum.set(r.id, q);
    }
  return [...sum.values()].sort((a, b) => Number(!!a.out) - Number(!!b.out) || rowTotal(a) - rowTotal(b));
}

export const position = (rows: Row[], id: string) => rows.findIndex((r) => r.id === id) + 1;

const retired = (r: Rally) => new Set(r.results.flatMap((s) => s.rows.filter((q) => q.out).map((q) => q.id)));

/** Ordem de partida: a classificação da especial anterior; no prólogo, por número, com o jogador a meio. */
export function startOrder(r: Rally): string[] {
  const gone = retired(r), last = r.results[r.results.length - 1];
  if (last) return stageRanking(last).map((q) => q.id).filter((id) => !gone.has(id));
  const ids = rivalsFor(r.cat).map((q) => q.id);
  ids.splice(7, 0, PLAYER);
  return ids;
}

export const rivalsToday = (r: Rally) => simulateRivals(today(r), r.cat, r.level, r.seed, startOrder(r), retired(r));

// ------------------------------------------------------------------- jornada

/** Minutos disponíveis no bivouac: ligações longas roubam tempo. */
export function serviceMinutes(s: StageData, level: DifficultyId): number {
  const base = level === 'facil' ? 80 : level === 'lenda' ? 45 : 60;
  return base - (s.totalKm - s.especialKm > 250 ? 15 : 0);
}
/** Minutos para pôr uma peça como nova. */
export const REPAIR_MINUTES: Record<Part, number> = { suspensao: 55, motor: 70, direcao: 40 };

export function finishStage(r: Rally, player: { t: number; p: number }, car: CarState) {
  if (r.fase !== 'antes' || !isSpecial(today(r))) throw new Error('Não há especial para fechar');
  const rows = [...rivalsToday(r), { id: PLAYER, t: Math.round(player.t * 10) / 10, p: player.p }];
  r.results.push({ stage: today(r).id, rows });
  r.car = { parts: { ...car.parts }, tyres: [...car.tyres] };
  r.fase = 'depois';
  if (isRefuge(r)) r.service = 0;
  else {
    r.service = serviceMinutes(today(r), r.level);
    r.car.tyres = [1, 1, 1, 1]; // a assistência monta sempre pneus novos
  }
}

/** Abandono de uma especial: tempo máximo, mas o rali continua. */
export function abandonTimes(s: StageData, cat: VehicleId) {
  return { t: Math.round(s.gen!.ref * vehicleById(cat).pace * 1.6), p: 300 };
}

/** Gasta até `minutes` na peça; devolve os minutos usados. */
export function repairPart(r: Rally, part: Part, minutes: number): number {
  const need = Math.ceil(r.car.parts[part] * REPAIR_MINUTES[part]);
  const used = Math.min(minutes, r.service, need);
  if (used <= 0) return 0;
  r.service -= used;
  r.car.parts[part] = used >= need ? 0 : r.car.parts[part] - used / REPAIR_MINUTES[part];
  return used;
}

/** No refúgio, usa uma peça levada: remendo parcial. */
export function useKit(r: Rally, item: KitItem): boolean {
  const i = r.kit.indexOf(item);
  if (i < 0 || !isRefuge(r)) return false;
  if (item === 'pneu') {
    const w = r.car.tyres.indexOf(Math.min(...r.car.tyres));
    r.car.tyres[w] = 1;
  } else r.car.parts[item] = Math.max(0, r.car.parts[item] - 0.45);
  r.kit.splice(i, 1);
  return true;
}

/** Passa à jornada seguinte. */
export function nextDay(r: Rally) {
  const special = isSpecial(today(r));
  if (special && r.fase !== 'depois') throw new Error('A especial ainda não foi disputada');
  if (r.day >= STAGES.length - 1) {
    r.fase = 'fim';
    return;
  }
  r.day++;
  r.fase = 'antes';
  r.service = 0;
  if (today(r).tipo === 'descanso') r.car = newCar();
  if (today(r).id === '7') r.kit = ['suspensao', 'direcao', 'pneu'];
}
