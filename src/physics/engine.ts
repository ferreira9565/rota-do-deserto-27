import { clamp01, lerp } from '../core/math';
import type { CarPhys } from './spec';

const RPM = 60 / (2 * Math.PI);

/** Motor com inércia própria. Velocidades em rad/s. */
export class Engine {
  w: number;
  constructor(private e: CarPhys['engine']) {
    this.w = e.idle / RPM;
  }
  get rpm() {
    return this.w * RPM;
  }
  set rpm(v: number) {
    this.w = v / RPM;
  }

  curve(rpm: number): number {
    const c = this.e.torque;
    if (rpm <= c[0][0]) return c[0][1];
    for (let i = 1; i < c.length; i++) if (rpm <= c[i][0]) return lerp(c[i - 1][1], c[i][1], (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]));
    return 0;
  }

  /** Binário na cambota: combustão menos atrito. Mantém o ralenti e corta acima do limite. */
  torque(throttle: number, power: number): number {
    const e = this.e, rpm = this.rpm;
    const idle = clamp01((e.idle * 1.08 - rpm) / (e.idle * 0.16)) * 0.5;
    const burn = rpm > e.redline * 1.02 ? 0 : Math.max(throttle, idle);
    return this.curve(rpm) * burn * power - (e.drag[0] + e.drag[1] * this.w) * (1 - burn);
  }
}
