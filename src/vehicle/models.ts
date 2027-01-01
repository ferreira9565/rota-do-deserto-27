import type { VehicleSpec } from '../data/vehicles';
import type { Assets } from '../gfx/assets';
import { BikeModel } from './bikeModel';
import { CarModel } from './carModel';
import type { Livery, VehicleView } from './livery';

/** Modelo da classe, com as peças mexidas pela física. */
export function makeModel(spec: VehicleSpec, hardpointY: number, livery: Livery, assets: Assets): VehicleView {
  return spec.bike ? new BikeModel(spec, hardpointY, livery, assets) : new CarModel(spec, hardpointY, livery, assets);
}
