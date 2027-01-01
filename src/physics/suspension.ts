import type { CarPhys } from './spec';

/** Início do batente, como fração do curso. */
const STOP = 0.84, KNEE = 0.9;

/** Constantes de mola e amortecedor de um canto. */
export class Corner {
  k = 0;
  cBump = 0;
  cReb = 0;
  /** Distância do topo do curso ao cubo com o carro parado. */
  rest = 0;
  constructor(private s: CarPhys['suspension'], sprung: number) {
    this.tune(sprung);
  }

  tune(sprung: number) {
    const s = this.s, w = 2 * Math.PI * s.hz, crit = 2 * sprung * w, t = s.travel;
    this.k = sprung * w * w;
    this.cBump = crit * s.bump;
    this.cReb = crit * s.rebound;
    // onde a mola progressiva equilibra o peso
    let x = 0;
    for (let i = 0; i < 30; i++) x = (sprung * 9.81) / (this.k * (1 + s.progressive * (x / t) ** 2));
    this.rest = t - x;
  }

  /** Força da mola e do amortecedor (N) para compressão `x` e velocidade `v` (>0 a comprimir). */
  force(x: number, v: number, spring: number, damper: number): number {
    const s = this.s;
    const c = v > 0 ? this.cBump : this.cReb, av = Math.abs(v);
    // degressivo na velocidade e, como nos amortecedores de bypass, cada vez mais firme no fundo do curso
    const deep = Math.max(0, x / s.travel - 0.35) / 0.65;
    const d = c * (Math.min(av, KNEE) + Math.max(0, av - KNEE) * 0.5) * (1 + s.bypass * deep * deep) * Math.sign(v) * damper;
    return Math.max(0, this.k * spring * x * (1 + s.progressive * (x / s.travel) ** 2) + d);
  }

  /** Batente de borracha e hidráulico: absorve muito mais do que devolve. */
  stop(x: number, v: number): number {
    const t = this.s.travel, p = (x - t * STOP) / (t * (1 - STOP));
    if (p <= 0) return 0;
    return this.k * t * 3 * p * p * (v > 0 ? 1 : 0.12) + (v > 0 ? this.cBump * 3 * v * Math.min(1, p) : 0);
  }
}
