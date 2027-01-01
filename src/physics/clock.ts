/** Passo da física: 120 Hz, seja qual for a taxa de fotogramas. */
export const STEP = 1 / 120;

/** Converte tempo de fotogramas em passos fixos. `alpha` é a fração para interpolar o desenho. */
export class FixedClock {
  private acc = 0;
  /** Chama `fn` uma vez por passo vencido. */
  advance(dt: number, fn: () => void) {
    this.acc += dt;
    // a folga evita perder um passo por arredondamento quando o fotograma é múltiplo exato
    while (this.acc >= STEP - 1e-9) {
      this.acc -= STEP;
      fn();
    }
  }
  get alpha() {
    return Math.max(0, Math.min(1, this.acc / STEP));
  }
}
