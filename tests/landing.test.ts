import { afterEach, describe, expect, it } from 'vitest';
import { VEHICLES } from '../src/data/vehicles';
import { FIXED_DT } from '../src/vehicle/physicsWorld';
import { bench } from './bench';

const open: { dispose(): void }[] = [];
afterEach(() => open.splice(0).forEach((p) => p.dispose()));

/** Larga o veículo de `height` metros e devolve quanto desce, quanto passa acima do repouso (m) e com que velocidade sobe. */
async function drop(v: (typeof VEHICLES)[number], height: number) {
  const b = await bench('reta', {}, v);
  open.push(b.phys);
  b.run(3, () => ({ brake: 1 }));
  const rest = b.car.curr.y, t = b.car.body.translation();
  let low = 0, over = 0, up = 0, hit = false, air = 0;
  b.car.body.setTranslation({ x: t.x, y: t.y + height, z: t.z }, true);
  b.run(3, () => ({ brake: 1 }), () => {
    const y = b.car.curr.y - rest, down = b.car.real.some((w) => w.grounded);
    hit ||= down;
    if (!hit) return;
    low = Math.min(low, y);
    if (low < -0.05 && b.car.body.linvel().y > 0) over = Math.max(over, y);
    up = Math.max(up, b.car.body.linvel().y);
    if (!down) air += FIXED_DT;
  });
  return { low, over, back: up / Math.sqrt(2 * 9.81 * height), air };
}

describe.each(VEHICLES)('aterragens: $nome', (v) => {
  it.each([1, 2])('absorve uma queda de %i m sem ressaltar', async (h) => {
    const d = await drop(v, h);
    // usa a suspensão a sério…
    expect(d.low).toBeLessThan(-0.12);
    // …devolve menos de um terço da velocidade e assenta quase sem passar do repouso
    expect(d.back).toBeLessThan(0.3);
    expect(d.over).toBeLessThan(0.03);
    expect(d.air).toBeLessThan(0.2);
  });
});
