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
        expect(r.recover + r.digs).toBeLessThanOrEqual(2);
        // a mota cai de vez em quando, e é suposto; mais ninguém
        expect(r.falls).toBeLessThanOrEqual(v.bike ? 3 : 0);
        expect(Math.abs(r.tempo / (s.gen!.ref * v.pace) - 1)).toBeLessThan(0.13);
      }, 60000);
});
