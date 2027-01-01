const CELL = 0.25, SIZE = 64, SPAN = CELL * SIZE, MAX = 500, DEEP = 0.28;

/** Sulcos deixados na areia: profundidade numa grelha de 25 cm, guardada por blocos e esquecida ao longe. */
export class Ruts {
  private blocks = new Map<string, Float32Array>();
  private key = '';
  private last: Float32Array | undefined;

  private block(x: number, z: number, make: boolean): Float32Array | undefined {
    const k = `${Math.floor(x / SPAN)},${Math.floor(z / SPAN)}`;
    if (k === this.key && (this.last || !make)) return this.last;
    let b = this.blocks.get(k);
    if (!b && make) {
      this.blocks.set(k, (b = new Float32Array(SIZE * SIZE)));
      if (this.blocks.size > MAX) this.blocks.delete(this.blocks.keys().next().value!);
    }
    this.key = k;
    this.last = b;
    return b;
  }

  private static index(x: number, z: number) {
    const i = Math.floor(x / CELL) & (SIZE - 1), j = Math.floor(z / CELL) & (SIZE - 1);
    return j * SIZE + i;
  }

  depth(x: number, z: number): number {
    return this.blocks.size ? (this.block(x, z, false)?.[Ruts.index(x, z)] ?? 0) : 0;
  }

  /** Um pneu passou por aqui e deixou o chão `d` metros abaixo do nível original. */
  press(x: number, z: number, d: number) {
    if (d < 0.008) return;
    const b = this.block(x, z, true)!, i = Ruts.index(x, z);
    if (d > b[i]) b[i] = Math.min(d, DEEP);
  }
}
