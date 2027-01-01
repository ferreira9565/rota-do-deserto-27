import type RAPIER from '@dimforge/rapier3d-compat';
import type { Pressure } from '../data/surfaces';
import type { VehicleSpec } from '../data/vehicles';
import type { Damage } from '../vehicle/damage';
import type { DriveInput, Pose, Wheel } from './types';

/** O que o resto do jogo vê de um veículo simulado. */
export interface Sim {
  readonly body: RAPIER.RigidBody;
  readonly wheels: Wheel[];
  readonly prev: Pose;
  readonly curr: Pose;
  readonly spec: VehicleSpec;
  readonly damage: Damage;
  readonly surface: Float32Array;
  readonly forwardSpeed: number;
  readonly speed: number;
  readonly rpm: number;
  readonly gear: number;
  readonly steerAngle: number;
  readonly throttle: number;
  /** Travão aplicado, 0 a 1. */
  readonly pedal: number;
  pressure: Pressure;
  readonly airTime: number;
  readonly stuck: boolean;
  readonly upsideDown: number;
  readonly lean: number;
  readonly hardpointY: number;
  readonly heading: number;
  readonly mainSurface: number;
  place(x: number, z: number, dx: number, dz: number): void;
  setPressure(p: Pressure): boolean;
  dugOut(): void;
  takeImpact(): number;
  step(input: DriveInput): void;
  afterStep(): void;
}

/** Mudança para mostrar ao piloto: R, D no variador, ou o número. */
export const gearLabel = (s: Sim) => (s.gear < 0 ? 'R' : s.spec.phys.gearbox.cvt ? 'D' : String(s.gear + 1));
