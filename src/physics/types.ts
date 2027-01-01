import { N_SURF } from '../data/surfaces';
import { v3 } from './vec';

export interface DriveInput {
  throttle: number;
  brake: number;
  /** -1 esquerda, +1 direita. */
  steer: number;
  handbrake: boolean;
  /** Pedido de mudança na caixa manual. */
  shift?: -1 | 0 | 1;
}
export const NO_INPUT: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

export interface Pose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number }

/** O que o resto do jogo lê de uma roda. */
export class Wheel {
  /** Distância do topo do curso ao cubo: 0 = toda comprimida. */
  len: number;
  grounded = false;
  load = 0;
  /** Velocidade da superfície do pneu face ao chão (m/s): >0 patina, <0 bloqueia. */
  slip = 0;
  vLong = 0;
  vLat = 0;
  /** Afundamento na areia (m). */
  sink = 0;
  /** Ângulo de deriva já instalado no pneu: a carcaça leva uns decímetros a torcer. */
  alpha = 0;
  steer = 0;
  spin = 0;
  readonly contact = v3();
  readonly normal = v3(0, 1, 0);
  readonly w = new Float32Array(N_SURF);
  soft = 0;
  dust = 0;
  constructor(readonly x: number, readonly z: number, readonly front: boolean, travel: number) {
    this.len = travel;
  }
}
