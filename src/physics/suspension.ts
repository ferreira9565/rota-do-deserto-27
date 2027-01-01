import type { CarPhys } from './spec';

/** Início do batente, como fração do curso. */
const STOP = 0.86;
/**
 * Amortecedor digressivo. Até ao joelho (m/s) segura o balanço do corpo; acima dele abre as válvulas e deixa a roda subir e descer sozinha.
 * Os números são o que resta do declive inicial: sem este alívio, uma pedra empurra o carro inteiro e quem trabalha é o pneu.
 */
const KNEE = 0.25, OPEN = { bump: 0.12, rebound: 0.2 };
/** Fração do curso a partir da qual o amortecedor endurece por posição, como nos de bypass. */
const ZONE = { bump: 0.62, rebound: 0.55 };

/** Constantes de mola e amortecedor de um canto. */
export class Corner {
  /** Rigidez no início do curso (N/m). */
  k = 0;
  /** Força da mola já com a roda pendurada: a pré-carga deixa usar molas macias sem o carro assentar no fundo. */
  preload = 0;
  cBump = 0;
  cReb = 0;
  /** Distância do topo do curso ao cubo com o carro parado. */
  rest = 0;
  /** Peso suspenso deste canto (N). */
  private load = 0;
  constructor(private s: CarPhys['suspension'], sprung: number) {
    this.tune(sprung);
  }

  tune(sprung: number) {
    const s = this.s, w = 2 * Math.PI * s.hz, ride = sprung * w * w, crit = 2 * sprung * w, x = s.travel * s.sag;
    this.load = sprung * 9.81;
    // `hz` vale à altura de marcha, onde a mola progressiva já endureceu um pouco
    this.k = ride / (1 + 3 * s.progressive * s.sag ** 2);
    this.preload = Math.max(0, this.load - this.coil(x));
    this.cBump = crit * s.bump;
    this.cReb = crit * s.rebound;
    this.rest = s.travel - x;
  }

  private coil(x: number) {
    return this.k * x * (1 + this.s.progressive * (x / this.s.travel) ** 2);
  }

  /** Força da mola e do amortecedor (N) para compressão `x` e velocidade `v` (>0 a comprimir). */
  force(x: number, v: number, spring: number, damper: number): number {
    const s = this.s, bump = v > 0, av = Math.abs(v), way = bump ? 'bump' : 'rebound';
    const deep = Math.max(0, x / s.travel - ZONE[way]) / (1 - ZONE[way]);
    // no fundo do curso as válvulas de alívio deixam de contar: é aí que se gasta uma aterragem
    const open = OPEN[way] + (0.9 - OPEN[way]) * Math.min(1, deep * 1.6);
    const d = (bump ? this.cBump : this.cReb) * (Math.min(av, KNEE) + Math.max(0, av - KNEE) * open) * (1 + s.bypass * (bump ? 1 : 2) * deep) * Math.sign(v) * damper;
    // a estender, o amortecedor pode puxar a roda do chão, mas não mais do que meio peso do canto
    return Math.max(-0.5 * this.load, spring * (this.preload + this.coil(x)) + d);
  }

  /** Batente de borracha e hidráulico: absorve muito mais do que devolve. */
  stop(x: number, v: number): number {
    const t = this.s.travel, p = (x - t * STOP) / (t * (1 - STOP));
    if (p <= 0) return 0;
    return (this.load / t) * 9 * p * p * (v > 0 ? 1 : 0.12) * t * 0.35 + (v > 0 ? this.cBump * 4 * v * Math.min(1, p) : 0);
  }
}
