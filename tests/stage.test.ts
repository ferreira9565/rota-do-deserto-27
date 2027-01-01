import { afterEach, describe, expect, it } from 'vitest';
import { STAGES, targetSeconds, trackLength } from '../src/data/stages';
import { makeTulip } from '../src/nav/roadbookView';
import { Navigator } from '../src/nav/navigator';
import { PENALTY, speedingPenalty, StageRun } from '../src/rally/stageRun';
import { Damage } from '../src/vehicle/damage';
import { autoRun, disposeRun } from './autorun';
import { StageTerrain } from '../src/world/stageTerrain';

const S5 = STAGES.find((s) => s.id === '5')!;
afterEach(disposeRun);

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
  // as três especiais onde mais se podia ganhar a ignorar os perigos
  for (const id of ['5', '8', '10'])
    it(`na etapa ${id}, ir a fundo parte o carro e não compensa`, async () => {
      const c = id === '5' ? t : new StageTerrain(STAGES.find((s) => s.id === id)!);
      const slow = await autoRun(c, 0.95, true), r = await autoRun(c, 1.35, false);
      expect(r.repairs).toBeGreaterThan(slow.repairs);
      expect(Math.max(r.suspensao, r.direcao, r.motor)).toBeGreaterThan(slow.suspensao);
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
  it('com os danos desligados nada se estraga, e o que vinha estragado não se sente nem se perde', () => {
    const d = new Damage();
    d.enabled = d.off = true;
    d.parts.motor = 1;
    d.tyres[1] = 0;
    d.landing(30);
    d.crash(12, 1);
    expect([d.parts.suspensao, d.parts.direcao, d.takeHits().length, d.takeEvents().length]).toEqual([0, 0, 0, 0]);
    expect([d.power, d.topSpeed(40), d.isFlat(1), d.broken, d.nextRepair()]).toEqual([1, 40, false, null, null]);
    d.off = false;
    expect([d.broken, d.isFlat(1)]).toEqual(['motor', true]);
  });
});
