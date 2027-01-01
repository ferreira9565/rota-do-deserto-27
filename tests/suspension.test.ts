import { describe, expect, it } from 'vitest';
import { PRESSURES } from '../src/data/surfaces';
import { VEHICLES, type VehicleSpec } from '../src/data/vehicles';
import { createSim } from '../src/physics';
import { NO_INPUT } from '../src/physics/types';
import { FIXED_DT, PhysicsWorld } from '../src/vehicle/physicsWorld';
import { TestTrack } from '../src/world/testTrack';

class Lombas extends TestTrack {
  constructor(private f: (d: number) => number) {
    super();
  }
  override height(x: number, z: number) {
    return Math.abs(x) < 30 ? this.f(300 - z) : 0;
  }
}

/** Passa a 60 km/h sobre um perfil: pancada no chassis (g), curso usado (fração) e tempo com rodas no ar (%). */
async function passa(spec: VehicleSpec, f: (d: number) => number) {
  const phys = await PhysicsWorld.create(new Lombas(f)), car = createSim(phys, spec), travel = spec.phys.suspension.travel;
  car.damage.enabled = false;
  car.place(0, 420, 0, -1);
  let a = 0, vy = 0, pico = 0, n = 0, ar = 0, lo = 9, hi = -9;
  for (let t = 0; t < 30; t += FIXED_DT) {
    phys.update(car.curr.x, car.curr.z);
    car.step({ ...NO_INPUT, throttle: Math.max(0, Math.min(1, (60 / 3.6 - car.forwardSpeed) * 0.6 + 0.12)), steer: Math.max(-1, Math.min(1, -car.curr.x * 0.05)) });
    phys.step();
    car.afterStep();
    const u = car.body.linvel().y, d = 300 - car.curr.z;
    a += ((u - vy) / FIXED_DT - a) * (1 - Math.exp(-2 * Math.PI * 20 * FIXED_DT));
    vy = u;
    if (d > 120) break;
    if (d < -5) continue;
    pico = Math.max(pico, Math.abs(a) / 9.81);
    for (const w of car.real) {
      n++;
      if (!w.grounded) ar++;
      lo = Math.min(lo, w.len);
      hi = Math.max(hi, w.len);
    }
  }
  phys.dispose();
  return { pico, curso: (hi - lo) / travel, ar: (ar / n) * 100 };
}

describe.each(VEHICLES.map((v) => [v.nome, v] as const))('suspensão: %s', (_, v) => {
  it('engole uma lomba curta de 10 cm sem a passar ao chassis', async () => {
    const r = await passa(v, (d) => (Math.abs(d) < 1.5 ? 0.05 * (1 + Math.cos((d / 1.5) * Math.PI)) : 0));
    expect(r.pico).toBeLessThan(v.bike ? 0.7 : 0.5);
    expect(r.ar).toBeLessThan(1.5);
  }, 20000);

  it('usa o curso e mantém as rodas no chão em lombas seguidas de 20 cm', async () => {
    const r = await passa(v, (d) => (d > 0 && d < 60 ? 0.1 * (1 - Math.cos((d / 6) * Math.PI * 2)) : 0));
    expect(r.curso).toBeGreaterThan(0.6);
    expect(r.ar).toBeLessThan(15);
  }, 20000);
});

it('o pneu cede entre 1,5 e 5 cm com o carro parado, e mais quando se baixa a pressão', () => {
  for (const v of VEHICLES) {
    const m = v.phys.mass, load = ((m.dry + m.crew + m.spares + m.fuel) * 9.81) / (v.bike ? 2 : 4), sag = PRESSURES.map((p) => load / (v.phys.tyre.stiffness * (0.35 + (0.65 * p.bar) / PRESSURES[1].bar)));
    expect(sag[1], v.id).toBeGreaterThan(0.015);
    expect(sag[1], v.id).toBeLessThan(0.05);
    expect(sag[0]).toBeGreaterThan(sag[1] * 1.1);
  }
});
