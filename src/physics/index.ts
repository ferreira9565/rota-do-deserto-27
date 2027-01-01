import type { VehicleSpec } from '../data/vehicles';
import type { PhysicsWorld } from '../vehicle/physicsWorld';
import { VehicleSim } from '../vehicle/vehicleSim';
import { CarSim } from './car';
import type { Sim } from './sim';

/** Quem já tem dados para o modelo novo usa-o; os restantes veículos mudam na fase 5. */
export const createSim = (phys: PhysicsWorld, spec: VehicleSpec): Sim => (spec.phys ? new CarSim(phys, spec) : new VehicleSim(phys, spec));
export { CarSim };
export type { Sim };
