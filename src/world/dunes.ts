import { clamp01, lerp, smoothstep } from '../core/math';
import type { Noise2 } from '../core/noise';

/** `crest` cresce para a crista; `lee` = 1 na face de escorregamento, mole e íngreme. */
export interface DuneAt { h: number; crest: number; lee: number }

/** Declive da face de escorregamento (24°) e raio da crista (m): um carro passa-a agarrado ao chão até perto dos 60 km/h. */
const FACE = 0.45, CREST = 30;

/**
 * Campo de dunas em crescente: o centro alto fica para trás e as pontas baixas avançam com o vento.
 * Barlavento comprido, que se deita antes da crista (se subisse até ao cimo seria uma rampa), e face de escorregamento íngreme.
 * `u` corre a favor do vento, `v` ao longo da crista; `scale` encolhe o campo na horizontal.
 */
export function duneField(n: Noise2, px: number, pz: number, amp: number, out: DuneAt, scale = 1) {
  const x = px * scale, z = pz * scale, u0 = x * 0.94 + z * 0.34, v0 = -x * 0.34 + z * 0.94;
  const u = u0 + n.get(u0 / 260, v0 / 210) * 62 + n.get(v0 / 74, u0 / 200) * 13;
  const L = 128;
  const cell = u / L;
  const k = Math.floor(cell), t = cell - k;
  // altura de cada crista varia ao longo dela: há sempre selas por onde passar
  const a0 = crestAmp(n, k, v0), a1 = crestAmp(n, k + 1, v0);
  const split = 0.66 + 0.18 * (1 - a0), top = a0 * amp;
  let h: number, near: number, lee = 0;
  if (t < split) {
    const p = t / split;
    // dunas secundárias a subir o barlavento, de costas redondas
    const m = u / 21 + n.get(v0 / 40, u / 90) * 0.9;
    h = top * (0.85 * p * p * (3 - 2 * p) + 0.15 * p ** 1.5 + 0.02 * Math.sin(Math.PI * p) * (1 + Math.sin(m * 2 * Math.PI + 0.5 * Math.sin(m * 2 * Math.PI))));
    near = p;
  } else {
    // a crista dobra com o raio dado, a face desce a direito e o pé espraia-se
    const d = ((t - split) * L) / scale, q = (t - split) / (1 - split), bend = CREST * FACE, foot = top * 0.16 + 0.3;
    const y = top - (d < bend ? (d * d) / (2 * CREST) : FACE * (d - bend / 2));
    h = (y > foot ? y : y > -foot ? (y + foot) ** 2 / (4 * foot) : 0) * (1 - smoothstep(0.9, 1, q));
    near = 1 - q * 0.6;
    lee = smoothstep(0.35, 0.9, d / bend) * smoothstep(-0.2, 1.2, y / foot) * smoothstep(0.35, 0.6, a0);
  }
  // vale entre dunas ligeiramente ondulado
  h += (n.get(x / 34, z / 34) * 0.55 + n.get(x / 15 + 40, z / 21) * 0.16) * amp * 0.08 * lerp(1, 0.5, clamp01(a1));
  out.h = h;
  out.crest = near * a0;
  out.lee = lee;
}

function crestAmp(n: Noise2, k: number, v: number) {
  return 0.3 + 0.7 * smoothstep(-0.55, 0.6, n.get(v / 170 + k * 7.31, k * 3.77 + 0.5));
}
