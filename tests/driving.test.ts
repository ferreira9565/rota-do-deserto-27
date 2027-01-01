import { afterEach, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { S, N_SURF, type Pressure } from '../src/data/surfaces';
import { ULTIMATE, VEHICLES } from '../src/data/vehicles';
import { restartAt } from '../src/rally/restart';
import { Autopilot } from '../src/vehicle/autopilot';
import { FIXED_DT, PhysicsWorld } from '../src/vehicle/physicsWorld';
import { createSim, type Sim as VehicleSim } from '../src/physics';
import { NO_INPUT, type DriveInput } from '../src/physics/types';
import { CHUNK, type Terrain } from '../src/world/terrain';
import { Track } from '../src/world/track';
import { TrainingTerrain } from '../src/world/training';

/** Plano inclinado de uma só superfície, a subir para norte (-z). */
function slab(surface: number, slopeDeg = 0): Terrain {
  const g = Math.tan((slopeDeg * Math.PI) / 180);
  return {
    seed: 1,
    track: new Track([[0, 0], [0, -500], [0, -1000]], false),
    height: (_x, z) => -z * g,
    weights: (_x, _z, out) => {
      for (let i = 0; i < N_SURF; i++) out[i] = i === surface ? 1 : 0;
      return out;
    },
    trackMark: () => 0,
    boulders: () => [],
    trees: () => [],
    houses: [],
    palms: [],
  };
}

let phys: PhysicsWorld | undefined;
afterEach(() => phys?.dispose());

async function setup(t: Terrain, x = 0, z = 0, dx = 0, dz = -1) {
  phys = await PhysicsWorld.create(t);
  const car = createSim(phys, ULTIMATE);
  car.place(x, z, dx, dz);
  return car;
}

function run(car: VehicleSim, seconds: number, input: (t: number) => DriveInput, each?: (t: number) => boolean | void) {
  for (let i = 0; i < seconds / FIXED_DT; i++) {
    const t = i * FIXED_DT;
    phys!.update(car.curr.x, car.curr.z);
    car.step(input(t));
    phys!.step();
    car.afterStep();
    if (each?.(t)) return t;
  }
  return Infinity;
}
const full = (): DriveInput => ({ ...NO_INPUT, throttle: 1 });
const report = (...a: unknown[]) => process.env.RELATORIO && console.log(...a);

describe('terreno', () => {
  it('é determinístico', () => {
    const a = new TrainingTerrain(5), b = new TrainingTerrain(5);
    for (let i = 0; i < 50; i++) expect(a.height(i * 31 - 700, i * 17 - 400)).toBe(b.height(i * 31 - 700, i * 17 - 400));
  });

  it('os colisores coincidem com a função de altura', async () => {
    const t = new TrainingTerrain();
    phys = await PhysicsWorld.create(t);
    phys.update(500, 100);
    phys.step();
    const cx = Math.floor(500 / CHUNK) * CHUNK, cz = Math.floor(100 / CHUNK) * CHUNK;
    for (let i = 1; i < 30; i++) {
      const x = cx + i * 2, z = cz + ((i * 7) % 31) * 2;
      const hit = phys.world.castRay(new RAPIER.Ray({ x, y: 200, z }, { x: 0, y: -1, z: 0 }), 400, true)!;
      expect(200 - hit.timeOfImpact).toBeCloseTo(t.height(x, z), 1);
    }
  });
});

describe('condução do Ultimate', () => {
  it('assenta parado e nivelado', async () => {
    const car = await setup(slab(S.gravilha));
    run(car, 3, () => NO_INPUT);
    expect(car.speed).toBeLessThan(0.05);
    expect(car.curr.y).toBeGreaterThan(0.42);
    expect(car.curr.y).toBeLessThan(0.52);
  });

  it('acelera, atinge velocidade e trava como um protótipo', async () => {
    const car = await setup(slab(S.gravilha));
    const t100 = run(car, 20, full, () => car.speed > 27.78);
    run(car, 30, full);
    const top = car.speed * 3.6;
    const z0 = car.curr.z, v0 = car.speed;
    run(car, 20, () => ({ ...NO_INPUT, brake: 1 }), () => car.speed < 0.7);
    const g = (v0 * v0) / (2 * Math.abs(car.curr.z - z0)) / 9.81;
    report({ t100, top, travagemG: g });
    expect(t100).toBeGreaterThan(3.5);
    expect(t100).toBeLessThan(8);
    expect(top).toBeGreaterThan(160);
    expect(top).toBeLessThan(174);
    expect(g).toBeGreaterThan(0.5);
  });

  it('vira para o lado pedido e não capota em piso plano', async () => {
    for (const surf of [S.gravilha, S.pedra, S.areiaDura, S.duna]) {
      const car = await setup(slab(surf));
      run(car, 5, full);
      const v = car.speed * 3.6;
      let minUp = 1, h0 = car.heading;
      run(car, 0.8, () => ({ ...NO_INPUT, throttle: 0.4, steer: 1 }));
      const turned = ((car.heading - h0 + 540) % 360) - 180;
      run(car, 5, (t) => ({ ...NO_INPUT, throttle: 0.7, steer: t % 1.6 < 0.8 ? 1 : -1 }), () => {
        const c = car.curr;
        minUp = Math.min(minUp, 1 - 2 * (c.qx * c.qx + c.qz * c.qz));
      });
      report({ surf, v, turned, minUp, depois: car.speed * 3.6 });
      expect(turned).toBeGreaterThan(8);
      expect(minUp).toBeGreaterThan(0.85);
      phys!.dispose();
      phys = undefined;
    }
  });

  it('derrapa com progressividade e sai do pião sem ficar preso', async () => {
    const tab: { hb: boolean; beta: number; adorno: number; resto: number; kmh: number }[] = [];
    for (const surf of [S.gravilha, S.areiaDura, S.duna])
      for (const kmh of [50, 80, 120])
        for (const hb of [false, true]) {
          const car = await setup(slab(surf));
          run(car, 40, full, () => car.speed * 3.6 > kmh);
          let beta = 0, yaw = 0, minUp = 1;
          const h0 = car.heading;
          run(car, 1.5, (t) => ({ throttle: hb ? 0 : 0.8, brake: 0, steer: 1, handbrake: hb && t < 0.7 }), () => {
            const v = car.body.linvel(), h = (car.heading * Math.PI) / 180;
            const c = Math.atan2(v.x * Math.cos(h) + v.z * Math.sin(h), v.x * Math.sin(h) - v.z * Math.cos(h));
            beta = Math.max(beta, Math.abs(c));
            yaw = Math.max(yaw, Math.abs(car.body.angvel().y));
            minUp = Math.min(minUp, 1 - 2 * (car.curr.qx ** 2 + car.curr.qz ** 2));
          });
          const turned = ((car.heading - h0 + 540) % 360) - 180;
          // largar o volante: o carro tem de voltar a andar a direito
          run(car, 5, () => ({ ...NO_INPUT, throttle: 0.5 }));
          const rest = Math.abs(car.body.angvel().y);
          const row = { surf, kmh, hb, viragem: Math.round(turned), beta: Math.round(beta * 57.3), guinada: +yaw.toFixed(2), adorno: Math.round(Math.acos(minUp) * 57.3), fim: Math.round(car.speed * 3.6), resto: +rest.toFixed(3) };
          tab.push(row);
          phys!.dispose();
          phys = undefined;
        }
    if (process.env.RELATORIO) console.table(tab);
    for (const r of tab) {
      expect(r.resto, JSON.stringify(r)).toBeLessThan(0.2);
      expect(r.adorno, JSON.stringify(r)).toBeLessThan(15);
      if (!r.hb) expect(r.beta, JSON.stringify(r)).toBeLessThan(40);
    }
  });

  it('a carroçaria acusa as forças e cada veículo curva à sua maneira', async () => {
    const r: Record<string, { agacha: number; mergulha: number; resposta: number; deriva: number }> = {};
    for (const spec of VEHICLES.filter((v) => !v.bike)) {
      phys = await PhysicsWorld.create(slab(S.gravilha));
      const car = createSim(phys, spec);
      car.place(0, 0, 0, -1);
      const pitch = () => Math.asin(2 * (car.curr.qw * car.curr.qx - car.curr.qy * car.curr.qz)) * 57.3;
      let agacha = 0, mergulha = 0, resposta = 0, t = 0;
      run(car, 30, full, () => ((agacha = Math.max(agacha, pitch())), car.speed * 3.6 > 80));
      run(car, 0.5, () => ({ ...NO_INPUT, brake: 1 }), () => { mergulha = Math.min(mergulha, pitch()); });
      run(car, 30, full, () => car.speed * 3.6 > 80);
      const g: number[] = [];
      run(car, 1.4, () => ({ ...NO_INPUT, throttle: 0.5, steer: 1 }), () => (g.push(Math.abs(car.body.angvel().y) * car.speed), false));
      const end = g.slice(-40).reduce((a, b) => a + b) / 40;
      t = g.findIndex((q) => q > end * 0.63) * FIXED_DT;
      resposta = t;
      const v = car.body.linvel(), h = car.heading / 57.3;
      const deriva = Math.abs(Math.atan2(v.x * Math.cos(h) + v.z * Math.sin(h), v.x * Math.sin(h) - v.z * Math.cos(h))) * 57.3;
      r[spec.id] = { agacha, mergulha, resposta, deriva };
      phys.dispose();
      phys = undefined;
    }
    report(r);
    for (const [id, q] of Object.entries(r)) {
      // o camião tem 4,3 m entre eixos: a mesma transferência de peso dá metade do ângulo
      expect(q.agacha).toBeGreaterThan(id === 'camiao' ? 0.7 : 1.5);
      // sem ressalto, o mergulho já não passa do ângulo que a travagem dá
      expect(q.mergulha).toBeLessThan(-1);
      expect(q.resposta).toBeGreaterThan(0.07);
      expect(q.resposta).toBeLessThan(0.35);
      expect(q.deriva).toBeLessThan(40);
    }
    expect(r.ssv.agacha).toBeGreaterThan(r.ultimate.agacha);
    expect(r.camiao.resposta).toBeGreaterThan(r.ultimate.resposta * 1.3);
  });

  it('acelerar abre a curva nos 4x4, aliviar fecha-a, e travar em curva não faz pião', async () => {
    const curve = async (spec: (typeof VEHICLES)[number], throttle: number, brake: number) => {
      phys = await PhysicsWorld.create(slab(S.gravilha));
      const car = createSim(phys, spec);
      car.place(0, 0, 0, -1);
      run(car, 20, full, () => car.speed > 20);
      run(car, 1, () => ({ ...NO_INPUT, throttle: 0.5, steer: 0.5 }));
      const h = car.heading;
      let d = 0;
      run(car, 0.8, () => ({ ...NO_INPUT, throttle, brake, steer: 0.5 }), () => void (d += car.speed * FIXED_DT));
      const turned = ((car.heading - h + 540) % 360) - 180, v = car.body.linvel(), a = car.heading / 57.3;
      const deriva = Math.abs(Math.atan2(v.x * Math.cos(a) + v.z * Math.sin(a), v.x * Math.sin(a) - v.z * Math.cos(a))) * 57.3;
      phys.dispose();
      phys = undefined;
      expect(deriva, `${spec.id} ${throttle} ${brake}`).toBeLessThan(35);
      return turned / d;
    };
    const tab: unknown[] = [];
    for (const v of VEHICLES) {
      const gas = await curve(v, 1, 0), lift = await curve(v, 0, 0), brake = await curve(v, 0, 0.4), hard = await curve(v, 0, 1);
      tab.push({ id: v.id, gas, lift, brake, hard });
      report(tab.at(-1));
      if (!v.bike) expect(gas).toBeLessThan(lift);
    }
  });

  it('cada superfície pesa no andamento', async () => {
    const d: Record<string, number> = {};
    for (const [nome, i] of Object.entries(S)) {
      const car = await setup(slab(i));
      run(car, 8, full);
      d[nome] = -car.curr.z;
      phys!.dispose();
      phys = undefined;
    }
    report(d);
    expect(d.gravilha).toBeGreaterThan(d.duna * 1.1);
    expect(d.duna).toBeGreaterThan(d.areiaMole);
  });

  it('na duna, a pressão baixa ajuda e a alta atasca', async () => {
    const dist = async (p: Pressure, slope: number, launch: number) => {
      const car = await setup(slab(S.duna, slope));
      car.pressure = p;
      car.body.setLinvel({ x: 0, y: launch * Math.sin((slope * Math.PI) / 180), z: -launch }, true);
      run(car, 9, full);
      const r = { d: -car.curr.z, stuck: car.stuck, sink: car.wheels[2].sink };
      phys!.dispose();
      phys = undefined;
      return r;
    };
    const tab: unknown[] = [];
    for (const sl of [0, 8, 12, 16, 20]) for (const p of [0, 1, 2] as Pressure[]) for (const l of [0, 18]) tab.push({ sl, p, l, ...(await dist(p, sl, l)) });
    if (process.env.RELATORIO) console.table(tab);
    const low = await dist(0, 16, 0), high = await dist(2, 16, 0), run14 = await dist(1, 14, 18), still14 = await dist(1, 14, 0);
    expect(low.d).toBeGreaterThan(high.d * 1.5);
    expect(run14.d).toBeGreaterThan(still14.d + 25);
    expect(high.stuck).toBe(true);
  }, 20000);

  it('cavar e as placas libertam um carro atascado', async () => {
    const car = await setup(slab(S.areiaMole, 9));
    car.pressure = 2;
    run(car, 12, full, () => car.stuck);
    expect(car.stuck).toBe(true);
    const z = car.curr.z;
    car.dugOut();
    car.pressure = 0;
    run(car, 4, full);
    expect(z - car.curr.z).toBeGreaterThan(6);
  });

  it('a pressão só muda abaixo de 20 km/h', async () => {
    const car = await setup(slab(S.gravilha));
    expect(car.setPressure(0)).toBe(true);
    run(car, 3, full);
    expect(car.setPressure(2)).toBe(false);
    expect(car.pressure).toBe(0);
  });

  it('o piloto automático completa a volta de treino', async () => {
    const t = new TrainingTerrain();
    const p = t.track.pointAt(0);
    const car = await setup(t, p.x, p.z, p.dx, p.dz);
    const ai = new Autopilot(t.track, car, 0.8);
    let last = 0, done = 0, maxAir = 0, stuck = 0, impact = 0, flips = 0;
    const time = run(car, 420, () => ai.drive(), () => {
      let ds = ai.s - last;
      if (ds < -t.track.length / 2) ds += t.track.length;
      if (ds > t.track.length / 2) ds -= t.track.length;
      done += ds;
      last = ai.s;
      maxAir = Math.max(maxAir, car.airTime);
      impact = Math.max(impact, car.takeImpact());
      if (car.stuck || car.upsideDown > 2) {
        car.stuck ? stuck++ : flips++;
        report('recuperar em', Math.round(ai.s), car.stuck ? 'atascado' : 'capotado');
        const q = t.track.pointAt(restartAt(t, ai.s));
        car.place(q.x, q.z, q.dx, q.dz);
        // quem atasca faz o que faria no jogo: cava e baixa a pressão
        car.dugOut();
        car.pressure = 0;
      }
      return done > t.track.length;
    });
    report({ volta: time, km: t.track.length, maxAir, stuck, flips, impact });
    expect(time).toBeLessThan(420);
    expect(stuck + flips).toBeLessThanOrEqual(2);
  }, 120000);
});
