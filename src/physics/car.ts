import RAPIER from '@dimforge/rapier3d-compat';
import { clamp, clamp01, smoothstep } from '../core/math';
import { Noise2 } from '../core/noise';
import { N_SURF, PRESSURES, S, type Pressure } from '../data/surfaces';
import type { VehicleSpec } from '../data/vehicles';
import { Damage } from '../vehicle/damage';
import { FIXED_DT, type PhysicsWorld } from '../vehicle/physicsWorld';
import { Wheel, type DriveInput, type Pose } from '../vehicle/vehicleSim';
import { AidControl, ALL_AIDS, type Aids } from './aids';
import { Contact } from './contact';
import { Engine } from './engine';
import { blend, makePatch, rolling, sinkStep } from './ground';
import { Ruts } from './ruts';
import type { Sim } from './sim';
import type { CarPhys } from './spec';
import { Steering } from './steering';
import { Corner } from './suspension';
import { Transmission } from './transmission';
import { tyreStep } from './tyre';
import { cross, dot, mad, onPlane, rotate, v3, type V3 } from './vec';

/** Subpassos das peças rápidas (cubos, rodas, embraiagem) dentro de cada passo de 120 Hz. */
const SUB = 4;

/** Roda com inércia própria. */
export class CarWheel extends Wheel {
  omega = 0;
  drive = 0;
  /** Velocidade do cubo no curso (m/s, >0 a estender). */
  rate = 0;
  zx = 0;
  zy = 0;
  kappa = 0;
  sat = 0;
  fx = 0;
  fy = 0;
  kp = 0.15;
  /** Energia absorvida pelo batente na pancada em curso (J). */
  stopJ = 0;
  readonly patch = makePatch();
  readonly touch = new Contact();
}

/** Cópia do que se pode afinar ao vivo no painel de telemetria. */
const clone = (p: CarPhys): CarPhys => JSON.parse(JSON.stringify(p));

/** Carro de quatro rodas: junta pneus, suspensão, transmissão e areia sobre um corpo Rapier. */
export class CarSim implements Sim {
  readonly body: RAPIER.RigidBody;
  readonly wheels: CarWheel[];
  readonly prev: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
  readonly curr: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
  forwardSpeed = 0;
  speed = 0;
  throttle = 0;
  /** Pedal do travão depois do tempo de carregar. */
  pedal = 0;
  pressure: Pressure = 1;
  airTime = 0;
  stuck = false;
  platesLeft = 0;
  upsideDown = 0;
  /** Combustível a bordo (kg). */
  fuel: number;
  aids: Aids = { ...ALL_AIDS };
  readonly lean = 0;
  readonly damage = new Damage();
  readonly surface = new Float32Array(N_SURF);
  readonly p: CarPhys;
  readonly engine: Engine;
  readonly box: Transmission;
  readonly steering: Steering;
  readonly corner: Corner;
  readonly aid = new AidControl();
  readonly ruts: Ruts;
  private impact = 0;
  private stuckTime = 0;
  private lastLin: V3 | null = null;
  private reversing = false;
  private brakeUp = false;
  private massT = 0;
  private readonly hard: number;
  private readonly bumps = new Noise2(77);

