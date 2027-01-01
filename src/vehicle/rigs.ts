import type { VehicleId } from '../data/vehicles';

type P2 = [number, number];
type P3 = [number, number, number];
/** Amortecedor do lado direito: fixação no chassis e na roda (x, y face ao cubo, z face ao eixo), e distância entre os dois. */
export interface Shock { top: P3; foot: P3; pair?: number }
export interface Axle {
  /** Eixo rígido: a peça que liga as duas rodas e roda com elas. */
  solid?: 'eixo_f' | 'eixo_t';
  /** Braços independentes: pivots no chassis e meia largura do cubo. */
  arms?: { low: P2; top: P2; shaft: P2; rack?: P2; hub: number };
  shock: Shock;
  /** Feixe de molas: altura das fixações no chassis e distância ao centro. */
  leaf?: { x: number; y: number };
}
/** Onde se prendem as peças móveis de cada modelo (m, eixos do jogo). */
export interface Rig {
  front?: Axle;
  rear?: Axle;
  /** Cubo do volante, inclinação da coluna e desmultiplicação. */
  wheel?: { at: P3; tilt: number; ratio: number };
  /** Ombros: distância ao centro do piloto, altura e comprimento. */
  shoulder?: P3;
  driver: number;
  /** Escovas: centro do leque, raio de dentro e de fora. */
  wipers?: [number, number, number, number, number][];
  /** Vidros escurecidos daqui para trás (z). */
  tinted?: number;
  /** Distâncias dos dois níveis de longe. */
  far: P2;
}

export const RIGS: Record<VehicleId, Rig> = {
  ultimate: {
    front: { arms: { low: [0.36, -0.02], top: [0.44, 0.2], shaft: [0.18, 0.02], rack: [0.36, 0.05], hub: 0.13 }, shock: { top: [0.58, 0.6, 0], foot: [0.74, -0.07, 0], pair: 0.13 } },
    rear: { arms: { low: [0.36, -0.02], top: [0.44, 0.2], shaft: [0.18, 0.02], hub: 0.13 }, shock: { top: [0.58, 0.6, 0], foot: [0.74, -0.07, 0], pair: 0.13 } },
    wheel: { at: [-0.36, 0.93, -0.335], tilt: -0.35, ratio: 4 }, shoulder: [0.205, 0.95, 0.17], driver: -0.36, wipers: [[-0.14, 0.96, -0.94, 0.12, 0.6]], far: [32, 110],
  },
  stock: {
    front: { arms: { low: [0.3, -0.05], top: [0.4, 0.2], shaft: [0.2, 0], rack: [0.32, 0.02], hub: 0.12 }, shock: { top: [0.46, 0.46, 0], foot: [0.56, -0.08, 0] } },
    rear: { solid: 'eixo_t', shock: { top: [0.42, 0.46, 0.1], foot: [0.5, 0, 0.04] } },
    wheel: { at: [-0.38, 0.855, -0.335], tilt: -0.35, ratio: 5.5 }, shoulder: [0.205, 0.875, 0.17], driver: -0.38, wipers: [[0.06, 0.83, -0.82, 0.1, 0.56], [0.56, 0.83, -0.78, 0.1, 0.56]], tinted: 0.3, far: [32, 110],
  },
  challenger: {
    front: { arms: { low: [0.3, -0.06], top: [0.36, 0.16], shaft: [0.14, 0], rack: [0.3, 0.02], hub: 0.1 }, shock: { top: [0.46, 0.5, -0.06], foot: [0.68, -0.05, -0.06] } },
    rear: { arms: { low: [0.3, -0.06], top: [0.36, 0.16], shaft: [0.14, 0], hub: 0.1 }, shock: { top: [0.44, 0.56, 0.06], foot: [0.68, -0.05, 0.06] } },
    wheel: { at: [-0.3, 0.725, -0.435], tilt: -0.35, ratio: 4 }, shoulder: [0.205, 0.745, 0.07], driver: -0.3, wipers: [[0, 0.72, -0.98, 0.1, 0.52]], far: [30, 100],
  },
  ssv: {
    front: { arms: { low: [0.24, -0.06], top: [0.3, 0.14], shaft: [0.12, 0], rack: [0.26, 0.02], hub: 0.1 }, shock: { top: [0.4, 0.5, 0.04], foot: [0.6, -0.04, 0] } },
    rear: { arms: { low: [0.24, -0.06], top: [0.3, 0.12], shaft: [0.12, 0], hub: 0.1 }, shock: { top: [0.42, 0.52, -0.1], foot: [0.6, -0.04, 0] } },
    wheel: { at: [-0.3, 0.785, -0.375], tilt: -0.35, ratio: 3.5 }, shoulder: [0.205, 0.805, 0.13], driver: -0.3, far: [30, 100],
  },
  camiao: {
    front: { solid: 'eixo_f', shock: { top: [0.62, 0.72, 0.34], foot: [0.68, 0, 0.06], pair: 0.11 }, leaf: { x: 0.46, y: 0.34 } },
    rear: { solid: 'eixo_t', shock: { top: [0.62, 0.72, -0.34], foot: [0.68, 0, -0.06], pair: 0.11 }, leaf: { x: 0.46, y: 0.34 } },
    wheel: { at: [-0.62, 1.745, -2.455], tilt: -0.8, ratio: 6 }, shoulder: [0.205, 1.765, -1.95], driver: -0.62, wipers: [[-0.55, 1.42, -3.3, 0.1, 0.72], [0.55, 1.42, -3.3, 0.1, 0.72]], far: [45, 150],
  },
  mota: { driver: 0, far: [24, 80] },
};
