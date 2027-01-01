/** Mede quanto um carro salta numa especial, conduzido como um jogador: sem abrandar para os perigos. Usado por `jumps.test.ts` e por `ferramentas/saltos.cjs`. */
import { STAGES } from '../src/data/stages';
import { vehicleById, type VehicleId } from '../src/data/vehicles';
import { createSim } from '../src/physics';
import type { CarPhys } from '../src/physics/spec';
import { rotate } from '../src/physics/vec';
import { restartAt } from '../src/rally/restart';
import { Autopilot } from '../src/vehicle/autopilot';
import { FIXED_DT, PhysicsWorld } from '../src/vehicle/physicsWorld';
import { StageTerrain } from '../src/world/stageTerrain';

export async function medir(id: VehicleId, etapa: string, ritmo: number, { cuidado = false, seg = 150, desvio = 0, molas = {} as Partial<CarPhys['suspension']> } = {}) {
  const spec = structuredClone(vehicleById(id)), t = new StageTerrain(STAGES.find((s) => s.id === etapa)!), phys = await PhysicsWorld.create(t), car = createSim(phys, Object.assign(spec, { phys: { ...spec.phys, suspension: { ...spec.phys.suspension, ...molas } } }));
  car.damage.enabled = false;
  // ao lado da pista, como quem se engana ou corta a direito
  const line = Object.create(t.track) as typeof t.track;
  line.pointAt = (s) => { const p = t.track.pointAt(s); return { ...p, x: p.x - p.dz * desvio, z: p.z + p.dx * desvio }; };
  const ai = new Autopilot(line, car, ritmo, cuidado ? (s) => t.safeSpeed(s) : undefined), p = t.track.pointAt(4);
  car.place(p.x, p.z, p.dx, p.dz);
  let air = 0, air1 = 0, jumps = 0, hops = 0, cur = 0, since = 9, best = 0, a2 = 0, p2 = 0, n = 0, dist = 0, vy0 = 0, low = 0, halt = 0, hard = 0, rec = 0;
  for (let time = 0; time < seg && ai.s < t.track.length - 30; time += FIXED_DT) {
    phys.update(car.curr.x, car.curr.z);
    car.step(ai.drive());
    phys.step();
    car.afterStep();
    const v = car.body.linvel(), w = car.body.angvel(), r = rotate(car.body.rotation(), 1, 0, 0), ay = (v.y - vy0) / FIXED_DT;
    vy0 = v.y;
    const up = car.real.filter((q) => q.grounded).length;
    dist += car.speed * FIXED_DT;
    n++;
    // sem o que é mais rápido do que 8 Hz: interessa o balanço do corpo, não a vibração
    low += (ay - low) * (1 - Math.exp(-2 * Math.PI * 8 * FIXED_DT));
    a2 += low * low;
    if (low > 15) hard++;
    const pr = w.x * r.x + w.y * r.y + w.z * r.z;
    p2 += pr * pr;
    since += FIXED_DT;
    if (up === 0) { air += FIXED_DT; cur += FIXED_DT; } else {
      if (cur > 0.12) {
        jumps++;
        if (since - cur < 0.7) hops++;
        since = 0;
        best = Math.max(best, cur);
      }
      cur = 0;
    }
    if (up < car.real.length) air1 += FIXED_DT;
    halt = car.speed < 1 ? halt + FIXED_DT : 0;
    if (halt > 5 || car.upsideDown > 1.5) { const q = t.track.pointAt(restartAt(t, ai.s)); car.place(q.x, q.z, q.dx, q.dz); rec++; halt = 0; vy0 = 0; }
  }
  phys.dispose();
  const T = n * FIXED_DT, km = dist / 1000;
  return { carro: id, etapa, kmh: (dist / T) * 3.6, 'no ar %': (100 * air) / T, 'alguma roda no ar %': (100 * air1) / T, 'saltos/km': jumps / km, 'ressaltos/km': hops / km, 'maior salto s': best, 'aceleração vertical g': Math.sqrt(a2 / n) / 9.81, 'acima de 1,5 g %': (100 * hard) / n, 'arfagem °/s': (Math.sqrt(p2 / n) * 180) / Math.PI, recuperar: rec };
}
