import { clamp, smoothstep } from '../core/math';
import { CarSim, type CarWheel, type Motion } from './car';
import type { DriveInput } from './types';
import { cross, dot, onPlane, v3 } from './vec';

const G = 9.81;
/** Parte da deriva do pico que um pneu inclinado dá por radiano: a tração de inclinação. */
const CAMBER = 0.6;

/**
 * Mota: duas rodas em linha que caem se ninguém as equilibrar.
 * O piloto só tem o que um piloto a sério tem: o guiador, o corpo (uma massa que se desloca), os pedais e os pés no chão quando vai devagar.
 */
export class BikeSim extends CarSim {
  /** Inclinação face à gravidade (rad, >0 para a direita). */
  private phi = 0;
  /** Inclinação que o piloto procura. */
  private aim = 0;
  /** Deslocamento do corpo do piloto: lado e comprido (m). */
  readonly body2 = { x: 0, z: 0 };
  /** No ar, o piloto roda a mota contra o próprio corpo: ângulo já gasto em cada eixo. */
  readonly swing = { pitch: 0, roll: 0, yaw: 0, wp: 0, wr: 0, wy: 0 };
  /** Pés no chão, 0 a 1. */
  feet = 1;
  /** A mota está no chão: só volta a andar depois de a levantarem. */
  fallen = false;
  private cutGas = 1;
  private steerRate = 0;

  get lean() {
    return this.phi;
  }
  protected get care() {
    return this.cutGas;
  }
  protected crown(w: CarWheel) {
    const rho = this.spec.wheelWidth / 2;
    return rho * (1 / Math.max(0.35, Math.cos(w.camber ? this.phi : 0)) - 1);
  }
  protected turn(tq: number, declutch: boolean, h: number) {
    const w = this.wheels[2];
    w.drive = this.box.couple(this.engine, w.omega, this.p.tyre.inertia, tq, this.damage.power, declutch || this.fallen, h);
  }

  place(x: number, z: number, dx: number, dz: number) {
    super.place(x, z, dx, dz);
    this.phi = this.aim = this.steerRate = this.body2.x = this.body2.z = 0;
    Object.assign(this.swing, { pitch: 0, roll: 0, yaw: 0, wp: 0, wr: 0, wy: 0 });
    this.feet = this.cutGas = 1;
    this.fallen = false;
  }

  step(input: DriveInput) {
    super.step(this.fallen ? { throttle: 0, brake: 0, steer: 0, handbrake: false } : input);
    // uma pancada destas atira o piloto
    if (this.impact > 9) this.fallen = true;
  }

