import type * as THREE from 'three';
import type { VehicleId, VehicleSpec } from '../data/vehicles';
import type { Sim } from '../physics/sim';
import type { Panels } from './panels';

export interface Livery { base: string; accent: string; trim: string; num: number }
const TEAM: Livery = { base: '#efe5cf', accent: '#d3401d', trim: '#143c46', num: 27 };
/** Cores da equipa do jogador. O Stock corre com as do carro em que se inspira: verde quase preto e prata. */
export const playerLivery = (id: VehicleId): Livery => (id === 'stock' ? { base: '#08211b', accent: '#b9b7ab', trim: '#061612', num: 27 } : TEAM);

/** O que a sessão pede a qualquer modelo de veículo. */
export interface VehicleView {
  readonly root: THREE.Group;
  readonly spec: VehicleSpec;
  /** Pó acumulado (0 a 1) e a sua cor. */
  readonly dirt: { value: number };
  readonly dirtColor: { value: THREE.Color };
  /** Peças que se soltam com as pancadas; a mota não as tem. */
  readonly panels?: Panels;
  update(sim: Sim, dt: number): void;
  updateGhost(spin: number, steer: number, lean: number): void;
  lod(distance: number): void;
  setInterior(on: boolean): void;
  setBrake(on: boolean): void;
  mountRoadbook(tex: THREE.Texture): void;
  drawScreen(speed: number, cap: number, gear: string): void;
  dispose(): void;
}
