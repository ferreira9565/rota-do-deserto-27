import { clamp, clamp01 } from '../core/math';
import { S, type Pressure } from '../data/surfaces';

export interface WheelLoad { grounded: boolean; load: number; slip: number; vLat: number; vLong: number; w: Float32Array }
export type Part = 'suspensao' | 'motor' | 'direcao';
export const PART_NAME: Record<Part, string> = { suspensao: 'Suspensão', motor: 'Motor', direcao: 'Direção' };

export const SPARES = 2;
/** Velocidade máxima com uma peça partida (m/s): 50 km/h. */
const LIMP = 50 / 3.6;
export interface Repair { label: string; seconds: number; apply(): void }

/** Desgaste na pedra por nível de pressão: baixa fura mais. */
const PUNCTURE: Record<Pressure, number> = { 0: 1.9, 1: 1, 2: 0.55 };

/** Estado mecânico do veículo. 0 = novo, 1 = no limite. */
export class Damage {
  enabled = false;
  /** Danos desligados nas opções: nada se estraga, e o que já vinha estragado não se sente nem se perde. */
  off = false;
  /** Multiplicador da dificuldade. */
  severity = 1;
  /** Robustez do veículo. */
  tough = 1;
  /** Duas rodas: só contam os pneus 0 e 2. */
  bike = false;
  readonly parts: Record<Part, number> = { suspensao: 0, motor: 0, direcao: 0 };
  /** Saúde de cada pneu, 1 a 0; a zero está furado. */
  readonly tyres = [1, 1, 1, 1];
  /** Cada pneu gasta-se ao seu ritmo: os furos não vêm todos ao mesmo tempo. */
  readonly wear = [1, 0.8, 1.15, 0.9];
  spares = SPARES;
  /** Temperatura do motor em °C. */
  temp = 80;
  /** Lado para onde a direção empenada puxa. */
  pull = 0;
  private events: string[] = [];
  private last = '';

  reset() {
    this.parts.suspensao = this.parts.motor = this.parts.direcao = this.pull = 0;
    this.tyres.fill(1);
    this.spares = SPARES;
    this.temp = 80;
    this.events.length = 0;
    this.last = '';
  }

  /** Sorteia o desgaste relativo dos pneus. */
  shuffleWear(rng: () => number) {
    for (let i = 0; i < 4; i++) this.wear[i] = 0.6 + rng() * 0.9;
  }

  isFlat(i: number) {
    return !this.off && this.tyres[i] <= 0;
  }

  /** Avisos novos desde a última leitura. */
  takeEvents(): string[] {
    return this.events.splice(0);
  }

  private hurt(p: Part, amount: number) {
    if (!this.enabled || this.off || amount <= 0) return;
    const was = this.parts[p], now = (this.parts[p] = Math.min(1, was + (amount * this.severity) / this.tough));
    if (was < 0.98 && now >= 0.98) return void this.events.push(`${PART_NAME[p]} ${p === 'motor' ? 'partido' : 'partida'}: máximo 50 km/h. Para e remenda com G`);
    for (const [lim, txt] of [[0.3, 'com folga'], [0.6, 'danificad'], [0.9, 'quase partid']] as const)
      if (was < lim && now >= lim) {
        const end = lim === 0.3 ? '' : p === 'motor' ? 'o' : 'a';
        this.events.push(`${PART_NAME[p]} ${lim === 0.3 && p === 'motor' ? 'a falhar' : txt + end}`);
      }
  }

  /** Aterragem: velocidade contra o solo em m/s. */
  landing(v: number) {
    this.hurt('suspensao', Math.max(0, v - 4.6) ** 1.35 * 0.034);
    this.hurt('direcao', Math.max(0, v - 6) * 0.03);
    this.hurt('motor', Math.max(0, v - 8) * 0.03);
  }

  /** Fim de curso de uma roda a `v` m/s, por passo de `dt`. */
  bottomOut(i: number, v: number, dt: number) {
    const e = Math.max(0, v - 1.6);
    this.hurt('suspensao', e * dt * 0.62);
    if (i < 2) this.hurt('direcao', e * dt * 0.28);
  }

  /** Batente no fim do curso: dano proporcional à energia que ele teve de absorver (J). */
  bump(i: number, joules: number) {
    const e = Math.max(0, joules - 350) / 1000, d = e * (1 + 0.2 * e);
    this.hurt('suspensao', d * 0.13);
    if (i < 2) this.hurt('direcao', d * 0.05);
    this.hurt('motor', Math.max(0, e - 4) * 0.02);
  }

