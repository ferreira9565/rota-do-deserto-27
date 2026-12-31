import { expect, it } from 'vitest';
import { LapTimer } from '../src/training/lap';
import { formatTime } from '../src/ui/hud';

function lap(t: LapTimer, positions: number[]) {
  let r: number | null = null;
  for (const s of positions) r = t.update(s, 1, true) ?? r;
  return r;
}
const all = Array.from({ length: 81 }, (_, i) => (i * 10) % 800);

it('fecha a volta depois de todos os setores e soma penalizações', () => {
  const t = new LapTimer(800);
  expect(lap(t, all.slice(0, 40))).toBeNull();
  t.penalize(10);
  expect(lap(t, all.slice(40))).toBe(90);
  expect(t.time).toBe(0);
});

it('cortar caminho ou recuar na partida não conta como volta', () => {
  const t = new LapTimer(800);
  expect(lap(t, [0, 10, 790, 0, 10, 500, 600, 790, 0, NaN, 10])).toBeNull();
});

it('formata tempos à portuguesa', () => {
  expect(formatTime(0)).toBe('0:00,0');
  expect(formatTime(125.37)).toBe('2:05,3');
});
