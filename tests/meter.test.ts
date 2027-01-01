import { expect, it } from 'vitest';
import { FrameStats } from '../src/ui/meter';

it('o medidor distingue o ritmo atual, a média e os solavancos', () => {
  const s = new FrameStats();
  for (let i = 0; i < 1980; i++) s.add(1 / 60);
  for (let i = 0; i < 20; i++) s.add(1 / 20);
  expect(s.now).toBeCloseTo(20, 0);
  expect(s.mean).toBeCloseTo(2000 / (1980 / 60 + 1), 5);
  expect(s.low).toBeGreaterThan(19);
  expect(s.low).toBeLessThan(21);
  s.add(5); // mudou de janela: não conta
  expect(s.now).toBeCloseTo(20, 0);
  for (let i = 0; i < 1000; i++) s.add(1 / 60);
  expect(s.now).toBeCloseTo(60, 0);
  s.reset();
  expect([s.now, s.mean, s.low]).toEqual([0, 0, 0]);
});
