/** Frações da resolução do ecrã, da melhor para a mais leve. */
const LEVELS = [1, 0.9, 0.8, 0.7, 0.6];
/** Fotograma lento: acima disto perde-se um quadro a 60 Hz. */
const SLOW = 1 / 52;

/**
 * Resolução dinâmica: desce depressa quando o jogo não chega aos 60 fps e volta a subir com cautela.
 * Só contas, para se poder testar.
 */
export class Pacer {
  private level = 0;
  /** Média móvel do tempo de fotograma (s). */
  private mean = 1 / 60;
  private since = 0;
  /** Nível que já falhou e quanto falta para o voltar a tentar. */
  private bad = -1;
  private ban = 0;

  get scale() {
    return LEVELS[this.level];
  }
  get ms() {
    return this.mean * 1000;
  }

  /** Um fotograma de `dt` segundos. Devolve o que fazer: mudar de escala, baixar a qualidade, ou nada. */
  tick(dt: number): 'escala' | 'qualidade' | null {
    // um soluço isolado (carregar um bloco, mudar de janela) não conta
    if (dt <= 0 || dt > 0.2) return null;
    this.mean += (dt - this.mean) * 0.06;
    this.since += dt;
    this.ban = Math.max(0, this.ban - dt);
    if (this.mean > SLOW && this.since > 1.2) {
      if (this.since < 6) this.ban = this.bad === this.level ? 240 : 45;
      this.bad = this.level;
      this.since = 0;
      // muito abaixo do alvo, desce dois degraus de uma vez
      const next = this.level + (this.mean > SLOW * 1.45 ? 2 : 1);
      this.mean = 1 / 60;
      if (this.level === LEVELS.length - 1) return 'qualidade';
      this.level = Math.min(LEVELS.length - 1, next);
      return 'escala';
    }
    if (this.level > 0 && this.since > 14 && this.mean < SLOW * 0.93 && !(this.ban > 0 && this.level - 1 <= this.bad)) {
      this.level--;
      this.since = 0;
      return 'escala';
    }
    return null;
  }

  /** Depois de mudar a qualidade, recomeça do cimo. */
  reset() {
    this.level = this.since = this.ban = 0;
    this.bad = -1;
    this.mean = 1 / 60;
  }
}