  /** Pancadas por mostrar na carroçaria: força e direção de onde vieram, no referencial do carro. */
  private hits: { dv: number; x: number; z: number }[] = [];
  takeHits() {
    return this.hits.length ? this.hits.splice(0) : this.hits;
  }

  /** Pancada na carroçaria: variação brusca de velocidade em m/s; `side` >0 = pela direita, `back` >0 = por trás. */
  crash(dv: number, side: number, back = 0) {
    if (this.off) return;
    if (this.hits.length < 8) this.hits.push({ dv, x: side / dv, z: back / dv });
    const e = Math.max(0, dv - 1.2);
    if (e > 0 && this.enabled) this.pull = clamp(this.pull - Math.sign(side || 1) * e * 0.06, -1, 1);
    this.hurt('direcao', e * 0.055);
    this.hurt('motor', e * 0.04);
    this.hurt('suspensao', e * 0.03);
  }

  step(dt: number, wheels: WheelLoad[], nominal: number, pressure: Pressure, rpmFrac: number, throttle: number, speed: number) {
    if (!this.enabled || this.off) return;
    let slip = 0;
    wheels.forEach((w, k) => {
      const i = this.bike ? k * 2 : k;
      slip += Math.max(0, w.slip) / wheels.length;
      if (!w.grounded || this.isFlat(i)) return;
      const hard = w.w[S.pedra] + w.w[S.gravilha] * 0.07;
      const v = Math.abs(w.vLong), over = clamp(w.load / nominal - 1.4, 0, 2.5);
      const rate = 0.17 * hard * PUNCTURE[pressure] * (Math.max(0, v - 13) * 0.0022 + over * v * 0.0035 + (Math.abs(w.vLat) + Math.abs(w.slip)) * 0.0035);
      this.tyres[i] = Math.max(0, this.tyres[i] - rate * this.wear[i] * this.severity * dt);
      if (this.isFlat(i)) this.events.push(this.bike ? `Furo: roda ${i ? 'de trás' : 'da frente'}` : `Furo: ${['dianteira esquerda', 'dianteira direita', 'traseira esquerda', 'traseira direita'][i]}`);
    });
    const goal = 72 + 52 * rpmFrac * rpmFrac * throttle + slip * 3.2 - Math.min(speed, 35) * 0.34;
    this.temp += ((goal - this.temp) / 16) * dt;
    if (this.temp > 112) {
      this.hurt('motor', (this.temp - 112) * 0.0011 * dt);
      if (this.last !== 'quente') this.events.push('Motor a aquecer: alivia o gás');
      this.last = 'quente';
    } else if (this.temp < 104) this.last = '';
  }

  /** Peça completamente partida, se houver. */
  get broken(): Part | null {
    if (this.off) return null;
    return (Object.keys(this.parts) as Part[]).find((p) => this.parts[p] >= 0.98) ?? null;
  }

  /** Com uma peça partida só se segue devagar. */
  topSpeed(normal: number) {
    return this.enabled && this.broken ? Math.min(normal, LIMP) : normal;
  }

  // efeitos na condução
  private felt(p: Part) {
    return this.off ? 0 : this.parts[p];
  }
  get power() {
    return 1 - 0.55 * this.felt('motor') ** 1.2;
  }
  get spring() {
    return 1 - 0.28 * this.felt('suspensao');
  }
  get damper() {
    return 1 - 0.55 * this.felt('suspensao');
  }
  get steerLimit() {
    return 1 - 0.38 * this.felt('direcao');
  }
  /** Desvio permanente da direção (rad). */
  get steerBias() {
    return this.pull * this.felt('direcao') * 0.05;
  }

  /** O que se pode fazer parado na pista, sem assistência. */
  nextRepair(): Repair | null {
    if (this.off) return null;
    const i = this.tyres.findIndex((t) => t <= 0);
    if (i >= 0 && this.spares > 0)
      return { label: 'Trocar roda', seconds: 10, apply: () => { this.tyres[i] = 1; this.spares--; } };
    const worst = (Object.keys(this.parts) as Part[]).sort((a, b) => this.parts[b] - this.parts[a])[0];
    if (this.parts[worst] > 0.5)
      return { label: `Remendar ${PART_NAME[worst].toLowerCase()}`, seconds: 20, apply: () => { this.parts[worst] = 0.4; if (worst === 'motor') this.temp = Math.min(this.temp, 90); } };
    return null;
  }

  get worst() {
    return clamp01(Math.max(...Object.values(this.parts)));
  }
}
