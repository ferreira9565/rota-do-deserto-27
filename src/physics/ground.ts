import { clamp, clamp01, lerp, smoothstep } from '../core/math';
import { N_SURF, PRESSURES, SURFACES, type Pressure } from '../data/surfaces';

/**
 * Comportamento de cada piso debaixo do pneu, pela ordem de SURFACES.
 * `mu` aderência no pico, `slide` o que resta a deslizar, `kp` slip ratio e `ap` deriva (graus) no pico, `roll` resistência ao rolamento.
 */
export const SOIL = [
  { mu: 0.66, slide: 0.84, kp: 0.15, ap: 11, roll: 0.024 },
  { mu: 0.84, slide: 0.8, kp: 0.1, ap: 8, roll: 0.02 },
  { mu: 0.63, slide: 0.88, kp: 0.18, ap: 12, roll: 0.045 },
  { mu: 0.56, slide: 0.95, kp: 0.4, ap: 17, roll: 0.17 },
  { mu: 0.58, slide: 0.93, kp: 0.3, ap: 15, roll: 0.125 },
  { mu: 0.45, slide: 0.85, kp: 0.15, ap: 12, roll: 0.15 },
] as const;

export interface Patch { mu: number; slide: number; kp: number; ap: number; roll: number; soft: number; rough: number; dust: number }
export const makePatch = (): Patch => ({ mu: 0.6, slide: 0.85, kp: 0.15, ap: 0.2, roll: 0.03, soft: 0, rough: 0, dust: 0 });

/** Mistura os pisos presentes sob a roda e aplica a pressão do pneu. */
export function blend(w: Float32Array, pressure: Pressure, plates: boolean, out: Patch) {
  out.mu = out.slide = out.kp = out.ap = out.roll = out.soft = out.rough = out.dust = 0;
  for (let i = 0; i < N_SURF; i++) {
    const k = w[i];
    if (k === 0) continue;
    const s = SOIL[i], v = SURFACES[i];
    out.mu += k * s.mu;
    out.slide += k * s.slide;
    out.kp += k * s.kp;
    out.ap += k * s.ap * (Math.PI / 180);
    out.roll += k * s.roll;
    out.soft += k * v.soft;
    out.rough += k * v.rough;
    out.dust += k * v.dust;
  }
  const p = PRESSURES[pressure], soft = clamp01(out.soft * 1.5);
  out.mu *= lerp(p.gripHard, p.gripSoft, soft);
  out.roll *= lerp(p.dragHard, 1, soft);
  if (plates) {
    out.mu = Math.max(out.mu, 0.85);
    out.soft = 0;
  }
}

/**
 * Afundamento na areia (m): cresce com a carga e a pressão do pneu, diminui com o andamento, e patinar escava.
 * O que o sulco já baixou está compactado e não volta a ceder.
 */
export function sinkStep(sink: number, p: Patch, pressure: Pressure, flotation: number, loadRatio: number, v: number, slip: number, rut: number, dt: number): number {
  const mul = p.soft * flotation * PRESSURES[pressure].sink, av = Math.abs(v);
  const rest = Math.max(0, mul * 0.1 * clamp(loadRatio, 0, 2.5) ** 0.8 * (1 - 0.6 * smoothstep(3, 24, av)) - rut * 0.5);
  const most = 0.36 * clamp01(p.soft * 1.3);
  const dig = mul * Math.min(Math.abs(slip), 9) * 0.04 * clamp01(1 - sink / (most + 1e-3));
  return clamp(sink + (dig + (rest - sink) * (0.05 + 0.75 * av)) * dt, 0, 0.4);
}

/**
 * Resistência ao rolamento, como fração da carga: compactar e empurrar areia custa muito mais do que rolar.
 * É ela que gasta a energia do carro nas dunas: sem gás, em areia solta, perde-se perto de 2 m/s a cada segundo. Com andamento o pneu flutua e custa menos.
 */
export const rolling = (p: Patch, sink: number, v: number) => p.roll * (1 - 0.3 * smoothstep(4, 22, Math.abs(v)) * clamp01(p.soft * 2)) + p.soft * 1.15 * sink;
