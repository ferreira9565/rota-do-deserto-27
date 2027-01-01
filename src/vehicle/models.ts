import type { VehicleSpec } from '../data/vehicles';
import type { Assets } from '../gfx/assets';
import { CarModel } from './carModel';
import { VehicleModel, type Livery, type VehicleView } from './vehicleModel';

/** Modelo importado quando existe; senão, o modelo antigo feito por código. */
export function makeModel(spec: VehicleSpec, hardpointY: number, livery: Livery, cockpit: boolean, assets: Assets): VehicleView {
  return spec.id === 'ultimate' && assets.car ? new CarModel(spec, hardpointY, livery, assets) : new VehicleModel(spec, hardpointY, livery, cockpit);
}
