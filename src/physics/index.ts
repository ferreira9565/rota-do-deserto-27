import type { VehicleSpec } from '../data/vehicles';
import type { PhysicsWorld } from '../vehicle/physicsWorld';
import { BikeSim } from './bike';
import { CarSim } from './car';
import type { Sim } from './sim';

export const createSim = (phys: PhysicsWorld, spec: VehicleSpec): CarSim => (spec.phys.rider ? new BikeSim(phys, spec) : new CarSim(phys, spec));
export { BikeSim, CarSim };
export type { Sim };
