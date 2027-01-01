import { afterEach, describe, expect, it } from 'vitest';
import { STAGES, targetSeconds, trackLength } from '../src/data/stages';
import { ULTIMATE } from '../src/data/vehicles';
import { StageTerrain } from '../src/world/stageTerrain';
import { autoRun, disposeRun } from './autorun';

afterEach(disposeRun);

describe.concurrent('todas as especiais se terminam', () => {
  for (const s of STAGES.filter((q) => q.gen))
    it(`${s.nome}: ${s.percurso}`, async () => {
      const t = new StageTerrain(s);
      expect(Math.abs(t.track.length / trackLength(s) - 1)).toBeLessThan(0.02);
      for (let i = 1; i < t.notes.length; i++) expect(t.notes[i].s).toBeGreaterThan(t.notes[i - 1].s);
      const r = await autoRun(t, 0.95, true);
      expect(r.fim).toBe(true);
      expect(r.falhados).toBe(0);
      expect(r.recover).toBeLessThanOrEqual(1);
      expect(r.tempo).toBeLessThan(targetSeconds(s) * 1.5);
      expect(Math.max(r.suspensao, r.motor, r.direcao)).toBeLessThan(0.85);
      expect(Math.abs(r.tempo / (s.gen!.ref * ULTIMATE.pace) - 1)).toBeLessThan(0.06);
    }, 240000); // correm todas ao mesmo tempo e o relógio de cada uma conta as outras
});
