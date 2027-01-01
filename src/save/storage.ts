import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { STAGES } from '../data/stages';
import { VEHICLES, type VehicleId } from '../data/vehicles';
import type { Quality } from '../gfx/post';
import type { Rally } from '../rally/rally';

export interface Options {
  level: DifficultyId;
  cat: VehicleId;
  voz: boolean;
  som: number;
  vozVolume: number;
  sombras: boolean;
  /** Cor e contraste, 0 a 1. */
  cor: number;
  /** Tamanho das indicações no ecrã, 1 = automático. */
  painel: number;
  /** Roadbook em papel no ecrã, além dos pictogramas. */
  papel: boolean;
  /** Arrasto de movimento. */
  arrasto: boolean;
  /** Ajudas à condução, cada uma por si. */
  abs: boolean;
  tracao: boolean;
  estabilidade: boolean;
  caixa: boolean;
  vibracao: boolean;
  /** Peças, pneus e chapa estragam-se. */
  danos: boolean;
  /** Baixa a resolução quando o jogo não chega aos 60 fps. */
  dinamica: boolean;
  /** Medidor de fluidez no ecrã. */
  medidor: boolean;
  /** 0 baixa, 1 média, 2 alta. */
  qualidade: Quality;
}
export const DEFAULTS: Options = { level: 'normal', cat: 'ultimate', voz: true, som: 0.8, vozVolume: 1, sombras: true, arrasto: true, papel: false, abs: true, tracao: true, estabilidade: true, caixa: true, vibracao: true, danos: true, dinamica: true, medidor: false, cor: 0.5, painel: 1, qualidade: 2 };

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const RALLY = 'rd27.rali', OPTIONS = 'rd27.opcoes', BEST = 'rd27.recorde.';

/** Gravação em localStorage. Falha em silêncio: o jogo funciona sem ela. */
export class Save {
  private store: Store | null;
  constructor(store?: Store) {
    try {
      this.store = store ?? localStorage;
    } catch {
      this.store = null;
    }
  }

  private read(key: string): unknown {
    try {
      const t = this.store?.getItem(key);
      return t ? JSON.parse(t) : null;
    } catch {
      return null;
    }
  }

  private write(key: string, value: unknown): boolean {
    try {
      if (!this.store) return false;
      this.store.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  saveRally(r: Rally) {
    return this.write(RALLY, r);
  }

  loadRally(): Rally | null {
    const r = this.read(RALLY);
    return validRally(r) ? r : null;
  }

  clearRally() {
    try {
      this.store?.removeItem(RALLY);
    } catch {
      /* nada a apagar */
    }
  }

  saveOptions(o: Options) {
    return this.write(OPTIONS, o);
  }

  loadOptions(): Options {
    const o = (this.read(OPTIONS) ?? {}) as Partial<Options>, d = { ...DEFAULTS };
    if (o.level && o.level in DIFFICULTIES) d.level = o.level;
    if (VEHICLES.some((v) => v.id === o.cat)) d.cat = o.cat!;
    for (const k of ['voz', 'sombras', 'arrasto', 'abs', 'tracao', 'estabilidade', 'caixa', 'vibracao', 'dinamica', 'papel'] as const) if (typeof o[k] === 'boolean') d[k] = o[k];
    if (o.qualidade === 0 || o.qualidade === 1 || o.qualidade === 2) d.qualidade = o.qualidade;
    if (typeof o.painel === 'number' && o.painel >= 0.8 && o.painel <= 1.3) d.painel = o.painel;
    for (const k of ['som', 'vozVolume', 'cor'] as const) if (typeof o[k] === 'number' && o[k] >= 0 && o[k] <= 1) d[k] = o[k];
    return d;
  }

  best(key: string): number | null {
    const v = this.read(BEST + key);
    return typeof v === 'number' && v > 0 ? v : null;
  }

  /** Guarda se for melhor; devolve true em caso de recorde. */
  record(key: string, time: number): boolean {
    const b = this.best(key);
    if (b !== null && b <= time) return false;
    this.write(BEST + key, time);
    return true;
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Rejeita gravações corrompidas ou de outra versão em vez de rebentar a meio do rali. */
export function validRally(x: unknown): x is Rally {
  const r = x as Rally;
  if (!r || typeof r !== 'object' || r.v !== 1) return false;
  if (!VEHICLES.some((v) => v.id === r.cat) || !(r.level in DIFFICULTIES) || !isNum(r.seed)) return false;
  if (!Number.isInteger(r.day) || r.day < 0 || r.day >= STAGES.length || !['antes', 'depois', 'fim'].includes(r.fase)) return false;
  if (!isNum(r.service) || !Array.isArray(r.kit) || !Array.isArray(r.results)) return false;
  if (!r.results.every((s) => Array.isArray(s?.rows) && STAGES.some((q) => q.id === s.stage) && s.rows.every((q) => typeof q?.id === 'string' && isNum(q.t) && isNum(q.p)))) return false;
  const c = r.car;
  if (!c?.parts || ![c.parts.suspensao, c.parts.motor, c.parts.direcao].every(isNum) || !Array.isArray(c.tyres) || c.tyres.length !== 4 || !c.tyres.every(isNum)) return false;
  const done = STAGES.slice(0, r.day + (r.fase === 'antes' ? 0 : 1)).filter((s) => s.especialKm > 0).map((s) => s.id);
  return done.join() === r.results.map((s) => s.stage).join();
}
