import type { Note } from './notes';

/** Conta-quilómetros e posição no roadbook. Só sabe o que as rodas andaram. */
export class Navigator {
  /** Distância indicada (m). */
  odo = 0;
  /** Primeira nota ainda por cumprir. */
  index = 1;
  private spoken = 0;
  constructor(readonly notes: Note[]) {}

  get current(): Note {
    return this.notes[Math.min(this.index, this.notes.length - 1)];
  }

  get toNext() {
    return this.current.s - this.odo;
  }

  advance(metres: number) {
    this.odo += metres;
    while (this.index < this.notes.length - 1 && this.odo > this.current.s + 18) this.index++;
  }

  /** Acerto fino do conta-quilómetros. */
  trim(metres: number) {
    this.odo = Math.max(0, this.odo + metres);
    this.index = 1;
    this.advance(0);
  }

  /** Estou em cima desta nota: acerta a distância pela mais próxima. */
  sync(): Note {
    let best = this.notes[0];
    for (const n of this.notes) if (Math.abs(n.s - this.odo) < Math.abs(best.s - this.odo)) best = n;
    this.odo = best.s;
    this.index = 1;
    this.advance(0);
    return best;
  }

  setTo(s: number) {
    this.odo = s;
    this.index = 1;
    this.advance(0);
  }

  /** Nota que o copiloto deve ler agora, uma só vez. */
  toSpeak(speed: number): { note: Note; dist: number } | null {
    const lead = Math.max(90, speed * 5.5);
    for (let i = Math.max(this.index, this.spoken + 1); i < this.notes.length; i++) {
      const d = this.notes[i].s - this.odo;
      if (d > lead) return null;
      this.spoken = i;
      if (d > 12) return { note: this.notes[i], dist: d };
    }
    return null;
  }

  /** Volta a permitir a leitura a partir da nota atual (depois de recuperar). */
  rewindSpeech() {
    this.spoken = this.index - 1;
  }
}
