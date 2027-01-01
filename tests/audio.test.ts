import { describe, expect, it } from 'vitest';
import { VEHICLES } from '../src/data/vehicles';
import { renderEngine, steps, VOICES } from '../src/audio/engineSynth';
import { renderGround, renderHit, renderSpace } from '../src/audio/groundSynth';

const R = 16000, rms = (x: Float32Array) => Math.sqrt(x.reduce((a, s) => a + s * s, 0) / x.length);
/** Parte da energia entre `lo` e `hi` Hz, por transformada direta sobre a grelha do anel. */
function share(x: Float32Array, lo: number, hi: number) {
  const n = 4096, bins = (a: number, b: number) => {
    let e = 0;
    for (let k = Math.ceil((a * n) / R); k < (b * n) / R; k++) {
      let re = 0, im = 0;
      for (let i = 0; i < n; i++) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), f = (2 * Math.PI * k * i) / n;
        re += x[i] * w * Math.cos(f);
        im += x[i] * w * Math.sin(f);
      }
      e += re * re + im * im;
    }
    return e;
  };
  return bins(lo, hi) / bins(20, R / 2);
}
/** Salto entre o fim e o princípio do anel, face ao maior salto lá dentro. */
function seam(x: Float32Array) {
  let most = 0;
  for (let i = 1; i < x.length; i++) most = Math.max(most, Math.abs(x[i] - x[i - 1]));
  return Math.abs(x[0] - x[x.length - 1]) / most;
}

describe.each(VEHICLES)('motor: $nome', (v) => {
  const { idle, redline } = v.phys.engine, at = steps(idle, redline, 7), mid = renderEngine(VOICES[v.id], at[3], 1, R), calm = renderEngine(VOICES[v.id], at[3], 0, R);
  it('cobre do ralenti ao limite, com um número inteiro de ciclos em cada anel', () => {
    expect(at[0]).toBeLessThan(idle);
    expect(at.at(-1)!).toBeGreaterThan(redline);
    const cycles = (mid.data.length / R) * (mid.rpm / 120);
    expect(cycles).toBeCloseTo(Math.round(cycles), 6);
    expect(mid.rpm / at[3]).toBeCloseTo(1, 2);
  });
  it('fecha sem estalo, não satura e soa mais forte a fundo', () => {
    for (const l of [mid, calm]) {
      expect(seam(l.data)).toBeLessThanOrEqual(1);
      expect(l.data.every((s) => Math.abs(s) < 1)).toBe(true);
    }
    expect(rms(mid.data)).toBeGreaterThan(rms(calm.data) * 1.5);
  });
  it('tem corpo: a maior parte da energia está entre 40 e 1000 Hz', () => {
    expect(share(mid.data, 40, 1000)).toBeGreaterThan(0.7);
    expect(share(mid.data, 1000, R / 2)).toBeGreaterThan(0.005);
  });
  // um gasóleo com silenciador ronca; com a energia entre 500 e 2000 Hz parece uma motosserra
  it.runIf(v.id === 'stock' || v.id === 'camiao')('é grave, como um gasóleo', () => {
    for (const rpm of [at[2], at[3], at[5]]) expect(share(renderEngine(VOICES[v.id], rpm, 1, R).data, 40, 500)).toBeGreaterThan(0.75);
  });
});

it('pisos, pancadas e espaços saem com nível certo', () => {
  for (const g of ['gravilha', 'pedra', 'areia', 'agua', 'ronco', 'raspar', 'vento'] as const) {
    const x = renderGround(g, R, 1, 1);
    expect(rms(x)).toBeGreaterThan(0.1);
    expect(x.every((s) => Math.abs(s) <= 1)).toBe(true);
    const y = renderGround(g, R, 1, 2);
    expect(rms(x.map((s, i) => s - y[i]))).toBeGreaterThan(0.1); // esquerda e direita são diferentes
  }
  for (const h of ['seixo', 'chapa', 'batente', 'queda', 'estouro', 'engate', 'valvula', 'embate'] as const) {
    const x = renderHit(h, R, 1);
    expect(Math.max(...x.map(Math.abs))).toBeGreaterThan(0.5);
    expect(Math.abs(x.at(-1)!)).toBeLessThan(0.01);
  }
  for (const s of ['cabina', 'deserto'] as const) expect(renderSpace(s, R, 1).reduce((a, x) => a + x * x, 0)).toBeCloseTo(1, 3);
});
