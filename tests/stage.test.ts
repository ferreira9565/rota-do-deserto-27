import { afterEach, describe, expect, it } from 'vitest';
import { STAGES, targetSeconds, trackLength } from '../src/data/stages';
import { ULTIMATE } from '../src/data/vehicles';
import { makeTulip } from '../src/nav/roadbookView';
import { Navigator } from '../src/nav/navigator';
import { PENALTY, speedingPenalty, StageRun } from '../src/rally/stageRun';
import { Autopilot } from '../src/vehicle/autopilot';
import { Damage } from '../src/vehicle/damage';
import { FIXED_DT, PhysicsWorld } from '../src/vehicle/physicsWorld';
import { VehicleSim } from '../src/vehicle/vehicleSim';
import { StageTerrain } from '../src/world/stageTerrain';

const S5 = STAGES.find((s) => s.id === '5')!;
let phys: PhysicsWorld | undefined;
afterEach(() => {
  phys?.dispose();
  phys = undefined;
});

/** Corre uma especial com o piloto automático; devolve o balanço. */
export async function autoRun(t: StageTerrain, pace: number, careful: boolean, maxTime = 900) {
  phys = await PhysicsWorld.create(t);
  const car = new VehicleSim(phys, ULTIMATE), run = new StageRun(t), nav = new Navigator(t.notes);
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
    const r = car.damage.tyres.some((v) => v <= 0) ? car.damage.nextRepair() : null;
    if (r) {
      r.apply();
      run.time += r.seconds;
      repairs++;
    }
  }
  const { parts, tyres } = car.damage;
  const res = { tempo: run.time, total: run.total, pen: run.penalties.length, falhados: run.state.filter((s) => s !== 'validado').length, recover, repairs, ...parts, pneu: Math.min(...tyres), odoErro: nav.odo - t.track.length, fim: run.finished };
  if (process.env.RELATORIO) console.log(res, log.join('\n'));
  return res;
}

describe('dados do rali', () => {
  it('soma 4341 km de especial e 7824 km no total', () => {
    expect(STAGES.reduce((a, s) => a + s.especialKm, 0)).toBe(4341);
    expect(STAGES.reduce((a, s) => a + s.totalKm, 0)).toBe(7824);
    expect(STAGES.filter((s) => s.tipo === 'etapa')).toHaveLength(12);
  });
  it('segue a escala de duração', () => {
    expect(targetSeconds(S5)).toBeCloseTo(309);
    expect(trackLength(S5)).toBeCloseTo(7725);
  });
});

describe('etapa 5', () => {
  const t = new StageTerrain(S5);
  it('é gerada sempre igual e com o comprimento certo', () => {
    const u = new StageTerrain(S5);
    expect(Math.abs(t.track.length / trackLength(S5) - 1)).toBeLessThan(0.01);
    expect(u.notes.map((n) => [n.s, n.cap])).toEqual(t.notes.map((n) => [n.s, n.cap]));
    expect(u.height(300, -900)).toBe(t.height(300, -900));
  });
  it('tem um roadbook coerente', () => {
    if (process.env.RELATORIO) console.table(t.notes.filter((n) => n.hazard).map((n) => ({ s: Math.round(n.s), k: n.kind, cap: n.cap, t: Math.round(n.turn), d: n.danger, h: n.hazard, wp: n.wp, br: n.branches.length })));
    expect(t.notes[0].kind).toBe('partida');
    expect(t.notes.at(-1)!.kind).toBe('chegada');
    for (let i = 1; i < t.notes.length; i++) expect(t.notes[i].s - t.notes[i - 1].s).toBeGreaterThan(20);
    expect(t.notes.filter((n) => n.wp).length).toBe(t.waypoints.length);
    expect(new Set(t.notes.map((n) => n.danger)).size).toBe(4);
    expect(t.zones).toHaveLength(2);
    expect(t.notes.filter((n) => n.branches.length).length).toBeGreaterThan(5);
  });
  it('acaba-se a conduzir com o roadbook, perto do tempo-alvo e com a máquina inteira', async () => {
    const r = await autoRun(t, 0.95, true);
    expect(r.fim).toBe(true);
    expect(r.falhados).toBe(0);
    expect(r.recover).toBeLessThanOrEqual(1);
    expect(r.suspensao).toBeLessThan(0.5);
    expect(r.tempo).toBeLessThan(targetSeconds(S5) * 1.35);
    expect(Math.abs(r.odoErro)).toBeLessThan(250);
  }, 60000);
  it('ir a fundo ignorando os perigos parte o carro', async () => {
    const slow = await autoRun(t, 0.95, true);
    phys!.dispose();
    const r = await autoRun(t, 1.45, false);
    expect(Math.max(r.suspensao, r.direcao, r.motor)).toBeGreaterThan(0.6);
    expect(r.suspensao).toBeGreaterThan(slow.suspensao + 0.3);
    expect(r.total).toBeGreaterThan(slow.total);
  }, 60000);
});

