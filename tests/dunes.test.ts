import { describe, expect, it } from 'vitest';
import { N_SURF, S } from '../src/data/surfaces';
import { STAGES } from '../src/data/stages';
import { vehicleById, type VehicleId } from '../src/data/vehicles';
import { createSim } from '../src/physics';
import type { CarSim } from '../src/physics/car';
import { NO_INPUT } from '../src/physics/types';
import { FIXED_DT, PhysicsWorld } from '../src/vehicle/physicsWorld';
import { StageTerrain } from '../src/world/stageTerrain';

/** Atravessa a direito o erg da etapa 4, fora da passagem batida e a favor do vento; devolve o maior salto e quanto trava sem gás. */
async function cross(id: VehicleId, kmh: number, lift = false) {
  const t = new StageTerrain(STAGES.find((s) => s.id === '4')!), phys = await PhysicsWorld.create(t), car = createSim(phys, structuredClone(vehicleById(id))) as CarSim, w = new Float32Array(N_SURF), L = t.track.length;
  car.damage.enabled = false;
  let s = 0, most = 0;
  for (let k = 6; k < 54; k++) {
    const q = t.track.pointAt((L * k) / 60);
    t.weights(q.x + 150, q.z, w);
    if (w[S.duna] + w[S.areiaMole] > most) [most, s] = [w[S.duna] + w[S.areiaMole], (L * k) / 60];
  }
  const q = t.track.pointAt(s), dx = 0.94, dz = 0.34, v0 = kmh / 3.6;
  car.place(q.x + 90, q.z, dx, dz);
  car.body.setLinvel({ x: dx * v0, y: 0, z: dz * v0 }, true);
  for (const r of car.real) r.omega = v0 / 0.45;
  let air = 0, x1 = 0, z1 = 0, high = 0, far = 0, tall = 0, sand = 0;
  for (let T = 0; T < (lift ? 4 : 14); T += FIXED_DT) {
    phys.update(car.curr.x, car.curr.z);
    const v = car.body.linvel(), e = Math.atan2(dx, -dz) - Math.atan2(v.x, -v.z);
    car.step({ ...NO_INPUT, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 2)), throttle: lift ? 0 : Math.max(0, Math.min(1, (v0 - car.speed) * 0.5 + 0.3)) });
    phys.step();
    car.afterStep();
    sand += (car.surface[S.duna] + car.surface[S.areiaMole]) * FIXED_DT;
    if (car.real.some((r) => r.grounded)) {
      if (air > 0.2) [far, tall] = [Math.max(far, Math.hypot(car.curr.x - x1, car.curr.z - z1)), Math.max(tall, high)];
      air = high = 0;
    } else {
      if (!air) [x1, z1] = [car.curr.x, car.curr.z];
      air += FIXED_DT;
      high = Math.max(high, car.curr.y - t.height(car.curr.x, car.curr.z) - 0.75);
    }
  }
  const c = car.curr, h = (k: number) => t.height(q.x + 90 + dx * k, q.z + dz * k), d = Math.hypot(c.x - q.x - 90, c.z - q.z);
  // energia que a areia e o motor gastaram, já sem a que foi para subir, por metro e por quilo
  const spent = (v0 ** 2 / 2 - car.speed ** 2 / 2 - 9.81 * (h(d) - h(0))) / Math.max(1, d);
  phys.dispose();
  return { far, tall, spent, sand };
}

describe.concurrent('dunas a direito, fora da passagem', () => {
  for (const id of ['ultimate', 'stock'] as VehicleId[]) {
    it(`${id}: a 50 km/h passa a crista sem voar`, async () => {
      const r = await cross(id, 50);
      expect(r.sand).toBeGreaterThan(6);
      expect(r.far).toBeLessThan(13);
      expect(r.tall).toBeLessThan(1.1);
    }, 60000);
    it(`${id}: a 70 km/h o salto fica à medida da velocidade`, async () => {
      const r = await cross(id, 70);
      expect(r.far).toBeLessThan(27);
      expect(r.tall).toBeLessThan(4.5);
    }, 60000);
    it(`${id}: sem gás, a areia gasta a energia do carro`, async () => {
      const r = await cross(id, 70, true);
      expect(r.spent).toBeGreaterThan(1.4);
      expect(r.spent).toBeLessThan(4.5);
    }, 60000);
  }
});
