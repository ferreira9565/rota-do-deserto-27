import RAPIER from '@dimforge/rapier3d-compat';
import { clamp, clamp01, lerp, smoothstep } from '../core/math';
import { Noise2 } from '../core/noise';
import { N_SURF, PRESSURES, S, SURFACES, type Pressure } from '../data/surfaces';
import type { VehicleSpec } from '../data/vehicles';
import type { Sim } from '../physics/sim';
import { Damage } from './damage';
import { FIXED_DT, type PhysicsWorld } from './physicsWorld';

export interface DriveInput {
  throttle: number;
  brake: number;
  /** -1 esquerda, +1 direita. */
  steer: number;
  handbrake: boolean;
  /** Pedido de mudança na caixa manual. */
  shift?: -1 | 0 | 1;
}

/** Perda de aderência com a carga, comprimento de relaxação do pneu (m) e vantagem do eixo traseiro. */
const LOAD_SENS = 0.2, RELAX = 0.75, REAR = 1.075;

export const NO_INPUT: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

type V3 = { x: number; y: number; z: number };
const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3): V3 => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
function rotate(q: { x: number; y: number; z: number; w: number }, x: number, y: number, z: number): V3 {
  const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z;
  const iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
  return v3(
    ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  );
}

export class Wheel {
  /** Distância do topo do curso ao cubo: 0 = toda comprimida. */
  len: number;
  grounded = false;
  load = 0;
  /** Velocidade da superfície do pneu face ao chão (m/s): >0 patina, <0 bloqueia. */
  slip = 0;
  vLong = 0;
  vLat = 0;
  /** Afundamento na areia (m). */
  sink = 0;
  /** Ângulo de deriva já instalado no pneu: a carcaça leva uns decímetros a torcer. */
  alpha = 0;
  steer = 0;
  spin = 0;
  readonly contact = v3();
  readonly normal = v3(0, 1, 0);
  readonly w = new Float32Array(N_SURF);
  soft = 0;
  dust = 0;
  constructor(readonly x: number, readonly z: number, readonly front: boolean, travel: number) {
    this.len = travel;
  }
}

export interface Pose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number }

