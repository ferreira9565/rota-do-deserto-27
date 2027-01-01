import type { Sim } from '../physics/sim';
import { clamp01 } from './math';

/** Motor grave e motor fino do comando por piso, a 30 m/s: gravilha, pedra, areia dura, areia mole, duna, água. */
const PISO: [number, number][] = [[0.05, 0.42], [0.34, 0.5], [0.04, 0.14], [0.26, 0.03], [0.14, 0.02], [0.3, 0.2]];

/** O que as mãos sentem: o piso, as pancadas da suspensão, as rodas a patinar ou a bloquear e a embraiagem de areia. */
export function feel(sim: Sim): [number, number] {
  let strong = 0, weak = 0;
  const n = sim.wheels.length, mean = sim.wheels.reduce((a, w) => a + w.load, 0) / n;
  for (const w of sim.wheels) {
    if (!w.grounded) continue;
    const v = Math.min(1, Math.abs(w.vLong) / 30), k = v ** 0.7;
    for (let i = 0; i < PISO.length; i++) {
      strong += (w.w[i] * PISO[i][0] * k) / n;
      weak += (w.w[i] * PISO[i][1] * k) / n;
    }
    // carga a saltar: cada pedra é um toque, e sente-se mais nas rodas da direção
    strong += clamp01(Math.abs(w.load - mean) / Math.max(mean, 1) - 0.35) * v * (w.front ? 0.34 : 0.16) * (4 / n) * 0.5;
    const slide = clamp01((Math.abs(w.slip) + Math.abs(w.vLat)) / 10);
    // na areia, patinar é um tremor grave; no duro, um zumbido
    strong += (slide * w.soft * 0.5) / n;
    weak += (slide * (1 - w.soft) * 0.45) / n;
  }
  return [clamp01(strong), clamp01(weak)];
}
