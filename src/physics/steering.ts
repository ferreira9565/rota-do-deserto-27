import { clamp } from '../core/math';
import type { CarPhys } from './spec';

/**
 * Ângulo das rodas. O máximo diminui com a velocidade, mas chega sempre para pôr os pneus no limite.
 * Com o volante solto, as rodas alinham-se com o movimento, como num carro a sério.
 */
export class Steering {
  angle = 0;
  constructor(private s: CarPhys['steer'], private wheelbase: number) {}

  limit(v: number) {
    return Math.min(this.s.lock, Math.atan((this.wheelbase * 7) / Math.max(v * v, 1)) + 0.15);
  }

  /** `beta` = direção em que o eixo da frente se move face ao nariz (rad). */
  step(input: number, v: number, beta: number, limit: number, bias: number, dt: number) {
    const s = this.s, self = clamp(beta, -0.6, 0.6) * (1 - 0.65 * Math.abs(input));
    const want = clamp(input * this.limit(v) + self * 0.85, -s.lock, s.lock) * limit + bias;
    const rate = s.rate * dt;
    this.angle += clamp(want - this.angle, -rate, rate);
  }

  /** Ackermann: a roda de dentro vira mais. */
  wheel(x: number, halfTrack: number) {
    const a = this.angle;
    if (Math.abs(a) < 1e-4) return a;
    const R = this.wheelbase / Math.tan(a);
    return Math.atan(this.wheelbase / (R - Math.sign(x) * halfTrack * 0.6));
  }
}