/** Simulação de um veículo de quatro rodas. Sem dependências de desenho: corre em Node. */
export class VehicleSim implements Sim {
  readonly body: RAPIER.RigidBody;
  readonly wheels: Wheel[];
  readonly prev: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
  readonly curr: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };

  /** Velocidade para a frente (m/s, com sinal) e escalar. */
  forwardSpeed = 0;
  speed = 0;
  rpm = 900;
  /** -1 marcha-atrás, 0..n-1 velocidades. */
  gear = 0;
  steerAngle = 0;
  throttle = 0;
  pressure: Pressure = 1;
  airTime = 0;
  stuck = false;
  /** Segundos restantes de apoio das placas de areia. */
  platesLeft = 0;
  /** Pior impacto desde a última leitura (m/s contra o solo). */
  private impact = 0;
  upsideDown = 0;
  readonly damage = new Damage();
  readonly surface = new Float32Array(N_SURF);

  private lastLin: V3 | null = null;
  private shift = 0;
  private shiftHold = 0;
  private stuckTime = 0;
  private reversing = false;
  /** Pedal do travão, com o tempo de carregar. */
  private pedal = 0;
  private readonly hard: number;
  private readonly k: number;
  private readonly cBump: number;
  private readonly cReb: number;
  private readonly ray = new RAPIER.Ray(v3(), v3());
  private readonly bumps = new Noise2(77);

  /** Inclinação visual da mota (rad). */
  get lean(): number {
    return clamp((this.body.angvel().y * this.forwardSpeed) / 9.81, -0.95, 0.95);
  }

  constructor(private readonly phys: PhysicsWorld, readonly spec: VehicleSpec) {
    const s = spec, su = s.suspension;
    this.damage.tough = s.tough;
    const corner = s.mass / 4, w0 = 2 * Math.PI * su.hz;
    this.k = corner * w0 * w0;
    const crit = 2 * Math.sqrt(this.k * corner);
    this.cBump = crit * su.bump;
    this.cReb = crit * su.rebound;
    this.hard = su.travel - 9.81 / (w0 * w0);

    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setAdditionalMassProperties(s.mass, v3(0, s.comY, s.comZ), v3(...s.inertia), { x: 0, y: 0, z: 0, w: 1 })
      .setCanSleep(false)
      .setCcdEnabled(true)
      .setLinearDamping(0)
      .setAngularDamping(0.12);
    this.body = phys.world.createRigidBody(desc);
    // casco: fundo recuado nas pontas para dar ângulo de ataque
    const { front: f, rear: r, half: hw, floor, waist, top } = s.body, L = r - f;
    const pts: number[] = [];
    for (const sx of [-1, 1]) {
      pts.push(sx * hw * 0.8, floor, f + L * 0.19, sx * hw * 0.8, floor, r - L * 0.17);
      pts.push(sx * hw, floor + 0.35, f, sx * hw, floor + 0.35, r, sx * hw, waist, f + L * 0.05, sx * hw, waist, r);
      pts.push(sx * hw * 0.7, top, f + L * 0.46, sx * hw * 0.7, top, r - L * 0.25);
    }
    const hull = RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!;
    phys.world.createCollider(hull.setDensity(0).setFriction(0.35).setRestitution(0.05), this.body);

    this.wheels = [
      new Wheel(-s.halfTrack, s.frontZ, true, su.travel),
      new Wheel(s.halfTrack, s.frontZ, true, su.travel),
      new Wheel(-s.halfTrack, s.rearZ, false, su.travel),
      new Wheel(s.halfTrack, s.rearZ, false, su.travel),
    ];
  }

  /** Altura do topo do curso no referencial do chassis. */
  get hardpointY() {
    return this.hard;
  }

  /** Coloca o veículo parado no chão, virado para (dx, dz). */
  place(x: number, z: number, dx: number, dz: number) {
    this.phys.update(x, z);
    this.phys.world.step(); // regista os novos colisores para os raios
    const t = this.phys.terrain, s = this.spec, l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    const at = (a: number, b: number) => t.height(x + dx * a - dz * b, z + dz * a + dx * b);
    const front = at(1.5, 0), back = at(-1.5, 0), left = at(0, -1), right = at(0, 1);
    const pitch = Math.atan2(front - back, 3), roll = Math.atan2(left - right, 2);
    const yaw = Math.atan2(-dx, -dz);
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
    const cr = Math.cos(-roll / 2), sr = Math.sin(-roll / 2);
    // q = yaw * pitch * roll
    const a = { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp };
    const q = { x: a.x * cr + a.y * sr, y: a.y * cr - a.x * sr, z: a.w * sr + a.z * cr, w: a.w * cr - a.z * sr };
    const y = Math.max((front + back) / 2, t.height(x, z)) + s.wheelRadius + 0.12;
    this.body.setTranslation(v3(x, y, z), true);
    this.body.setRotation(q, true);
    this.body.setLinvel(v3(), true);
    this.body.setAngvel(v3(), true);
    for (const w of this.wheels) {
      w.slip = w.sink = w.steer = w.alpha = 0;
      w.normal.x = w.normal.z = 0;
      w.normal.y = 1;
      w.len = this.hard;
    }
    this.gear = 0;
    this.steerAngle = this.throttle = this.pedal = this.airTime = this.stuckTime = this.upsideDown = this.impact = 0;
    this.stuck = this.reversing = false;
    this.lastLin = null;
    this.readPose(this.curr);
    Object.assign(this.prev, this.curr);
  }

  private readPose(p: Pose) {
    const t = this.body.translation(), q = this.body.rotation();
    p.x = t.x; p.y = t.y; p.z = t.z;
    p.qx = q.x; p.qy = q.y; p.qz = q.z; p.qw = q.w;
  }

  /** Rumo em graus: 0 = norte, 90 = leste. */
  get heading(): number {
    const f = rotate(this.body.rotation(), 0, 0, -1);
    return ((Math.atan2(f.x, -f.z) * 180) / Math.PI + 360) % 360;
  }

  takeImpact(): number {
    const i = this.impact;
    this.impact = 0;
    return i;
  }

  /** A pressão só se altera devagar. */
  setPressure(p: Pressure): boolean {
    if (this.speed > 20 / 3.6) return false;
    this.pressure = p;
    return true;
  }

  /** Conclui a escavação: rodas livres e placas debaixo dos pneus. */
  dugOut() {
    for (const w of this.wheels) w.sink = 0;
    this.stuck = false;
    this.stuckTime = 0;
    this.platesLeft = 4;
  }

  private engineTorque(rpm: number): number {
    const c = this.spec.engine.torque;
    if (rpm <= c[0][0]) return c[0][1];
    for (let i = 1; i < c.length; i++)
      if (rpm <= c[i][0]) return lerp(c[i - 1][1], c[i][1], (rpm - c[i - 1][0]) / (c[i][0] - c[i - 1][0]));
    return 0;
  }

  private ratio(g: number) {
    const e = this.spec.engine;
    return (g < 0 ? e.reverse : e.gears[g]) * e.final;
  }

  /** Avança um passo fixo; chamar antes de PhysicsWorld.step(). */
  step(input: DriveInput) {
    const dt = FIXED_DT, { spec: s, body, wheels } = this, su = s.suspension;
    Object.assign(this.prev, this.curr);
    const pos = body.translation(), q = body.rotation();
    const lin = body.linvel(), ang = body.angvel(), com = body.worldCom();
    const up = rotate(q, 0, 1, 0), fwd = rotate(q, 0, 0, -1), right = rotate(q, 1, 0, 0);
    this.forwardSpeed = dot(lin, fwd);
    this.speed = Math.hypot(lin.x, lin.y, lin.z);
    const dmg = this.damage;
    if (this.lastLin) {
      // pancadas: variação horizontal que os pneus sozinhos não explicam
      const jx = lin.x - this.lastLin.x, jz = lin.z - this.lastLin.z, dv = Math.hypot(jx, jz);
      if (dv > 1.2) {
        dmg.crash(dv, -(jx * right.x + jz * right.z));
        this.impact = Math.max(this.impact, dv);
      }
    }
    this.lastLin = v3(lin.x, lin.y, lin.z);
    const vf = this.forwardSpeed, absV = Math.abs(vf);
    const pr = PRESSURES[this.pressure];
    body.resetForces(true);
    body.resetTorques(true);
    if (this.platesLeft > 0 && absV > 0.3) this.platesLeft -= dt;

    // --- pedais: travão a fundo parado engata a marcha-atrás ---
    let gas = clamp01(input.throttle), brake = clamp01(input.brake);
    if (vf < 0.6 && brake > 0.1 && gas < 0.1) this.reversing = true;
    if (gas > 0.1 && (vf > -0.6 || this.reversing === false)) this.reversing = false;
    if (this.reversing) [gas, brake] = [brake, gas];
    this.throttle += clamp(gas - this.throttle, -8 * dt, 5 * dt);
    this.pedal += clamp(brake - this.pedal, -12 * dt, 4.5 * dt);
    brake = this.pedal;

    // --- caixa ---
    let slipAvg = 0, groundedN = 0;
    for (const w of wheels) {
      slipAvg += w.slip / 4;
      if (w.grounded) groundedN++;
    }
    const wheelV = Math.abs(vf + slipAvg);
    const eng = s.engine, r = s.wheelRadius;
    if (this.reversing) this.gear = -1;
    else if (this.gear < 0) this.gear = 0;
    this.shift = Math.max(0, this.shift - dt);
    this.shiftHold = Math.max(0, this.shiftHold - dt);
    const rpmOf = (g: number, v: number) => ((v / r) * this.ratio(g) * 60) / (2 * Math.PI);
    if (this.gear >= 0 && this.shift === 0 && this.shiftHold === 0) {
      const n = eng.gears.length, base = absV + Math.max(0, slipAvg) * 0.35;
      if (this.gear < n - 1 && rpmOf(this.gear, base) > eng.redline * 0.93) {
        this.gear++;
        this.shift = eng.shiftTime;
        this.shiftHold = 0.35;
      } else if (this.gear > 0 && rpmOf(this.gear - 1, base) < eng.redline * (0.62 + 0.14 * this.throttle)) {
        this.gear--;
        this.shift = eng.shiftTime * 0.6;
        this.shiftHold = 0.22;
      }
    }
    const rawRpm = rpmOf(this.gear, wheelV);
    // embraiagem desliza no arranque
    const target = Math.max(rawRpm, eng.idle + this.throttle * eng.redline * 0.26 * (1 - smoothstep(0, 5, wheelV)));
    this.rpm += (Math.min(target, eng.redline * 1.03) - this.rpm) * Math.min(1, dt * 22);
    let drive = 0;
    if (this.shift === 0) {
      const limit = this.gear < 0 ? 9 : dmg.topSpeed(s.topSpeed);
      const cut = (1 - smoothstep(limit * 0.97, limit * 1.01, absV)) * (rawRpm > eng.redline * 1.05 ? 0 : 1);
      drive = (this.engineTorque(this.rpm) * this.throttle * cut * eng.efficiency * dmg.power * this.ratio(this.gear)) / r;
      if (this.throttle < 0.05) drive -= s.mass * (s.bike ? 0.7 : 1.7) * clamp01((absV - 1) / 5) * (this.rpm / eng.redline);
    }
    if (this.reversing) drive = -drive;

    // --- direção: menos ângulo a alta velocidade, com ajuda em contrabrecagem ---
    const vr = dot(lin, right);
    const beta = absV > 4 && vf > 0 ? clamp(Math.atan2(vr, absV), -0.6, 0.6) : 0;
    const maxSteer = s.steer.high + (s.steer.low - s.steer.high) * Math.exp(-absV / 11);
    const wantSteer = clamp(input.steer * maxSteer + beta * s.steer.assist, -s.steer.low, s.steer.low) * dmg.steerLimit + dmg.steerBias;
    const rate = s.steer.rate * dt * (0.45 + 0.55 * Math.exp(-absV / 18));
    this.steerAngle += clamp(wantSteer - this.steerAngle, -rate, rate);

    // --- suspensão ---
    const ray = this.ray, lift = 0.5;
    ray.dir = v3(-up.x, -up.y, -up.z);
    let loadSum = 0, nominal = 0;
    const k = this.k * dmg.spring, cBump = this.cBump * dmg.damper, cReb = this.cReb * dmg.damper;
    this.surface.fill(0);
    for (let wi = 0; wi < 4; wi++) {
      const w = wheels[wi];
      const o = rotate(q, w.x, this.hard + lift, w.z);
      ray.origin = v3(pos.x + o.x, pos.y + o.y, pos.z + o.z);
      const hit = this.phys.world.castRayAndGetNormal(ray, lift + su.travel + r + 0.45, true, undefined, undefined, undefined, body);
      const was = w.len;
      w.grounded = false;
      w.load = 0;
      if (hit) {
        const d = hit.timeOfImpact;
        const cx = ray.origin.x - up.x * d, cy = ray.origin.y - up.y * d, cz = ray.origin.z - up.z * d;
        w.contact.x = cx; w.contact.y = cy; w.contact.z = cz;
        // o pneu arredonda as arestas do terreno
        const nk = Math.min(1, dt * (12 + absV * 1.6)), wn = w.normal;
        wn.x += (hit.normal.x - wn.x) * nk; wn.y += (hit.normal.y - wn.y) * nk; wn.z += (hit.normal.z - wn.z) * nk;
        const nl = Math.hypot(wn.x, wn.y, wn.z) || 1;
        wn.x /= nl; wn.y /= nl; wn.z /= nl;
        this.phys.terrain.weights(cx, cz, w.w);
        let rough = 0, soft = 0, dust = 0;
        for (let i = 0; i < N_SURF; i++) {
          rough += w.w[i] * SURFACES[i].rough;
          soft += w.w[i] * SURFACES[i].soft;
          dust += w.w[i] * SURFACES[i].dust;
          this.surface[i] += w.w[i] / 4;
        }
        w.soft = this.platesLeft > 0 ? 0 : soft;
        w.dust = dust;
        const bump = rough * (this.bumps.get(cx / 1.7, cz / 1.7) + 0.6 * this.bumps.get(cx / 0.75, cz / 0.75));
        const len = d - lift - r + w.sink - bump + (dmg.isFlat(wi) ? 0.1 : 0);
        w.grounded = len < su.travel;
        w.len = clamp(len, -0.06, su.travel);
        if (w.grounded) {
          const comp = su.travel - w.len;
          const vel = clamp((was - w.len) / dt, -5, 7);
          let n = k * comp + (vel > 0 ? cBump : cReb) * vel;
          const stop = comp - su.travel * 0.8;
          if (comp > su.travel * 0.97 && vel > 0) dmg.bottomOut(wi, vel, dt);
          if (stop > 0) n += this.k * 9 * stop * (vel > 0 ? 1 : 0.2) + (vel > 0 ? this.cBump * 2 * vel : 0); // o batente absorve, não devolve
          w.load = clamp(n, 0, s.mass * 9.81 * 3.2);
        }
      } else w.len = su.travel;
    }
    // barra estabilizadora
    for (const [a, b] of [[wheels[0], wheels[1]], [wheels[2], wheels[3]]]) {
      if (!a.grounded || !b.grounded) continue;
      const f = (b.len - a.len) * su.antiRoll;
      a.load = Math.max(0, a.load + f);
      b.load = Math.max(0, b.load - f);
    }
    for (const w of wheels) {
      loadSum += w.load;
      nominal += w.load * (w.front ? 1 - s.rearBias : s.rearBias);
    }
    const weight = s.mass * 9.81;

    // --- pneus ---
    const corner = s.mass / 4;
    for (let wi = 0; wi < 4; wi++) {
      const w = wheels[wi], flat = dmg.isFlat(wi);
      w.steer = w.front ? this.steerAngle : 0;
      if (!w.grounded || w.load <= 0) {
        // no ar: a roda acompanha o motor ou os travões
        const goal = drive !== 0 && this.throttle > 0.1 ? Math.sign(drive) * 6 : 0;
        w.slip += (goal - w.slip) * Math.min(1, dt * 3);
        w.spin += ((vf + w.slip) / r) * dt;
        continue;
      }
      const n = w.normal, c = w.contact;
      const cs = Math.cos(w.steer), sn = Math.sin(w.steer);
      let f = v3(fwd.x * cs + right.x * sn, fwd.y * cs + right.y * sn, fwd.z * cs + right.z * sn);
      const fn = dot(f, n);
      f = v3(f.x - n.x * fn, f.y - n.y * fn, f.z - n.z * fn);
      const fl = Math.hypot(f.x, f.y, f.z) || 1;
      f.x /= fl; f.y /= fl; f.z /= fl;
      const side = cross(f, n);
      const rx = c.x - com.x, ry = c.y - com.y, rz = c.z - com.z;
      const vx = lin.x + ang.y * rz - ang.z * ry;
      const vy = lin.y + ang.z * rx - ang.x * rz;
      const vz = lin.z + ang.x * ry - ang.y * rx;
      const vl = vx * f.x + vy * f.y + vz * f.z;
      const vs = vx * side.x + vy * side.y + vz * side.z;
      w.vLong = vl;
      w.vLat = vs;

      let grip = 0, drag = 0, peak = 0;
      for (let i = 0; i < N_SURF; i++) {
        grip += w.w[i] * SURFACES[i].grip;
        drag += w.w[i] * SURFACES[i].drag;
        peak += w.w[i] * SURFACES[i].peak;
      }
      const soft = w.soft;
      grip *= lerp(pr.gripHard, pr.gripSoft, clamp01(soft * 1.5)) * s.gripMul * (flat ? 0.6 : 1);
      if (flat) drag += 0.07;
      if (this.platesLeft > 0) grip = Math.max(grip, 0.95);
      const load = Math.min(w.load, weight * 0.9);
      // pneu muito carregado agarra proporcionalmente menos: é isto que dá vida às transferências de peso
      grip *= clamp((load / (weight / 4)) ** -(s.bike ? 0.06 : LOAD_SENS), 0.8, 1.22);
      const muN = grip * load;

      // afundamento: base pelo peso, cavado pela patinagem, aliviado pelo andamento
      const sinkMul = soft * s.sandSink * pr.sink;
      const base = sinkMul * 0.075 * (1 - 0.65 * smoothstep(3, 20, Math.abs(vl)));
      const maxSink = 0.36 * clamp01(soft * 1.3);
      const dig = sinkMul * Math.min(Math.abs(w.slip), 9) * 0.042 * clamp01(1 - w.sink / (maxSink + 1e-3));
      w.sink += (dig + (base - w.sink) * (0.05 + 0.75 * Math.abs(vl))) * dt;
      w.sink = clamp(w.sink, 0, 0.4);
      const planing = 1 - 0.5 * smoothstep(4, 22, Math.abs(vl)) * clamp01(soft * 2);
      const hardDrag = lerp(pr.dragHard, 1, clamp01(soft * 3));
      const resist = (drag * hardDrag * planing + soft * 1.15 * w.sink) * load * Math.tanh(vl / 0.4);

      // longitudinal: força pedida contra aderência disponível; o excesso faz patinar
      const share = nominal > 0 ? (w.load * (w.front ? 1 - s.rearBias : s.rearBias)) / nominal : 0;
      let want = drive * share;
      const hold = (Math.abs(vl) * corner * 0.6) / dt;
      let brk = brake * s.brakeG * weight * (w.load / Math.max(loadSum, weight * 0.5));
      // a mota trava sobretudo à frente: a roda de trás tem de guardar aderência para a curva
      if (s.bike) brk *= w.front ? 1.25 : 0.35;
      const locked = input.handbrake && !w.front;
      if (locked) brk = muN * 1.6;
      want -= Math.sign(vl) * Math.min(brk, hold);
      const kin = 0.86;
      let fx = want;
      if (Math.abs(want) > muN) {
        fx = Math.sign(want) * muN * kin;
        w.slip += ((want - fx) / (s.mass * 0.13)) * dt;
      } else w.slip -= w.slip * Math.min(1, dt * (locked ? 2 : 9));
      const maxSpin = Math.max(3, (eng.redline * 2 * Math.PI * r) / (60 * this.ratio(this.gear)) - Math.abs(vl));
      w.slip = vl >= 0 ? clamp(w.slip, -vl, maxSpin) : clamp(w.slip, -maxSpin, -vl);

      // lateral: curva com pico e queda suave, para derrapagens controláveis
      const slipAngle = Math.atan2(vs, Math.max(Math.abs(vl), 2));
      w.alpha += (slipAngle - w.alpha) * Math.min(1, (dt * Math.max(Math.abs(vl) + Math.abs(vs), 4)) / lerp(RELAX, RELAX * 1.7, soft));
      const alpha = w.alpha;
      const pk = (peak * Math.PI) / 180 / pr.response;
      const curve = Math.sin(1.35 * Math.atan((2.3 * alpha) / pk));
      const used = clamp01(Math.abs(fx) / (muN + 1));
      const left = locked ? 0.42 : Math.max(s.bike && !w.front ? 0.85 : 0.5, Math.sqrt(1 - used * used * 0.85));
      let fy = -curve * muN * left * (w.front ? 1 : s.bike ? 1.2 : REAR);
      // de lado na areia, o pneu empurra um monte à frente
      fy -= soft * load * 0.16 * Math.tanh(vs / 2.5);
      const fyMax = (Math.abs(vs) * corner * 0.5) / dt;
      fy = clamp(fy, -fyMax, fyMax);
      const fTot = fx - resist;

      body.addForceAtPoint(
        v3(n.x * w.load + f.x * fTot + side.x * fy, n.y * w.load + f.y * fTot + side.y * fy, n.z * w.load + f.z * fTot + side.z * fy),
        c,
        true,
      );
      w.spin += ((vl + w.slip) / r) * dt;
    }

    // --- ar, resistência e ajudas ---
    const drag = 0.6 * s.dragArea * this.speed;
    body.addForce(v3(-lin.x * drag, -lin.y * drag, -lin.z * drag), true);
    const wp = dot(ang, right), wr = dot(ang, fwd), wy = dot(ang, up);
    const [Ix, Iy, Iz] = s.inertia;
    if (groundedN === 0) {
      this.airTime += dt;
      // no ar, o nariz segue a trajetória e o piloto corrige com gás e travão
      const climb = Math.atan2(lin.y, Math.hypot(lin.x, lin.z) + 3) * 0.55;
      const pitch = Math.asin(clamp(fwd.y, -1, 1)), roll = Math.asin(clamp(right.y, -1, 1));
      const tp = Ix * (clamp(climb - pitch, -0.5, 0.5) * 5 - wp * 1.7 + (gas - brake) * 0.35);
      const tr = Iz * (clamp(roll, -0.5, 0.5) * 5 - wr * 2);
      body.addTorque(v3(right.x * tp + fwd.x * tr, right.y * tp + fwd.y * tr, right.z * tp + fwd.z * tr), true);
    } else {
      const first = wheels.find((w) => w.grounded);
      if (this.airTime > 0.15 && first) {
        const n = first.normal;
        const hit = -dot(lin, n);
        dmg.landing(hit);
        this.impact = Math.max(this.impact, hit);
      }
      if (first) this.airTime = 0;
      // amortece piões sem prender a guinada normal
      const excess = Math.abs(beta) > 0.5 ? 2 : s.bike ? 1.4 : 0.26;
      let ty = -wy * Iy * excess;
      if (s.bike) {
        // o piloto não deixa a mota rodar mais do que a aderência aguenta em curva
        const most = Math.min(2.2, (0.68 * 9.81) / Math.max(absV, 3));
        ty -= (wy - clamp(wy, -most, most)) * Iy * 14;
        ty -= (beta - clamp(beta, -0.3, 0.3)) * Iy * 16;
      }
      const tp = -wp * Ix * (groundedN > 2 ? 1.25 : 2.6);
      body.addTorque(v3(up.x * ty + right.x * tp, up.y * ty + right.y * tp, up.z * ty + right.z * tp), true);
    }

    dmg.step(dt, wheels, weight / 4, this.pressure, this.rpm / eng.redline, this.throttle, this.speed);

    const base = wheels.find((w) => w.grounded);
    if (s.bike && base) {
      // o piloto equilibra a mota; a inclinação que se vê é só do modelo
      const n = base.normal, lean = Math.asin(clamp(right.x * n.x + right.y * n.y + right.z * n.z, -1, 1));
      const tr = Iz * (clamp(lean, -0.6, 0.6) * 160 - wr * 22);
      body.addTorque(v3(fwd.x * tr, fwd.y * tr, fwd.z * tr), true);
    }

    // --- estados ---
    const sinkAvg = wheels.reduce((a, w) => a + w.sink, 0) / 4;
    const trying = this.throttle > 0.3 && this.speed < 0.8 && sinkAvg > 0.13;
    this.stuckTime = trying ? this.stuckTime + dt : Math.max(0, this.stuckTime - dt * 2);
    if (this.stuckTime > 1.2) this.stuck = true;
    if (this.stuck && this.speed > 2) this.stuck = false;
    this.upsideDown = up.y < 0.35 && this.speed < 2 ? this.upsideDown + dt : 0;
  }

  /** Chamar depois de PhysicsWorld.step(). */
  afterStep() {
    this.readPose(this.curr);
  }

  /** Superfície dominante sob as rodas. */
  get mainSurface(): number {
    let b: number = S.gravilha;
    for (let i = 0; i < N_SURF; i++) if (this.surface[i] > this.surface[b]) b = i;
    return b;
  }
}
