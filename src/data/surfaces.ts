/** Propriedades das superfícies. A ordem é o índice dos pesos do terreno. */
export interface Surface {
  nome: string;
  /** Coeficiente de aderência máximo. */
  grip: number;
  /** Resistência ao rolamento (fração do peso). */
  drag: number;
  /** 0 = firme, 1 = o pneu enterra-se. */
  soft: number;
  /** Ângulo de deriva (graus) em que a aderência lateral é máxima. */
  peak: number;
  /** Amplitude das irregularidades sentidas pela roda (m). */
  rough: number;
  /** Quantidade de pó. */
  dust: number;
}

export const SURFACES = [
  { nome: 'Gravilha', grip: 0.78, drag: 0.022, soft: 0, peak: 11, rough: 0.016, dust: 0.8 },
  { nome: 'Pedra', grip: 0.92, drag: 0.034, soft: 0, peak: 8, rough: 0.038, dust: 0.25 },
  { nome: 'Areia dura', grip: 0.74, drag: 0.034, soft: 0.12, peak: 12, rough: 0.01, dust: 0.9 },
  { nome: 'Areia mole', grip: 0.62, drag: 0.075, soft: 1, peak: 16, rough: 0.012, dust: 1 },
  { nome: 'Duna', grip: 0.62, drag: 0.055, soft: 0.7, peak: 15, rough: 0.004, dust: 0.9 },
  { nome: 'Água', grip: 0.5, drag: 0.16, soft: 0.1, peak: 12, rough: 0.03, dust: 0 },
] as const satisfies readonly Surface[];

export const S = { gravilha: 0, pedra: 1, areiaDura: 2, areiaMole: 3, duna: 4, agua: 5 } as const;
export const N_SURF = SURFACES.length;
export type Weights = Float32Array;

export type Pressure = 0 | 1 | 2;
/** Efeito dos três níveis de pressão dos pneus. */
export const PRESSURES = [
  { nome: 'Baixa', bar: 0.8, sink: 0.5, gripSoft: 1.13, gripHard: 0.95, dragHard: 1.7, response: 0.8 },
  { nome: 'Média', bar: 1.2, sink: 1.0, gripSoft: 1.0, gripHard: 1.0, dragHard: 1.0, response: 1.0 },
  { nome: 'Alta', bar: 1.8, sink: 1.55, gripSoft: 0.88, gripHard: 1.05, dragHard: 0.85, response: 1.12 },
] as const;
