import { afterEach, describe, expect, it } from 'vitest';
import { STAGES } from '../src/data/stages';
import { VEHICLES } from '../src/data/vehicles';
import { StageTerrain } from '../src/world/stageTerrain';
import { autoRun, disposeRun } from './autorun';

afterEach(disposeRun);

describe('todos os veículos acabam', () => {
  // dunas, pedra e floresta: os três extremos do rali
  for (const id of ['5', '3', 'P'])
    for (const v of VEHICLES)
      it(`${v.nome} na especial ${id}`, async () => {
        const s = STAGES.find((q) => q.id === id)!;
        const r = await autoRun(new StageTerrain(s), 0.95, true, 1100, v);
        expect(r.fim).toBe(true);
        expect(r.falhados).toBe(0);
        expect(r.recover).toBeLessThanOrEqual(2);
        expect(r.tempo).toBeLessThan(s.gen!.ref * 1.45);
      }, 60000);
});
