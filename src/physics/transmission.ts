import { clamp, smoothstep } from '../core/math';
import type { Engine } from './engine';
import type { CarPhys } from './spec';

export interface Driven { omega: number; drive: number }

/** Binário de um autoblocante: trava a diferença de rotação até à pré-carga mais uma parte do binário. */
function lock(a: number, b: number, tin: number, [pre, frac]: [number, number], inertia: number, dt: number) {
  const most = pre + frac * Math.abs(tin);
  return clamp(((a - b) * inertia * 0.35) / dt, -most, most);
}

/** Embraiagem, caixa sequencial e três diferenciais autoblocantes. */
export class Transmission {
  /** -1 marcha-atrás, 0..n-1 velocidades. */
  gear = 0;
  /** Segundos até a mudança engrenar. */
  shift = 0;
  hold = 0;
  /** Binário que passa na embraiagem (Nm). */
  clutch = 0;
  constructor(private p: CarPhys) {}

  ratio(g = this.gear) {
    const b = this.p.gearbox;
    return (g < 0 ? -b.reverse : b.gears[g]) * b.final;
  }

  change(to: number) {
    const n = this.p.gearbox.gears.length;
    to = clamp(to, -1, n - 1);
    if (to === this.gear || this.shift > 0) return false;
    this.hold = to > this.gear ? 0.35 : 0.22;
    this.gear = to;
    this.shift = this.p.gearbox.shiftTime;
    return true;
  }

  /** Caixa automática: escolhe pela velocidade do carro, não pela roda a patinar. */
  auto(v: number, slip: number, throttle: number, r: number) {
    if (this.gear < 0 || this.shift > 0 || this.hold > 0) return;
    const red = this.p.engine.redline, base = Math.abs(v) + Math.max(0, slip) * 0.35;
    const rpm = (g: number) => (base / r) * this.ratio(g) * (60 / (2 * Math.PI));
    if (this.gear < this.p.gearbox.gears.length - 1 && rpm(this.gear) > red * (0.72 + 0.22 * throttle)) this.change(this.gear + 1);
    else if (this.gear > 0 && rpm(this.gear - 1) < red * (0.52 + 0.28 * throttle)) this.change(this.gear - 1);
  }

  tick(dt: number) {
    this.shift = Math.max(0, this.shift - dt);
    this.hold = Math.max(0, this.hold - dt);
  }

  /** Um subpasso: acopla motor e rodas (FE, FD, TE, TD) e escreve o binário de cada uma em `drive`. */
  solve(eng: Engine, wheels: Driven[], throttle: number, power: number, declutch: boolean, dt: number) {
    const p = this.p, b = p.gearbox, d = p.diff, G = this.ratio(), Iw = p.tyre.inertia, Ie = p.engine.inertia;
    const fMean = (wheels[0].omega + wheels[1].omega) / 2, rMean = (wheels[2].omega + wheels[3].omega) / 2;
    const gearW = (fMean * d.frontShare + rMean * (1 - d.frontShare)) * G;
    const tq = eng.torque(this.shift > 0 ? Math.min(throttle, 0.15) : throttle, power);
    // centrífuga: solta ao ralenti, agarra com rotação ou com o carro em andamento
    const rpm = Math.max(eng.rpm, (gearW * 60) / (2 * Math.PI));
    const grab = this.shift > 0 || declutch ? 0 : smoothstep(p.engine.idle * 1.02, p.engine.idle * 2.3, rpm);
    const K = 90, most = b.clutch * grab, diff = eng.w + (tq / Ie) * dt - gearW;
    // implícito: a embraiagem é muito mais rígida do que o passo permitiria
    const c = (this.clutch = clamp((K * diff) / (1 + K * dt * (1 / Ie + (G * G) / (4 * Iw))), -most, most));
    eng.w = Math.max(0, eng.w + ((tq - c) / Ie) * dt);
    const T = c * G * (c * G * gearW * Math.sign(G) >= 0 ? b.efficiency : 1 / b.efficiency);
    const lc = lock(fMean, rMean, T, d.centre, Iw * 2, dt), tf = T * d.frontShare - lc, tr = T * (1 - d.frontShare) + lc;
    const lf = lock(wheels[0].omega, wheels[1].omega, tf, d.front, Iw, dt), lr = lock(wheels[2].omega, wheels[3].omega, tr, d.rear, Iw, dt);
    wheels[0].drive = tf / 2 - lf;
    wheels[1].drive = tf / 2 + lf;
    wheels[2].drive = tr / 2 - lr;
    wheels[3].drive = tr / 2 + lr;
  }
}
