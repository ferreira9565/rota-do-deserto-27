import { clamp01, lerp, smoothstep } from '../core/math';
import type { Noise2 } from '../core/noise';

/** `crest` cresce para a crista; `lee` = 1 na face de escorregamento, mole e íngreme. */
export interface DuneAt { h: number; crest: number; lee: number }

/**
 * Campo de dunas transversais: barlavento suave, crista viva, face de escorregamento íngreme.
 * `u` corre a favor do vento, `v` ao longo da crista.
 */
export function duneField(n: Noise2, x: number, z: number, amp: number, out: DuneAt) {
  const u0 = x * 0.94 + z * 0.34, v0 = -x * 0.34 + z * 0.94;
  const u = u0 + n.get(u0 / 260, v0 / 210) * 62 + n.get(v0 / 74, u0 / 200) * 13;
  const L = 128;
  const cell = u / L;
  const k = Math.floor(cell), t = cell - k;
  // altura de cada crista varia ao longo dela: há sempre selas por onde passar
  const a0 = crestAmp(n, k, v0), a1 = crestAmp(n, k + 1, v0);
  const split = 0.7;
  let h: number, near: number, lee = 0;
  if (t < split) {
    const p = t / split;
    h = a0 * Math.pow(p, 1.55);
    near = p;
  } else {
    const q = (t - split) / (1 - split);
    h = a0 * (1 - smoothstep(0, 1, q) * 0.35 - q * 0.65);
    near = 1 - q * 0.6;
    lee = smoothstep(0, 0.12, q) * (1 - smoothstep(0.75, 1, q)) * smoothstep(0.35, 0.6, a0);
  }
  h *= amp;
  // vale entre dunas ligeiramente ondulado
  h += (n.get(x / 34, z / 34) * 0.55 + n.get(x / 15 + 40, z / 21) * 0.16) * amp * 0.08 * lerp(1, 0.5, clamp01(a1));
  out.h = h;
  out.crest = near * a0;
  out.lee = lee;
}

function crestAmp(n: Noise2, k: number, v: number) {
  return 0.3 + 0.7 * smoothstep(-0.55, 0.6, n.get(v / 170 + k * 7.31, k * 3.77 + 0.5));
}
