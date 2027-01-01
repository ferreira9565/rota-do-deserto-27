import type { VehicleId } from '../data/vehicles';
import type { Loop } from './engineSynth';
import { VOICES, renderEngine, steps } from './engineSynth';
import { renderGround, renderHit, renderSpace, type GroundId, type HitId } from './groundSynth';

/** Frequências de amostragem: o motor precisa de mais detalhe do que o chão. */
export const RATE = { engine: 44100, ground: 32000 };
/** Variantes de cada pancada, para não se repetirem. */
const HITS: Record<HitId, number> = { seixo: 5, chapa: 3, batente: 3, queda: 2, estouro: 4, engate: 2, valvula: 1, embate: 2 };
export const GROUNDS: GroundId[] = ['gravilha', 'pedra', 'areia', 'agua', 'ronco', 'raspar', 'vento'];

export interface EngineBank { id: VehicleId; on: Loop[]; off: Loop[] }
export interface CommonBank { ground: Map<GroundId, [Float32Array, Float32Array]>; hits: Map<HitId, Float32Array[]>; space: Record<'cabina' | 'deserto', [Float32Array, Float32Array]> }

/** Deixa o ecrã respirar entre duas contas longas. */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/** Sete regimes a fundo e sete a cortar. */
export async function makeEngine(id: VehicleId, idle: number, redline: number): Promise<EngineBank> {
  const at = steps(idle, redline, 7), b: EngineBank = { id, on: [], off: [] };
  for (const rpm of at) {
    b.on.push(renderEngine(VOICES[id], rpm, 1, RATE.engine));
    b.off.push(renderEngine(VOICES[id], rpm, 0, RATE.engine));
    await breathe();
  }
  return b;
}

export async function makeCommon(): Promise<CommonBank> {
  const R = RATE.ground, c: CommonBank = { ground: new Map(), hits: new Map(), space: {} as CommonBank['space'] };
  for (const g of GROUNDS) {
    c.ground.set(g, [renderGround(g, R, 2.7, 1), renderGround(g, R, 2.7, 2)]);
    await breathe();
  }
  for (const [h, n] of Object.entries(HITS) as [HitId, number][]) c.hits.set(h, Array.from({ length: n }, (_, k) => renderHit(h, R, k + 1)));
  for (const s of ['cabina', 'deserto'] as const) c.space[s] = [renderSpace(s, R, 1), renderSpace(s, R, 2)];
  return c;
}