  /** O guiador: o piloto aponta a roda da frente para criar a força lateral que segura a mota na inclinação que quer. */
  protected helm(input: DriveInput, m: Motion, gas: number, brake: number, dt: number) {
    const rider = this.p.rider!, { vf, up, right, fwd, ang } = m, [front, back] = this.real, v = Math.abs(vf), base = this.spec.rearZ - this.spec.frontZ;
    this.phi = Math.atan2(-right.y, up.y);
    const rate = dot(ang, fwd), air = !front.grounded && !back.grounded;
    for (const w of this.real) w.camber = Math.tan(w.patch.ap) * CAMBER * clamp(this.phi, -0.9, 0.9);
    const ground = front.grounded ? dot(right, front.normal) : 0;
    const steep = Math.abs(front.grounded ? Math.asin(clamp(ground, -1, 1)) : this.phi);
    if (!this.fallen && (steep > rider.lost || up.y < 0.3)) {
      this.fallen = true;
      this.impact = Math.max(this.impact, 3);
    }
    // --- o que o piloto pede: uma aceleração lateral que o chão aguente ---
    const mu = Math.min(front.patch.mu, back.patch.mu) * this.spec.gripMul, loose = clamp(front.patch.rough / 0.05, 0, 1), most = G * mu * (this.aids.esc ? 0.62 - 0.17 * loose : 0.95);
    const turn = (v * v * Math.tan(this.p.steer.lock * 0.75)) / base;
    const want = Math.atan((clamp(input.steer, -1, 1) * Math.min(turn, most) * this.damage.steerLimit + this.damage.steerBias * 6) / G);
    // no ar não há curva: aterra-se direito e só depois se volta a pedir inclinação
    this.aim = this.airTime > 0.2 ? this.phi * 0.5 : this.aim + clamp(want - this.aim, -2 * dt, 2 * dt);
    // pêndulo invertido: a força lateral tem de segurar o peso e ainda corrigir o erro
    const h = this.p.com[0] + this.spec.wheelRadius, M = this.mass, arm = h + this.p.inertia[2] / (M * h), err = this.phi - this.aim;
    const a = clamp(G * Math.tan(clamp(this.phi, -1.1, 1.1)) + arm * (34 * err + 12 * rate), -0.95 * G * mu, 0.95 * G * mu);
    // deriva que dá essa força, pela curva do pneu ao contrário
    const p = front.patch, C = 2 - (2 / Math.PI) * Math.asin(p.slide), B = Math.tan(Math.PI / (2 * C));
    // a frente dá a parte dela e compensa metade do que a traseira, a escorregar, não está a dar
    const even = a / (G * mu), share = clamp(0.5 * even + 0.5 * ((M * a - back.fy) / (M * G * 0.5 * mu)), -0.97, 0.97);
    const s = Math.sign(share) * (Math.tan(Math.asin(Math.abs(share)) / C) / B);
    const slipAng = Math.atan(Math.tan(p.ap) * (s - CAMBER * clamp(this.phi, -0.9, 0.9)));
    const beta = Math.atan2(m.side + m.yaw * this.spec.frontZ, Math.max(vf, 1.5));
    const fast = smoothstep(2, 4.5, v), slow = Math.atan((base * a) / Math.max(v * v, 1.3)) * Math.sign(vf || 1);
    let goal = clamp(slow, -this.p.steer.lock, this.p.steer.lock) * (1 - fast) + (beta + slipAng + clamp(0.5 * (m.yaw + a / Math.max(v, 4)), -0.5, 0.5) * (base / Math.max(v, 6))) * fast;
    if (air || this.fallen) goal = 0;
    else if (v < 0.6) goal = input.steer * this.p.steer.lock * 0.5;
    const top = this.p.steer.rate * dt, was = this.steering.angle;
    this.steering.angle = clamp(was + clamp(goal - was, -top, top), -this.p.steer.lock, this.p.steer.lock);
    this.steerRate = (this.steering.angle - was) / dt;

    // --- o corpo: contra o erro de lado; à frente a acelerar, atrás a travar e na areia ---
    const r2 = this.body2, tx = clamp(-err * 2.2 - rate * 0.3, -1, 1) * rider.side, tz = clamp(brake * 1.1 - gas * 0.7 + back.soft * 0.5, -1, 1) * rider.along;
    r2.x += clamp(tx - r2.x, -1.4 * dt, 1.4 * dt);
    r2.z += clamp(tz - r2.z, -0.9 * dt, 0.9 * dt);
    const k = this.fallen ? 0 : rider.mass / M;
    this.setMass(r2.x * k, r2.z * k);

    // --- gás: o piloto alivia antes de empinar, de voar com a roda a fundo ou de perder a traseira ---
    let cut = 1;
    const pitch = Math.asin(clamp(fwd.y, -1, 1)), slide = vf > 5 ? Math.abs(Math.atan2(m.side, vf)) : 0;
    if (this.aids.tc && !front.grounded && !air) cut = Math.min(cut, clamp(1 - (pitch - this.slope(m)) * 4, 0.1, 1));
    if (this.aids.tc && air) cut = Math.min(cut, clamp(0.35 - pitch, 0, 1));
    // em curva, a traseira só tem para a tração o que a força lateral deixar
    if (this.aids.tc && back.grounded && v > 1.5) cut = Math.min(cut, clamp(1 - (back.kappa / back.kp - (1.25 - 0.9 * Math.min(1, Math.abs(even)))) * 1.3, 0.05, 1));
    else if (this.aids.tc && back.grounded) cut = Math.min(cut, clamp(1 - (back.slip - 3) * 0.3, 0.12, 1));
    if (this.aids.esc) cut = Math.min(cut, clamp(1 - (slide - 0.22) * 3.5, 0.1, 1), clamp(1 - (Math.abs(err) - 0.25) * 3, 0.1, 1));
    this.cutGas += clamp(cut - this.cutGas, -12 * dt, 4 * dt);
  }