  constructor(private readonly phys: PhysicsWorld, readonly spec: VehicleSpec) {
    const p = (this.p = clone(spec.phys!)), t = spec.halfTrack;
    this.damage.tough = spec.tough;
    this.fuel = p.mass.fuel;
    this.ruts = phys.ruts;
    this.engine = new Engine(p.engine);
    this.box = new Transmission(p);
    this.steering = new Steering(p.steer, spec.rearZ - spec.frontZ);
    this.corner = new Corner(p.suspension, this.sprung / 4);
    this.hard = this.corner.rest;
    this.body = phys.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true).setLinearDamping(0).setAngularDamping(0));
    const { front: f, rear: r, half: hw, floor, waist, top } = spec.body, L = r - f, pts: number[] = [];
    for (const sx of [-1, 1]) {
      pts.push(sx * hw * 0.8, floor, f + L * 0.19, sx * hw * 0.8, floor, r - L * 0.17);
      pts.push(sx * hw, floor + 0.35, f, sx * hw, floor + 0.35, r, sx * hw, waist, f + L * 0.05, sx * hw, waist, r);
      pts.push(sx * hw * 0.7, top, f + L * 0.46, sx * hw * 0.7, top, r - L * 0.25);
    }
    phys.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!.setDensity(0).setFriction(0.45).setRestitution(0.02), this.body);
    this.setMass();
    const wheel = (x: number, z: number, front: boolean) => new CarWheel(x, z, front, p.suspension.travel);
    this.wheels = [wheel(-t, spec.frontZ, true), wheel(t, spec.frontZ, true), wheel(-t, spec.rearZ, false), wheel(t, spec.rearZ, false)];
  }

  /** Massa total em ordem de marcha, com o combustível que resta. */
  get mass() {
    const m = this.p.mass;
    return m.dry + m.crew + m.spares + this.fuel;
  }
  private get sprung() {
    return this.mass - 4 * this.p.tyre.hubMass;
  }
  get rpm() {
    return this.engine.rpm;
  }
  get gear() {
    return this.box.gear;
  }
  get steerAngle() {
    return this.steering.angle;
  }
  get hardpointY() {
    return this.hard;
  }

  /** O depósito fica atrás e em baixo: ao esvaziar, o carro fica mais leve e o peso avança. */
  private setMass() {
    const p = this.p, m = this.mass, k = m / (m - this.fuel + p.mass.fuel / 2), half = this.fuel - p.mass.fuel / 2;
    const y = (p.com[0] * (m - half) + 0.05 * half) / m, z = (p.com[1] * (m - half) + 0.75 * half) / m;
    this.body.setAdditionalMassProperties(m, v3(0, y, z), v3(p.inertia[0] * k, p.inertia[1] * k, p.inertia[2] * k), { x: 0, y: 0, z: 0, w: 1 }, true);
  }

  /** Reaplica massas e molas depois de mexer em `p`. */
  retune() {
    this.setMass();
    this.corner.tune((this.p.mass.dry + this.p.mass.crew + this.p.mass.spares + this.p.mass.fuel) / 4 - this.p.tyre.hubMass);
  }

  place(x: number, z: number, dx: number, dz: number) {
    this.phys.update(x, z);
    this.phys.world.step(); // regista os novos colisores para os raios
    const t = this.phys.terrain, l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    const at = (a: number, b: number) => t.height(x + dx * a - dz * b, z + dz * a + dx * b);
    const front = at(1.5, 0), back = at(-1.5, 0), left = at(0, -1), right = at(0, 1);
    const pitch = Math.atan2(front - back, 3), roll = Math.atan2(right - left, 2), yaw = Math.atan2(-dx, -dz);
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
    const a = { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp };
    const b = this.body;
    b.setTranslation(v3(x, Math.max((front + back) / 2, t.height(x, z)) + this.spec.wheelRadius + 0.05, z), true);
    b.setRotation({ x: a.x * cr + a.y * sr, y: a.y * cr - a.x * sr, z: a.w * sr + a.z * cr, w: a.w * cr - a.z * sr }, true);
    b.setLinvel(v3(), true);
    b.setAngvel(v3(), true);
    for (const w of this.wheels) {
      w.slip = w.sink = w.steer = w.alpha = w.omega = w.rate = w.zx = w.zy = w.kappa = w.sat = w.stopJ = w.drive = 0;
      w.len = this.hard;
    }
    this.box.gear = 0;
    this.box.shift = this.box.hold = 0;
    this.engine.rpm = this.p.engine.idle;
    this.steering.angle = this.throttle = this.pedal = this.airTime = this.stuckTime = this.upsideDown = this.impact = 0;
    this.stuck = this.reversing = this.brakeUp = false;
    this.lastLin = null;
    this.readPose(this.curr);
    Object.assign(this.prev, this.curr);
  }

  private readPose(o: Pose) {
    const t = this.body.translation(), q = this.body.rotation();
    o.x = t.x; o.y = t.y; o.z = t.z;
    o.qx = q.x; o.qy = q.y; o.qz = q.z; o.qw = q.w;
  }

  get heading(): number {
    const f = rotate(this.body.rotation(), 0, 0, -1);
    return ((Math.atan2(f.x, -f.z) * 180) / Math.PI + 360) % 360;
  }

  takeImpact(): number {
    const v = this.impact;
    this.impact = 0;
    return v;
  }

  setPressure(p: Pressure): boolean {
    if (this.speed > 20 / 3.6) return false;
    this.pressure = p;
    return true;
  }

  dugOut() {
    for (const w of this.wheels) w.sink = 0;
    this.stuck = false;
    this.stuckTime = 0;
    this.platesLeft = 4;
  }

  /** Pedais e seletor: devolve gás e travão já com o sentido de marcha. */
  private pedals(input: DriveInput, dt: number): [number, number] {
    let gas = clamp01(input.throttle), brake = clamp01(input.brake);
    const box = this.box, still = Math.abs(this.forwardSpeed) < 0.6;
    if (this.aids.auto) {
      // a marcha-atrás pede novo toque no travão com o carro parado: travar numa rampa não a engata
      if (still && !this.reversing && brake > 0.1 && this.brakeUp && gas < 0.1) this.reversing = true;
      if (this.reversing && gas > 0.1 && this.forwardSpeed > -0.6) this.reversing = false;
      if (brake < 0.05) this.brakeUp = still;
      else if (!this.reversing) this.brakeUp = false;
      if (this.reversing) {
        if (box.gear >= 0) box.change(-1);
        [gas, brake] = [brake, gas];
      } else if (box.gear < 0) box.change(0);
    } else {
      this.reversing = false;
      if (input.shift && (box.gear + input.shift >= 0 || this.forwardSpeed < 1) && !(box.gear < 0 && this.forwardSpeed < -1)) box.change(box.gear + input.shift);
    }
    this.throttle += clamp(gas - this.throttle, -10 * dt, 7 * dt);
    this.pedal += clamp(brake - this.pedal, -12 * dt, 6 * dt);
    return [this.throttle, this.pedal];
  }

  step(input: DriveInput) {
    const dt = FIXED_DT, h = dt / SUB, { p, spec, body, wheels, damage: dmg, box } = this;
    Object.assign(this.prev, this.curr);
    const pos = body.translation(), q = body.rotation(), lin = body.linvel(), ang = body.angvel(), com = body.worldCom();
    const up = rotate(q, 0, 1, 0), fwd = rotate(q, 0, 0, -1), right = rotate(q, 1, 0, 0);
    const vf = (this.forwardSpeed = dot(lin, fwd));
    this.speed = Math.hypot(lin.x, lin.y, lin.z);
    if (this.lastLin) {
      // pancadas: variação horizontal que os pneus sozinhos não explicam
      const jx = lin.x - this.lastLin.x, jz = lin.z - this.lastLin.z, dv = Math.hypot(jx, jz);
      if (dv > 1.2) {
        dmg.crash(dv, -(jx * right.x + jz * right.z));
        this.impact = Math.max(this.impact, dv);
      }
    }
    this.lastLin = v3(lin.x, lin.y, lin.z);
    body.resetForces(true);
    body.resetTorques(true);
    if (this.platesLeft > 0 && Math.abs(vf) > 0.3) this.platesLeft -= dt;
    this.fuel = Math.max(6, this.fuel - p.fuelPerMetre * this.speed * (0.5 + this.throttle) * dt);
    if ((this.massT += dt) > 1) {
      this.massT = 0;
      this.setMass();
    }

    const [gas, brake] = this.pedals(input, dt), r = spec.wheelRadius;
    let slipAvg = 0, yawWant = 0;
    for (const w of wheels) slipAvg += w.slip / 4;
    box.tick(dt);
    if (this.aids.auto) box.auto(vf, slipAvg, gas, r);
    // direção do eixo da frente, para as rodas se alinharem com o movimento
    const yaw = dot(ang, up), base = spec.rearZ - spec.frontZ, side = dot(lin, right);
    const beta = vf > 4 ? Math.atan2(side - yaw * -spec.frontZ, vf) : 0;
    this.steering.step(clamp(input.steer, -1, 1), Math.abs(vf), beta, dmg.steerLimit, dmg.steerBias, dt);
    // guinada que o piloto pede, limitada ao que o chão aguenta (>0 = esquerda)
    yawWant = clamp(-(vf * Math.tan(this.steering.angle)) / (base * (1 + vf * vf * 0.004)), -6.5 / Math.max(vf, 4), 6.5 / Math.max(vf, 4));
    this.aid.step(this.aids, wheels, Math.abs(vf), brake > 0.05, yaw, yawWant, vf > 2 ? Math.atan2(side, vf) : 0, dt);
    const limit = dmg.topSpeed(spec.topSpeed), fuelCut = 1 - smoothstep(limit * 0.985, limit * 1.005, Math.abs(vf));
    const tq = gas * this.aid.cut * (box.gear < 0 ? 1 - smoothstep(7, 9, -vf) : fuelCut);

    // --- o que cada roda encontra no chão ---
    this.surface.fill(0);
    const M = this.mass, nominal = (M * 9.81) / 4, travel = p.suspension.travel, top = this.hard;
    const bar = PRESSURES[this.pressure].bar / 1.6, kt = p.tyre.stiffness * (0.35 + 0.65 * bar);
    const geo = wheels.map((w, i) => {
      w.steer = w.front ? this.steering.wheel(w.x, spec.halfTrack) : 0;
      const flat = dmg.isFlat(i), radius = r - (flat ? 0.1 : 0), c = w.touch;
      const rough = w.patch.rough;
      c.probe(this.phys.world, body, pos, q, up, w.x, top, w.z, w.steer, r, spec.wheelWidth, rough, this.bumps, this.ruts, w.patch.soft);
      if (c.hit) {
        this.phys.terrain.weights(c.point.x, c.point.z, w.w);
        blend(w.w, this.pressure, this.platesLeft > 0, w.patch);
        for (let k = 0; k < N_SURF; k++) this.surface[k] += w.w[k] / 4;
      }
      w.soft = w.patch.soft;
      w.dust = w.patch.dust;
      w.kp = w.patch.kp;
      const n = c.normal, cs = Math.cos(w.steer), sn = Math.sin(w.steer);
      const f = onPlane(v3(fwd.x * cs + right.x * sn, fwd.y * cs + right.y * sn, fwd.z * cs + right.z * sn), n), s = cross(f, n);
      const rel = v3(c.point.x - com.x, c.point.y - com.y, c.point.z - com.z), wv = cross(ang, rel);
      const v = v3(lin.x + wv.x, lin.y + wv.y, lin.z + wv.z);
      w.vLong = dot(v, f);
      w.vLat = dot(v, s);
      const nu = Math.max(0.3, dot(n, up));
      return { radius, flat, n, f, s, nu, rel, close: dot(v, n) / nu, sink0: w.sink, rut: c.hit ? this.ruts.depth(c.point.x, c.point.z) : 0, N: 0, Fs: 0, Fx: 0, Fy: 0, dw: 0, top: 0 };
    });

    // --- peças rápidas ---
    const arb = [p.suspension.antiRollF, p.suspension.antiRollR], spring = dmg.spring, damper = dmg.damper, mu = p.tyre.hubMass;
    const brakeT = brake * p.brakes.torque, grip0 = spec.gripMul;
    for (let k = 0; k < SUB; k++) {
      box.solve(this.engine, wheels, tq, dmg.power, input.handbrake && vf > 1, h);
      for (let i = 0; i < 4; i++) {
        const w = wheels[i], g = geo[i], c = w.touch, mate = wheels[i ^ 1];
        // cubo: entre a mola do pneu e a da suspensão
        const x = travel - w.len, roll = (mate.len - w.len) * arb[i >> 1];
        const stop = this.corner.stop(x, -w.rate), Fs = this.corner.force(x, -w.rate, spring, damper) + stop + (x > 0.005 ? roll : 0);
        let N = 0;
        if (c.hit) {
          for (const d of c.d) {
            if (d === Infinity) continue;
            const pen = w.len + g.radius - (d + g.close * (k * h) + w.sink);
            if (pen > 0) N += Math.max(0, (Math.min(pen, 0.16) * kt * (g.flat ? 0.5 : 1) + p.tyre.damping * (w.rate - g.close)) / 2);
          }
        }
        // o cubo só sente a mola e o pneu: o peso próprio já está na massa do corpo
        w.rate += ((Fs - N * g.nu) / mu) * h;
        w.len += w.rate * h;
        if (w.len > travel) {
          w.len = travel;
          w.rate = Math.min(0, w.rate);
        } else if (w.len < 0) {
          w.len = 0;
          w.rate = Math.max(0, w.rate);
        }
        if (stop > 0 && w.rate < 0) w.stopJ += stop * -w.rate * h;
        g.top = Math.max(g.top, stop);
        // pneu no plano do chão
        const vsx = w.omega * g.radius - w.vLong;
        tyreStep(w, p.tyre, w.patch, N, nominal, w.vLong, vsx, w.vLat, grip0 * (g.flat ? 0.6 : 1), h);
        // rotação: motor, chão e travão (o travão nunca inverte o sentido)
        const I = p.tyre.inertia, was = w.omega, share = (w.front ? p.brakes.frontShare : 1 - p.brakes.frontShare) / 2;
        let om = was + ((w.drive - w.fx * g.radius) / I) * h;
        const held = brakeT * share * this.aid.release[i] + this.aid.extra[i] * p.brakes.torque * 0.3 + (input.handbrake && !w.front ? p.brakes.hand : 0) + 6;
        const db = (held / I) * h;
        om = Math.abs(om) <= db ? 0 : om - Math.sign(om) * db;
        w.omega = om;
        w.spin += om * h;
        g.dw += om - was;
        g.N += N / SUB;
        g.Fs += Fs / SUB;
        g.Fx += w.fx / SUB;
        g.Fy += w.fy / SUB;
      }
    }

    // --- forças no chassis ---
    const lift = M / this.sprung;
    let grounded = 0;
    for (let i = 0; i < 4; i++) {
      const w = wheels[i], g = geo[i], c = w.touch;
      w.load = g.N;
      w.fx = g.Fx;
      w.fy = g.Fy;
      w.grounded = g.N > 30;
      w.slip = w.omega * g.radius - w.vLong;
      w.contact.x = c.point.x; w.contact.y = c.point.y; w.contact.z = c.point.z;
      w.normal.x = g.n.x; w.normal.y = g.n.y; w.normal.z = g.n.z;
      // reação à aceleração da roda: no ar, acelerar levanta o nariz e travar baixa-o
      const T = (p.tyre.inertia * g.dw) / dt;
      body.addTorque(v3(right.x * T, right.y * T, right.z * T), true);
      const along = mad(g.n, up, -g.nu);
      const F = mad(v3(up.x * g.Fs * lift, up.y * g.Fs * lift, up.z * g.Fs * lift), along, g.N);
      if (!w.grounded) {
        body.addForceAtPoint(F, mad(com, g.rel, 1), true);
        continue;
      }
      grounded++;
      const soft = w.soft, res = rolling(w.patch, w.sink, w.vLong) * g.N * Math.tanh(w.vLong / 0.3) + (g.flat ? 0.07 * g.N * Math.tanh(w.vLong) : 0);
      // de lado, o pneu empurra um monte de areia à frente
      const plough = soft * (0.1 + 1.2 * w.sink) * g.N * Math.tanh(w.vLat / 1.5);
      body.addForceAtPoint(mad(mad(F, g.f, g.Fx - res), g.s, g.Fy - plough), v3(c.point.x, c.point.y, c.point.z), true);
      w.sink = sinkStep(w.sink, w.patch, this.pressure, spec.sandSink, g.N / nominal, w.vLong, w.slip, g.rut, dt);
      if (soft > 0.25) {
        const d = Math.max(g.rut, w.sink * 0.75 + g.rut * 0.5), half = spec.wheelWidth * 0.36;
        for (const e of [-half, half]) this.ruts.press(c.point.x + g.s.x * e, c.point.z + g.s.z * e, d);
      }
      if (w.stopJ > 0 && g.top === 0) {
        dmg.bump(i, w.stopJ);
        if (w.stopJ > 900) this.impact = Math.max(this.impact, Math.sqrt(w.stopJ / 110));
        w.stopJ = 0;
      }
    }
    const air = 0.5 * 1.12 * p.dragArea * this.speed;
    body.addForce(v3(-lin.x * air, -lin.y * air, -lin.z * air), true);
    this.airTime = grounded ? 0 : this.airTime + dt;

    dmg.step(dt, wheels, nominal, this.pressure, this.rpm / p.engine.redline, this.throttle, this.speed);
    let sink = 0;
    for (const w of wheels) sink += w.sink / 4;
    const trying = this.throttle > 0.3 && this.speed < 0.8 && sink > 0.13;
    this.stuckTime = trying ? this.stuckTime + dt : Math.max(0, this.stuckTime - dt * 2);
    if (this.stuckTime > 1.2) this.stuck = true;
    if (this.stuck && this.speed > 2) this.stuck = false;
    this.upsideDown = up.y < 0.35 && this.speed < 2 ? this.upsideDown + dt : 0;
  }

  afterStep() {
    this.readPose(this.curr);
  }

  get mainSurface(): number {
    let b: number = S.gravilha;
    for (let i = 0; i < N_SURF; i++) if (this.surface[i] > this.surface[b]) b = i;
    return b;
  }
}
