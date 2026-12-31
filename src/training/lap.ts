const SECTORS = 8;

/** Cronómetro de volta: só conta se todos os setores forem passados por ordem. */
export class LapTimer {
  time = 0;
  running = false;
  private next = 1;
  constructor(private length: number) {}

  reset() {
    this.time = 0;
    this.running = false;
    this.next = 1;
  }

  /** `s` = posição na pista ou NaN se fora dela. Devolve o tempo quando a volta fecha. */
  update(s: number, dt: number, moving: boolean): number | null {
    if (!this.running) {
      if (moving) this.running = true;
      return null;
    }
    this.time += dt;
    if (Number.isNaN(s)) return null;
    const sector = Math.floor((s / this.length) * SECTORS) % SECTORS;
    if (sector !== this.next % SECTORS) return null;
    if (this.next === SECTORS) {
      const t = this.time;
      this.time = 0;
      this.next = 1;
      return t;
    }
    this.next++;
    return null;
  }

  penalize(seconds: number) {
    if (this.running) this.time += seconds;
  }
}
