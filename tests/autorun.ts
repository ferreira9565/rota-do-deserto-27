import { ULTIMATE, type VehicleSpec } from '../src/data/vehicles';
import { Navigator } from '../src/nav/navigator';
import { PENALTY, StageRun } from '../src/rally/stageRun';
import { Autopilot } from '../src/vehicle/autopilot';
import { FIXED_DT, PhysicsWorld } from '../src/vehicle/physicsWorld';
import { VehicleSim } from '../src/vehicle/vehicleSim';
import type { StageTerrain } from '../src/world/stageTerrain';

const open: PhysicsWorld[] = [];
export function disposeRun() {
  for (const p of open.splice(0)) p.dispose();
}

/** Corre uma especial com o piloto automático; devolve o balanço. */
export async function autoRun(t: StageTerrain, pace: number, careful: boolean, maxTime = 1100, spec: VehicleSpec = ULTIMATE) {
  const phys = await PhysicsWorld.create(t);
  open.push(phys);
  const car = new VehicleSim(phys, spec), run = new StageRun(t), nav = new Navigator(t.notes);
  car.damage.enabled = true;
  const p = t.track.pointAt(4);
  car.place(p.x, p.z, p.dx, p.dz);
  const ai = new Autopilot(t.track, car, pace, careful ? (s) => t.safeSpeed(s) : undefined);
  const log: string[] = [];
  let recover = 0, repairs = 0, halt = 0;
  while (!run.finished && run.time < maxTime) {
    phys.update(car.curr.x, car.curr.z);
    car.step(ai.drive());
    phys.step();
    car.afterStep();
    nav.advance(car.forwardSpeed * FIXED_DT);
    for (const e of run.update(car.curr.x, car.curr.z, car.speed * 3.6, FIXED_DT)) if (e.tipo !== 'waypoint' && e.tipo !== 'zona') log.push(`${Math.round(ai.s)} ${JSON.stringify(e)}`);
    const hit = car.takeImpact();
    if (hit > 4.8) log.push(`${Math.round(ai.s)} pancada ${hit.toFixed(1)} a ${Math.round(car.speed * 3.6)} km/h`);
    for (const e of car.damage.takeEvents()) log.push(`${Math.round(ai.s)} ${e}`);
    halt = car.speed < 1 ? halt + FIXED_DT : 0;
    if (car.stuck || car.upsideDown > 2 || halt > 6) {
      log.push(`${Math.round(ai.s)} recuperar ${car.stuck ? 'atascado' : car.upsideDown > 2 ? 'capotado' : 'parado'}`);
      const q = t.track.pointAt(ai.s);
      car.place(q.x, q.z, q.dx, q.dz);
      run.penalize('Recuperação', PENALTY.recover);
      recover++;
      halt = 0;
    }
    const r = car.damage.broken || car.damage.tyres.some((v) => v <= 0) ? car.damage.nextRepair() : null;
    if (r) {
      r.apply();
      run.time += r.seconds + 5; // parar e voltar a arrancar
      repairs++;
    }
  }
  const { parts, tyres } = car.damage;
  const res = { tempo: run.time, total: run.total, pen: run.penalties.length, falhados: run.state.filter((s) => s !== 'validado').length, recover, repairs, ...parts, pneu: Math.min(...tyres), odoErro: nav.odo - t.track.length, fim: run.finished };
  if (process.env.RELATORIO) console.log(t.stage.id, spec.id, JSON.stringify(res, (_, v) => (typeof v === 'number' ? +v.toFixed(2) : v)), process.env.RELATORIO === '2' ? log.join('\n') : '');
  return res;
}