it('a tulipa entra por baixo e sai para o lado da viragem', () => {
  const t = new StageTerrain(S5);
  for (const n of t.notes.filter((q) => q.kind === 'cruzamento' && Math.abs(q.turn) > 25)) {
    const { main } = makeTulip(t.track, n);
    expect(main[0][1]).toBeLessThan(-0.5);
    expect(Math.sign(main.at(-1)![0])).toBe(Math.sign(n.turn));
  }
});

describe('waypoints e penalizações', () => {
  const t = new StageTerrain(S5);
  const W = t.waypoints;
  it('validar todos por ordem não penaliza', () => {
    const r = new StageRun(t);
    for (const w of W) r.update(w.x, w.z, 40, 1);
    expect(r.finished).toBe(true);
    expect(r.penaltyTotal).toBe(0);
    expect(r.total).toBe(W.length);
  });
  it('saltar waypoints penaliza cada um', () => {
    const r = new StageRun(t);
    r.update(W[0].x, W[0].z, 40, 1);
    const ev = r.update(W[3].x, W[3].z, 40, 1);
    expect(ev.filter((e) => e.tipo === 'falhado')).toHaveLength(2);
    expect(r.penaltyTotal).toBe(2 * PENALTY.waypoint);
    expect(r.next).toBe(4);
    r.update(W[1].x, W[1].z, 40, 1); // já não conta
    expect(r.state[1]).toBe('falhado');
  });
  it('a soma junta tempo, waypoints, velocidade e recuperações', () => {
    const r = new StageRun(t), z = t.zones[0];
    for (let s = z.from - 20; s < z.to + 20; s += 5) {
      const p = t.track.pointAt(s);
      r.update(p.x, p.z, 70, 0.5);
    }
    r.penalize('Recuperação', PENALTY.recover);
    expect(speedingPenalty(20)).toBe(30);
    expect(r.penalties.map((p) => p.segundos)).toEqual([30, 30]);
    expect(r.total).toBeCloseTo(r.time + 60);
  });
  it('a tolerância e os escalões de velocidade', () => {
    expect([2, 5, 20, 45].map(speedingPenalty)).toEqual([0, 10, 30, 60]);
  });
});

describe('conta-quilómetros', () => {
  it('avança notas, acerta-se à mão e não repete a leitura', () => {
    const t = new StageTerrain(S5), nav = new Navigator(t.notes);
    nav.advance(t.notes[2].s + 19);
    expect(nav.index).toBe(3);
    nav.trim(-60);
    expect(nav.odo).toBeCloseTo(t.notes[2].s - 41);
    nav.sync();
    expect(nav.odo).toBe(t.notes[2].s);
    nav.setTo(t.notes[4].s - 100);
    const a = nav.toSpeak(20), b = nav.toSpeak(20);
    expect(a?.note).toBe(t.notes[4]);
    expect(b?.note).not.toBe(t.notes[4]);
  });
});

describe('danos', () => {
  it('só há duas rodas suplentes e o remendo não repõe a peça nova', () => {
    const d = new Damage();
    d.enabled = true;
    for (let k = 0; k < 3; k++) {
      d.tyres[k] = 0;
      d.nextRepair()?.apply();
    }
    expect(d.spares).toBe(0);
    expect(d.isFlat(2)).toBe(true);
    d.landing(30);
    expect(d.parts.suspensao).toBeGreaterThan(0.9);
    d.nextRepair()!.apply();
    expect(d.parts.suspensao).toBe(0.4);
  });
});
