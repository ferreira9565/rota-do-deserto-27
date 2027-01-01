import { NO_AIDS, type Aids } from '../src/physics/aids';
import { CarSim, createSim } from '../src/physics';
import { STEP } from '../src/physics/clock';
import { ULTIMATE, type VehicleSpec } from '../src/data/vehicles';
import { PhysicsWorld } from '../src/vehicle/physicsWorld';
import { NO_INPUT, type DriveInput } from '../src/physics/types';
import { CIRCLE, STATIONS, TestTrack, type StationId } from '../src/world/testTrack';

/** Banco de ensaio: um veículo na pista de testes; por omissão, o Ultimate. */
export async function bench(at: StationId, aids: Partial<Aids> = {}, spec: VehicleSpec = ULTIMATE) {
  const phys = await PhysicsWorld.create(new TestTrack());
  const car = createSim(phys, spec) as CarSim, s = STATIONS[at];
  if (car.aids) Object.assign(car.aids, NO_AIDS, { auto: true }, aids);
  car.place(s.x, s.z, s.dx, s.dz);
  const tick = (i: DriveInput) => {
    phys.update(car.curr.x, car.curr.z);
    car.step(i);
    phys.step();
    car.afterStep();
  };
  const run = (seconds: number, input: (t: number) => Partial<DriveInput>, each?: (t: number) => boolean | void) => {
    for (let k = 0, n = Math.round(seconds / STEP); k < n; k++) {
      tick({ ...NO_INPUT, ...input(k * STEP) });
      if (each?.((k + 1) * STEP)) return (k + 1) * STEP;
    }
    return NaN;
  };
  return { car, phys, tick, run };
}

export async function accelerate(aids: Partial<Aids> = { tc: true }, spec?: VehicleSpec) {
  const b = await bench('reta', aids, spec);
  b.run(2, () => ({ brake: 1 }));
  return { ...b, t: b.run(20, () => ({ throttle: 1 }), () => b.car.forwardSpeed * 3.6 >= 100) };
}
export async function braking(aids: Partial<Aids> = { tc: true, abs: true }, spec?: VehicleSpec) {
  const b = await accelerate(aids, spec), z = b.car.curr.z;
  b.run(15, () => ({ brake: 1 }), () => b.car.forwardSpeed < 0.3);
  return { ...b, d: z - b.car.curr.z };
}
/** Sobe a velocidade devagar num círculo de 50 m; devolve a maior (km/h) mantida dentro de 2 m do raio. */
export async function circle(aids: Partial<Aids> = {}, spec?: VehicleSpec) {
  const b = await bench('circulo', aids, spec), { car } = b;
  let best = 0, ok = 0, int = 0;
  b.run(90, (t) => {
    const p = car.curr, rx = p.x - CIRCLE.x, rz = p.z - CIRCLE.z, r = Math.hypot(rx, rz), want = 8 + t * 0.17;
    // tangente à esquerda: a andar para norte do lado leste do círculo
    const tx = rz / r, tz = -rx / r, h = (car.heading * Math.PI) / 180, vx = car.body.linvel();
    const course = Math.atan2(vx.x, -vx.z) || h, goal = Math.atan2(tx, -tz);
    const e = Math.atan2(Math.sin(goal - course), Math.cos(goal - course)), off = r - CIRCLE.r;
    int = Math.max(-0.8, Math.min(0.8, int + off * 0.004 * STEP * 10));
    const steer = Math.max(-1, Math.min(1, -0.3 - off * 0.16 + e * 1.6 - int));
    return { steer, throttle: Math.max(0, Math.min(1, (want - car.speed) * 0.5 + 0.25)) };
  }, (t) => {
    const off = Math.abs(Math.hypot(car.curr.x - CIRCLE.x, car.curr.z - CIRCLE.z) - CIRCLE.r);
    ok = off < 2 ? ok + STEP : 0;
    if (ok > 1.5) best = Math.max(best, car.speed * 3.6);
    return t > 10 && off > 8;
  });
  return { ...b, v: best };
}
