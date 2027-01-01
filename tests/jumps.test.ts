import { describe, expect, it } from 'vitest';
import type { VehicleId } from '../src/data/vehicles';
import { medir } from './jumps';

// uma etapa de cada terreno: barrocal, hamada, dunas, planalto com costa e reg
describe.concurrent('o carro anda com as rodas no chão, mesmo sem abrandar para os perigos', () => {
  for (const carro of ['ultimate', 'stock'] as VehicleId[])
    for (const etapa of ['1', '2', '4', '9', '11', '12'])
      it(`${carro}, etapa ${etapa}`, async () => {
        const r = await medir(carro, etapa, 1, { seg: 110 });
        expect(r['no ar %']).toBeLessThan(2.2);
        expect(r['saltos/km']).toBeLessThan(2.6);
        expect(r['maior salto s']).toBeLessThan(1);
      }, 120000);
});
