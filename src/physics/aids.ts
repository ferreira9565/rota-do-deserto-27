import { clamp, clamp01 } from '../core/math';

/** Ajudas à condução. Só mexem em travões, gás e caixa: nenhuma empurra o chassis. */
export interface Aids { abs: boolean; tc: boolean; esc: boolean; auto: boolean }
export const ALL_AIDS: Aids = { abs: true, tc: true, esc: true, auto: true };
export const NO_AIDS: Aids = { abs: false, tc: false, esc: false, auto: false };

interface W { kappa: number; kp: number; grounded: boolean }

export class AidControl {
  /** Alívio do travão por roda e corte do gás: 1 = nenhum. */
  readonly release = [1, 1, 1, 1];
  cut = 1;
  /** Travagem extra por roda pedida pela estabilidade, 0 a 1. */
  readonly extra = [0, 0, 0, 0];

  step(a: Aids, wheels: W[], v: number, braking: boolean, yaw: number, yawWant: number, beta: number, dt: number) {
    for (let i = 0; i < 4; i++) {
      const w = wheels[i], over = -w.kappa / w.kp;
      if (a.abs && braking && v > 2 && w.grounded && over > 1.15) this.release[i] = Math.max(0.1, this.release[i] - 14 * dt);
      else if (!a.abs || over < 0.95) this.release[i] = Math.min(1, this.release[i] + 7 * dt);
    }
    // `beta` = ângulo entre o nariz e o movimento; a derrapar muito, a estabilidade também corta o gás
    // controlo de tração: aceita alguma patinagem, que na areia faz falta
    let most = 0;
    for (const w of wheels) if (w.grounded) most += Math.max(0, w.kappa / w.kp) / 4;
    const lim = 1.5, drift = a.esc && v > 5 ? clamp(1 - (Math.abs(beta) - 0.3) * 3, 0.1, 1) : 1;
    const goal = Math.min(drift, a.tc && v > 1.5 ? clamp(1 - (most - lim) * 0.45, 0.25, 1) : 1);
    this.cut += clamp(goal - this.cut, -8 * dt, 3 * dt);
    // estabilidade: trava a roda de fora à frente quando a traseira foge, e a de dentro atrás quando a frente alarga
    this.extra.fill(0);
    // a roda que a estabilidade trava também não pode bloquear
    const press = (i: number, k: number) => (this.extra[i] = k * clamp01(2 + wheels[i].kappa / wheels[i].kp));
    if (!a.esc || v < 5) return;
    const slide = Math.abs(beta) - 0.3;
    if (slide > 0) {
      press(beta > 0 ? 1 : 0, clamp01(slide * 2.5) * 0.75);
      return;
    }
    const s = Math.sign(yaw) || 1, over = Math.abs(yaw) - (Math.sign(yawWant) === s ? Math.abs(yawWant) : 0) - 0.28;
    // yaw > 0 é virar à esquerda: por fora fica a direita
    if (over > 0) press(s > 0 ? 1 : 0, clamp01(over * 1.6) * 0.75);
    else {
      const under = Math.abs(yawWant) - Math.abs(yaw) - 0.45;
      if (under > 0) press(yawWant > 0 ? 2 : 3, clamp01(under) * 0.25);
    }
  }
}
