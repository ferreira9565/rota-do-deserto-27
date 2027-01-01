import { expect, it } from 'vitest';
import { panelScale } from '../src/core/touch';
import { Pacer } from '../src/gfx/pacer';

/** Placa simulada: o tempo cresce com o número de píxeis e o ecrã só mostra a 60 Hz. */
function play(p: Pacer, full: number, seconds: number, fixed = 0.003) {
  let t = 0, drops = 0, changes = 0;
  while (t < seconds) {
    const cost = fixed + full * p.scale ** 2, dt = Math.max(1, Math.ceil(cost * 60 - 0.02)) / 60;
    const r = p.tick(dt);
    if (r === 'qualidade') drops++;
    if (r) changes++;
    t += dt;
  }
  return { drops, changes, fps: 1 / Math.max(1, Math.ceil((fixed + full * p.scale ** 2) * 60 - 0.02)) * 60 };
}

it('não mexe em nada quando o jogo chega aos 60 fps', () => {
  const p = new Pacer(), r = play(p, 0.01, 60);
  expect(p.scale).toBe(1);
  expect(r.changes).toBe(0);
});
it('encontra a resolução que dá 60 fps e fica quase sempre lá', () => {
  const p = new Pacer(), r = play(p, 0.02, 120);
  expect(r.drops).toBe(0);
  expect(r.fps).toBe(60);
  expect(p.scale).toBeLessThan(0.9);
  expect(r.changes).toBeLessThan(8);
});
it('pede menos qualidade quando nem a resolução mínima chega', () => {
  expect(play(new Pacer(), 0.09, 20).drops).toBeGreaterThan(0);
});
it('volta a subir quando a cena alivia e ignora soluços', () => {
  const p = new Pacer();
  play(p, 0.03, 20);
  const low = p.scale;
  p.tick(0.8);
  expect(p.scale).toBe(low);
  play(p, 0.008, 120);
  expect(p.scale).toBe(1);
});

it('as indicações acompanham o ecrã e juntam-se ao centro nos muito largos', () => {
  expect(panelScale(1280, 720, false, 1).e).toBeCloseTo(0.947, 2);
  expect(panelScale(2560, 1440, false, 1).e).toBeGreaterThan(1.8);
  expect(panelScale(1920, 1080, false, 1).m).toBe(0);
  expect(panelScale(3440, 1440, false, 1).m).toBeGreaterThan(100);
  // no telemóvel os botões ficam do tamanho do dedo
  expect(panelScale(844, 390, true, 1)).toEqual({ e: 1, m: 0 });
  expect(panelScale(1180, 820, true, 1).e).toBeGreaterThan(1.3);
});