  /** Inclinação do chão ao comprido (rad). */
  private slope(m: Motion) {
    const n = this.wheels[2].normal;
    return Math.asin(clamp(onPlane(m.fwd, n).y, -1, 1));
  }

  protected more(m: Motion, input: DriveInput, dt: number) {
    const { body, p } = this, { up, fwd, right, ang } = m, [front, back] = this.real, rider = p.rider!, sw = this.swing;
    // efeito giroscópico das rodas; a da frente também roda com o guiador
    for (const w of this.real) {
      const k = w.front ? this.steerRate : 0, O = v3(ang.x - up.x * k, ang.y - up.y * k, ang.z - up.z * k), t = cross(O, right), H = p.tyre.inertia * w.omega;
      body.addTorque(v3(t.x * H, t.y * H, t.z * H), true);
    }
    const air = !front.grounded && !back.grounded, wp = dot(ang, right), wr = dot(ang, fwd);
    if (air && !this.fallen) {
      // no ar só há troca de rotação com o próprio corpo, até onde ele dobra
      const lin = m.lin, climb = Math.atan2(lin.y, Math.hypot(lin.x, lin.z) + 3) * 0.6, pitch = Math.asin(clamp(fwd.y, -1, 1));
      const push = (ang0: number, w0: number, want: number, rateNow: number, I: number) => {
        let T = clamp(want * 90 - rateNow * 40, -110, 110);
        if (Math.abs(ang0) > 0.7 && Math.sign(T) === -Math.sign(ang0)) T = 0;
        return [T, w0 - (T / I) * dt] as const;
      };
      const [tp, a] = push(sw.pitch, sw.wp, climb - pitch + (input.throttle - input.brake) * 0.12, wp, 11), [tr, b] = push(sw.roll, sw.wr, -this.phi, wr, 8), [ty, c] = push(sw.yaw, sw.wy, m.vf > 3 ? -Math.atan2(m.side, m.vf) : 0, m.yaw, 5);
      sw.wp = a;
      sw.wr = b;
      sw.wy = c;
      sw.yaw += c * dt;
      sw.pitch += a * dt;
      sw.roll += b * dt;
      body.addTorque(v3(right.x * tp + fwd.x * tr + up.x * ty, right.y * tp + fwd.y * tr + up.y * ty, right.z * tp + fwd.z * tr + up.z * ty), true);
    } else {
      sw.wp = sw.wr = sw.wy = 0;
      sw.yaw -= sw.yaw * Math.min(1, dt * 5);
      sw.pitch -= sw.pitch * Math.min(1, dt * 5);
      sw.roll -= sw.roll * Math.min(1, dt * 5);
    }
    // --- pés no chão: empurram para cima do lado para onde a mota cai ---
    this.feet = this.fallen || air ? 0 : 1 - smoothstep(1.5, 2.6, Math.abs(m.vf));
    if (this.feet > 0) {
      const q = Math.sign(this.phi) || 1, F = this.feet * clamp(Math.abs(this.phi * 4800 + wr * 520) * (Math.sign(this.phi * 4800 + wr * 520) === q ? 1 : 0) / rider.stance, 0, rider.leg);
      const flat = onPlane(right, v3(0, 1, 0)), x = m.pos.x + flat.x * q * rider.stance, z = m.pos.z + flat.z * q * rider.stance, y = this.phys.terrain.height(x, z);
      if (m.pos.y - this.spec.wheelRadius - y < 0.22) {
        const slip = dot(m.lin, flat), hold = clamp(-slip * 900, -0.6 * F, 0.6 * F);
        // e ajudam a empurrar na areia
        const row = this.box.gear >= 0 ? 260 * this.throttle * this.feet * clamp(back.soft, 0, 1) : 0, go = onPlane(fwd, v3(0, 1, 0));
        body.addForceAtPoint(v3(flat.x * hold + go.x * row, F, flat.z * hold + go.z * row), v3(x, y, z), true);
      }
    }
  }
}
